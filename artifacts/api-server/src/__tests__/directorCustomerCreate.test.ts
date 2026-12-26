import express from 'express';
import type { Server } from 'node:http';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

const dbState = vi.hoisted(() => ({
  existingEmail: null as string | null,
  managerPermissions: [] as string[],
  inserted: [] as unknown[],
  table: new Proxy({}, { get: (_target, key) => String(key) }),
}));

vi.mock('@workspace/db', () => ({
  db: {
    select: () => ({
      from: () => ({
        where: () => ({
          limit: async () => dbState.existingEmail ? [{ id: 'existing-customer' }] : [],
          then: (resolve: (value: unknown[]) => void) => resolve([{ permissions: JSON.stringify(dbState.managerPermissions) }]),
        }),
      }),
    }),
    insert: (target: unknown) => ({
      values: async (value: unknown) => { dbState.inserted.push({ target, value }); },
    }),
    transaction: async (callback: (tx: unknown) => Promise<unknown>) => callback({
      insert: (target: unknown) => ({
        values: async (value: unknown) => { dbState.inserted.push({ target, value }); },
      }),
    }),
  },
  usersTable: dbState.table,
  customerProfilesTable: dbState.table,
  ordersTable: dbState.table,
  wholesaleAccountsTable: dbState.table,
  userAddressesTable: dbState.table,
  customerNotesTable: dbState.table,
  customerBadgesTable: dbState.table,
  loyaltyTransactionsTable: dbState.table,
  notificationLogsTable: dbState.table,
}));

vi.mock('../middlewares/auth.js', () => ({
  requireRole: (...roles: string[]) => (req: any, res: any, next: any) =>
    roles.includes(req.user?.role) ? next() : res.status(403).json({ error: 'Forbidden' }),
}));

vi.mock('../middlewares/managerPermission.js', () => ({
  requireManagerPermission: (permission: string) => (req: any, res: any, next: any) => {
    if (req.user?.role === 'director' || req.user?.role === 'master' ||
      (req.user?.role === 'manager' && dbState.managerPermissions.includes(permission))) return next();
    return res.status(403).json({ error: 'Forbidden: insufficient manager permissions' });
  },
}));

import directorCustomersRouter from '../routes/director-customers.js';

let server: Server;
let base: string;

beforeAll(async () => {
  const app = express();
  app.use(express.json());
  app.use((req, _res, next) => {
    req.user = {
      id: 'test-user', email: 'director@example.test',
      role: String(req.headers['x-test-role'] ?? 'director'), name: 'Test Director',
    };
    next();
  });
  app.use('/director', directorCustomersRouter);
  server = app.listen(0, '127.0.0.1');
  await new Promise<void>(resolve => server.once('listening', resolve));
  base = `http://127.0.0.1:${(server.address() as { port: number }).port}`;
});

afterAll(() => new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve())));
beforeEach(() => {
  dbState.existingEmail = null;
  dbState.managerPermissions = [];
  dbState.inserted = [];
});

describe('POST /director/customers', () => {
  it('validates required and formatted input', async () => {
    const response = await fetch(`${base}/director/customers`, {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ name: ' ', email: 'bad-email' }),
    });
    expect(response.status).toBe(400);
  });

  it('requires the manager Users permission', async () => {
    const response = await fetch(`${base}/director/customers`, {
      method: 'POST', headers: { 'content-type': 'application/json', 'x-test-role': 'manager' },
      body: JSON.stringify({ name: 'Taylor Example', email: 'taylor@example.test' }),
    });
    expect(response.status).toBe(403);
  });

  it('rejects a duplicate email and creates no account', async () => {
    dbState.existingEmail = 'existing@example.test';
    const response = await fetch(`${base}/director/customers`, {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ name: 'Taylor Example', email: 'existing@example.test' }),
    });
    expect(response.status).toBe(409);
    expect(dbState.inserted).toHaveLength(0);
  });

  it('creates the customer and profile for a manager with Users access', async () => {
    dbState.managerPermissions = ['users'];
    const response = await fetch(`${base}/director/customers`, {
      method: 'POST', headers: { 'content-type': 'application/json', 'x-test-role': 'manager' },
      body: JSON.stringify({ name: 'Taylor Example', email: 'Taylor@Example.test', phone: '0400000000', birthday: '1990-03-04' }),
    });
    const result = await response.json() as { data: { email: string; role: string } };
    expect(response.status).toBe(201);
    expect(result.data).toMatchObject({ email: 'taylor@example.test', role: 'customer' });
    expect(dbState.inserted).toHaveLength(2);
    expect(JSON.stringify(result)).not.toContain('password');
  });
});
