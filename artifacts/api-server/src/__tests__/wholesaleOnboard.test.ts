import express from 'express';
import { createServer, type Server } from 'node:http';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

const state = vi.hoisted(() => ({
  role: 'manager',
  existingEmails: new Set<string>(),
  tiers: [{ id: 'tier-gold', name: 'Gold', discountPercent: 15, status: 'active' }],
  insertedUsers: [] as any[],
  insertedAccounts: [] as any[],
  auditLogs: [] as any[],
}));

vi.mock('@workspace/db', () => ({
  usersTable: { id: 'users.id', email: 'users.email' },
  wholesaleAccountsTable: {
    id: 'wa.id',
    status: 'wa.status',
    createdAt: 'wa.createdAt',
  },
  pricingTiersTable: {
    id: 'pt.id',
    name: 'pt.name',
    status: 'pt.status',
    defaultDiscountPct: 'pt.defaultDiscountPct',
    sortOrder: 'pt.sortOrder',
  },
  db: {
    select: () => ({
      from: (table: any) => ({
        where: (_cond?: any) => {
          if (table?.id === 'pt.id') {
            return Object.assign(Promise.resolve(state.tiers), {
              orderBy: () => Promise.resolve(state.tiers),
            });
          }
          if (table?.id === 'wa.id') {
            return Promise.resolve([{ total: state.insertedAccounts.length }]);
          }
          return Promise.resolve([]);
        },
        orderBy: () => ({
          limit: () => Promise.resolve(state.insertedAccounts),
        }),
      }),
    }),
    transaction: async (fn: (tx: any) => Promise<any>) => {
      const tx = {
        select: () => ({
          from: () => ({
            where: () =>
              Promise.resolve(
                state.existingEmails.size > 0 ? [{ id: 'existing-user' }] : [],
              ),
          }),
        }),
        insert: (table: any) => ({
          values: (val: any) => {
            if (table?.id === 'users.id') {
              state.insertedUsers.push(val);
              return Promise.resolve();
            }
            const row = { ...val, createdAt: new Date('2026-12-09T03:00:00Z') };
            state.insertedAccounts.push(row);
            return {
              returning: () => Promise.resolve([row]),
            };
          },
        }),
      };
      return fn(tx);
    },
  },
}));

vi.mock('../middlewares/auth.js', () => ({
  requireRole: (...allowed: string[]) => (req: any, res: any, next: any) => {
    req.user = {
      id: 'actor-1',
      email: 'manager@butterfield.test',
      role: state.role,
      name: 'Test Manager',
    };
    if (!allowed.includes(state.role)) {
      return res.status(403).json({ error: 'Forbidden' });
    }
    next();
  },
}));

vi.mock('../lib/auditLog.js', () => ({
  recordAuditLog: async (entry: any) => {
    state.auditLogs.push(entry);
  },
}));

import router from '../routes/wholesale-onboard.js';

let server: Server;
let baseUrl: string;

beforeAll(async () => {
  const app = express();
  app.use(express.json());
  app.use(router);
  server = createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  baseUrl = `http://127.0.0.1:${(server.address() as { port: number }).port}`;
});

afterAll(() => new Promise<void>((resolve) => server.close(() => resolve())));

beforeEach(() => {
  state.role = 'manager';
  state.existingEmails.clear();
  state.tiers = [{ id: 'tier-gold', name: 'Gold', discountPercent: 15, status: 'active' }];
  state.insertedUsers = [];
  state.insertedAccounts = [];
  state.auditLogs = [];
});

describe('wholesale-onboard routes', () => {
  it('blocks non-manager/director roles', async () => {
    for (const role of ['customer', 'staff', 'wholesale', 'shop_display']) {
      state.role = role;
      const res = await fetch(`${baseUrl}/meta`);
      expect(res.status).toBe(403);
    }
  });

  it('allows managers to register an immediately approved wholesale account', async () => {
    const res = await fetch(`${baseUrl}/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        companyName: 'Sunrise Cafe',
        contactName: 'Alex Nguyen',
        email: 'Alex@SunriseCafe.com.au',
        password: 'Cookie-4821',
        phone: '0412 345 678',
        abn: '12 345 678 901',
        deliveryAddress: '45 King St',
        suburb: 'Newtown',
        state: 'NSW',
        postcode: '2042',
        tierId: 'tier-gold',
      }),
    });
    expect(res.status).toBe(201);
    const json = (await res.json()) as { account: Record<string, unknown> };
    expect(json.account).toMatchObject({
      companyName: 'Sunrise Cafe',
      contactName: 'Alex Nguyen',
      email: 'alex@sunrisecafe.com.au',
      pricingTier: 'Gold',
      status: 'approved',
    });
    expect(state.insertedUsers).toHaveLength(1);
    expect(state.insertedUsers[0]).toMatchObject({
      email: 'alex@sunrisecafe.com.au',
      role: 'wholesale',
      status: 'active',
      isActive: 'true',
    });
    expect(state.insertedUsers[0].passwordHash).not.toBe('Cookie-4821');
    expect(state.insertedAccounts[0]).toMatchObject({
      status: 'approved',
      isSuspended: false,
      isActive: true,
      accountManager: 'Test Manager',
    });
  });

  it('rejects duplicate email with 409', async () => {
    state.existingEmails.add('dup@cafe.com');
    const res = await fetch(`${baseUrl}/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        companyName: 'Dup Cafe',
        contactName: 'Sam',
        email: 'dup@cafe.com',
        password: 'Password123',
      }),
    });
    expect(res.status).toBe(409);
    expect(state.insertedUsers).toHaveLength(0);
  });

  it('validates required fields and password length', async () => {
    const res = await fetch(`${baseUrl}/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        companyName: 'Short Pass Cafe',
        contactName: 'Sam',
        email: 'sam@cafe.com',
        password: '123',
      }),
    });
    expect(res.status).toBe(400);
    expect(state.insertedUsers).toHaveLength(0);
  });
});
