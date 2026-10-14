import express from 'express';
import type { Server } from 'node:http';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

const state = vi.hoisted(() => ({ permissions: ['dashboard', 'orders'] }));
vi.mock('@workspace/db', () => ({
  db: { select: () => ({ from: () => ({ where: async () => [{ permissions: JSON.stringify(state.permissions) }] }) }) },
  managerProfilesTable: { userId: 'user_id', permissions: 'permissions' },
  appSpecialsTable: {}, appSpecialVersionsTable: {}, storeSettingsTable: {},
}));
vi.mock('../middlewares/auth.js', () => ({
  requireAuth: (_req: any, _res: any, next: any) => next(),
  requireRole: (...roles: string[]) => (req: any, res: any, next: any) =>
    roles.includes(req.user?.role) ? next() : res.status(403).json({ error: 'Forbidden' }),
}));
vi.mock('../lib/appSpecials.js', () => ({
  loadOffers: async () => [], specialsEnabled: async () => false,
  validateDefinition: vi.fn(), SPECIALS_ENABLED_KEY: 'enabled', loadSpecialCatalog: vi.fn(),
}));
vi.mock('../lib/appPriceAgreement.js', () => ({ quoteAppCheckout: vi.fn() }));
vi.mock('../lib/ensureSpecialsSchemaReady.js', () => ({ ensureSpecialsSchemaReady: vi.fn() }));

import { directorSpecialsRouter } from '../routes/app-specials.js';
import { requireManagerPermission } from '../middlewares/managerPermission.js';

let server: Server;
let base: string;
beforeAll(async () => {
  const app = express();
  app.use((req, _res, next) => {
    req.user = { id: 'manager-test', role: String(req.headers['x-test-role'] ?? 'manager'), name: 'Test', email: 'test@example.invalid' };
    next();
  });
  // Reproduce the production mount order, with specials before other routes.
  app.use('/director', directorSpecialsRouter);
  app.get('/director/stats', requireManagerPermission('dashboard'), (_req, res) => res.json({ ok: true }));
  app.get('/director/orders', requireManagerPermission('orders'), (_req, res) => res.json({ ok: true }));
  app.get('/director/pos/summary', requireManagerPermission('orders'), (_req, res) => res.json({ ok: true }));
  app.get('/director/users', requireManagerPermission('users'), (_req, res) => res.json({ ok: true }));
  server = app.listen(0, '127.0.0.1');
  await new Promise<void>(resolve => server.once('listening', resolve));
  const address = server.address() as { port: number };
  base = `http://127.0.0.1:${address.port}`;
});
afterAll(() => new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve())));

describe('specials router does not override manager permissions', () => {
  it.each(['/director/stats', '/director/orders', '/director/pos/summary'])('allows an authorised manager through to %s', async path => {
    expect((await fetch(`${base}${path}`)).status).toBe(200);
  });
  it('still rejects managers without the required permission', async () => {
    expect((await fetch(`${base}/director/users`)).status).toBe(403);
  });
  it('keeps specials director-only', async () => {
    expect((await fetch(`${base}/director/app-specials`)).status).toBe(403);
  });
  it.each(['director', 'master'])('allows %s to manage specials', async role => {
    expect((await fetch(`${base}/director/app-specials`, { headers: { 'x-test-role': role } })).status).toBe(200);
  });
  it('does not grant shop displays director access', async () => {
    expect((await fetch(`${base}/director/orders`, { headers: { 'x-test-role': 'shop_display' } })).status).toBe(403);
  });
});
