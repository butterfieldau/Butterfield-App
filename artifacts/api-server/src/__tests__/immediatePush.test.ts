import express from 'express';
import type { Server } from 'node:http';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

const state = vi.hoisted(() => ({
  permissions: ['announcements'],
  send: vi.fn(),
}));
vi.mock('@workspace/db', () => ({
  db: { select: () => ({ from: () => ({ where: async () => [{ permissions: JSON.stringify(state.permissions) }] }) }) },
  managerProfilesTable: { userId: 'id', permissions: 'permissions' },
  pushTokensTable: {}, notificationLogsTable: {}, scheduledNotificationsTable: {}, usersTable: {},
}));
vi.mock('../middlewares/auth.js', () => ({
  requireAuth: (_req: any, _res: any, next: any) => next(),
  requireRole: (...roles: string[]) => (req: any, res: any, next: any) =>
    !req.user ? res.status(401).json({ error: 'Unauthorized' })
      : roles.includes(req.user.role) ? next() : res.status(403).json({ error: 'Forbidden' }),
}));
vi.mock('../lib/notificationService.js', () => ({ sendNotification: state.send }));
vi.mock('../lib/scheduledNotifications.js', () => ({
  isSupportedScheduledAudience: vi.fn(), processDueScheduledNotifications: vi.fn(),
}));
vi.mock('../lib/ensureScheduledNotificationSchemaReady.js', () => ({ ensureScheduledNotificationSchemaReady: vi.fn() }));

import router from '../routes/notifications.js';

let server: Server;
let base: string;
beforeAll(async () => {
  const app = express();
  app.use(express.json());
  app.use((req, _res, next) => {
    const role = String(req.headers['x-test-role'] ?? 'director');
    if (role !== 'anonymous') req.user = { id: 'test-director', role: role as any, name: 'Test', email: 'test@example.invalid' };
    next();
  });
  app.use('/notifications', router);
  server = app.listen(0, '127.0.0.1');
  await new Promise<void>(resolve => server.once('listening', resolve));
  base = `http://127.0.0.1:${(server.address() as { port: number }).port}`;
});
afterAll(() => new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve())));
beforeEach(() => {
  state.permissions = ['announcements'];
  state.send.mockReset().mockResolvedValue({ logId: 'test-log', successCount: 3, failureCount: 1 });
});
const draft = { type: 'director_broadcast', title: ' Today ', body: ' Fresh cookies ', targetRole: 'customer' };
const post = (body: unknown, role = 'director') => fetch(`${base}/notifications/send`, {
  method: 'POST', headers: { 'Content-Type': 'application/json', 'x-test-role': role }, body: JSON.stringify(body),
});

describe('immediate push API', () => {
  it('sends the composed message and reports actual Expo acceptance counts', async () => {
    const response = await post(draft);
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ ok: true, logId: 'test-log', successCount: 3, failureCount: 1 });
    expect(state.send).toHaveBeenCalledExactlyOnceWith({
      type: 'director_broadcast', title: 'Today', body: 'Fresh cookies',
      role: 'customer', userId: undefined, data: undefined, sentBy: 'test-director',
    });
  });
  it.each(['wholesale', 'staff'])('supports the %s audience', async targetRole => {
    expect((await post({ ...draft, targetRole })).status).toBe(200);
    expect(state.send.mock.calls[0][0].role).toBe(targetRole);
  });
  it('does not report a send when no devices qualify', async () => {
    state.send.mockResolvedValue({ logId: 'empty', successCount: 0, failureCount: 0 });
    expect(await (await post(draft)).json()).toMatchObject({ successCount: 0, failureCount: 0 });
  });
  it.each([
    { ...draft, title: '   ' }, { ...draft, body: '' }, { ...draft, body: 'x'.repeat(1001) },
    { ...draft, title: 'x'.repeat(121) }, { ...draft, type: ' ' },
    { ...draft, targetRole: 'everyone' }, { ...draft, targetRole: undefined },
    { ...draft, targetUserId: 'also-a-user' }, { ...draft, title: 123 },
  ])('rejects invalid input before sending %#', async body => {
    expect((await post(body)).status).toBe(400);
    expect(state.send).not.toHaveBeenCalled();
  });
  it.each(['customer', 'staff', 'wholesale', 'shop_display'])('does not let %s broadcast', async role => {
    expect((await post(draft, role)).status).toBe(403);
    expect(state.send).not.toHaveBeenCalled();
  });
  it('requires sign-in', async () => {
    expect((await post(draft, 'anonymous')).status).toBe(401);
    expect(state.send).not.toHaveBeenCalled();
  });
  it('allows a manager only with announcements permission', async () => {
    expect((await post(draft, 'manager')).status).toBe(200);
    state.permissions = ['orders'];
    state.send.mockClear();
    expect((await post(draft, 'manager')).status).toBe(403);
    expect(state.send).not.toHaveBeenCalled();
  });
  it('allows master access', async () => {
    expect((await post(draft, 'master')).status).toBe(200);
  });
});
