import express from 'express';
import { createServer, type Server } from 'node:http';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
const fixture = vi.hoisted(() => ({
  role: 'director',
  send: vi.fn(),
  destination: vi.fn(),
}));
vi.mock('@workspace/db', () => ({
  db: {}, pushTokensTable: {}, notificationLogsTable: {}, scheduledNotificationsTable: {}, usersTable: {},
}));
vi.mock('../middlewares/auth.js', () => ({
  requireAuth: (_req: any, _res: any, next: any) => next(),
  requireRole: (...allowed: string[]) => (req: any, res: any, next: any) => {
    req.user = { id: 'fixture-director', role: fixture.role };
    if (!allowed.includes(fixture.role)) return res.status(403).json({ error: 'Forbidden' });
    next();
  },
}));
vi.mock('../middlewares/managerPermission.js', () => ({
  requireManagerPermission: () => (_req: any, _res: any, next: any) => next(),
}));
vi.mock('../lib/notificationService.js', () => ({ sendNotification: fixture.send }));
vi.mock('../lib/notificationDestination.js', () => ({ resolvePushDestination: fixture.destination }));
vi.mock('../lib/scheduledNotifications.js', () => ({
  isSupportedScheduledAudience: () => true, processDueScheduledNotifications: async () => {},
}));
vi.mock('../lib/ensureScheduledNotificationSchemaReady.js', () => ({
  ensureScheduledNotificationSchemaReady: async () => {},
}));
import router from '../routes/notifications.js';

let server: Server;
let base: string;
beforeAll(async () => {
  const app = express();
  app.use(express.json());
  app.use(router);
  server = createServer(app);
  await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve));
  base = `http://127.0.0.1:${(server.address() as { port: number }).port}`;
});
afterAll(() => new Promise<void>(resolve => server.close(() => resolve())));
beforeEach(() => {
  fixture.role = 'director';
  fixture.send.mockReset().mockResolvedValue({ logId: 'log', successCount: 2, failureCount: 0 });
  fixture.destination.mockReset().mockResolvedValue({
    actionType: 'screen', actionValue: '/product?id=cookie', destinationType: 'product', destinationId: 'cookie',
  });
});
const message = { type: 'director_broadcast', title: 'New cookies', body: 'Try today', targetRole: 'all' };
const post = (data: object) => fetch(base + '/send', {
  method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data),
});
describe('manual broadcast safety', () => {
  it('sends a director all-device message through an explicit supported role list', async () => {
    const response = await post(message);
    expect(response.status).toBe(200);
    expect(fixture.send).toHaveBeenCalledOnce();
    expect(fixture.send.mock.calls[0][0]).toMatchObject({ roles: expect.arrayContaining(['customer', 'wholesale', 'staff']), logTargetLabel: 'all' });
  });
  it('blocks manager-wide broadcasts and unauthorised roles without sending', async () => {
    for (const role of ['manager', 'customer', 'staff']) {
      fixture.role = role;
      expect((await post(message)).status).toBe(403);
    }
    expect(fixture.send).not.toHaveBeenCalled();
  });
  it('rejects missing, ambiguous or malformed audience and destination data', async () => {
    expect((await post({ ...message, targetRole: undefined })).status).toBe(400);
    expect((await post({ ...message, targetUserId: 'another' })).status).toBe(400);
    expect((await post({ ...message, destination: { kind: 'arbitrary-url' } })).status).toBe(400);
    expect(fixture.send).not.toHaveBeenCalled();
  });
  it('uses the validated target instead of arbitrary caller navigation', async () => {
    const response = await post({
      ...message, destination: { kind: 'product', id: 'cookie' },
      data: { screen: '/director-vault', actionType: 'url', actionValue: 'https://invalid.test', orderId: 'old-order' },
    });
    expect(response.status).toBe(200);
    expect(fixture.send.mock.calls[0][0].data).toEqual({
      actionType: 'screen', actionValue: '/product?id=cookie', destinationType: 'product', destinationId: 'cookie',
    });
  });
  it('does not contact the provider when a target is no longer available', async () => {
    fixture.destination.mockRejectedValue(new Error('This special is not currently running.'));
    const response = await post({ ...message, destination: { kind: 'special', id: 'ended' } });
    expect(response.status).toBe(400);
    expect(fixture.send).not.toHaveBeenCalled();
  });
});
