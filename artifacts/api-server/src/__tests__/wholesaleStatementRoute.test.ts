import express from 'express';
import type { Server } from 'node:http';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

const state = vi.hoisted(() => ({
  account: {
    id: 'account-a', companyName: 'Test Wholesale', contactName: 'Accounts',
    email: null, accountsEmail: null, abn: null, paymentTerms: 'net_14',
  } as Record<string, unknown> | null,
  transactions: 0,
}));
vi.mock('@workspace/db', () => {
  const accounts = { id: 'id' };
  const orders = { accountId: 'account_id' };
  return {
    wholesaleAccountsTable: accounts, wholesaleOrdersTable: orders,
    db: {
      transaction: async (fn: (tx: unknown) => Promise<unknown>, config: unknown) => {
        state.transactions++;
        expect(config).toEqual({ isolationLevel: 'repeatable read', accessMode: 'read only' });
        return fn({
          select: () => ({
            from: (table: unknown) => ({
              where: async () => table === accounts ? (state.account ? [state.account] : []) : [],
            }),
          }),
        });
      },
    },
  };
});
vi.mock('../middlewares/auth.js', () => ({
  requireRole: (...roles: string[]) => (req: any, res: any, next: any) =>
    !req.user ? res.status(401).json({ error: 'Sign in required' }) :
      roles.includes(req.user.role) ? next() : res.status(403).json({ error: 'Forbidden' }),
}));
import { wholesaleStatementsRouter } from '../routes/wholesale-statements.js';

let server: Server;
let base: string;
beforeAll(async () => {
  const app = express();
  app.use((req, _res, next) => {
    const role = req.headers['x-test-role'];
    if (role) req.user = { id: 'test', role: String(role), name: 'Test', email: 'test@example.invalid' };
    req.log = { warn: vi.fn() } as any;
    next();
  });
  app.use('/director', wholesaleStatementsRouter);
  app.get('/director/orders', (_req, res) => res.json({ unaffected: true }));
  server = app.listen(0, '127.0.0.1');
  await new Promise<void>(resolve => server.once('listening', resolve));
  base = `http://127.0.0.1:${(server.address() as { port: number }).port}`;
});
beforeEach(() => { state.transactions = 0; });
afterAll(() => new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve())));

describe('wholesale statement endpoint access and privacy', () => {
  it.each(['director', 'master'])('allows %s to generate a no-cache statement with no writes', async role => {
    const res = await fetch(`${base}/director/wholesale/account-a/statement`, { headers: { 'x-test-role': role } });
    expect(res.status).toBe(200);
    expect(res.headers.get('cache-control')).toBe('private, no-store');
    const statement = await res.json() as { totals: { outstandingCents: number } };
    expect(statement.totals.outstandingCents).toBe(0);
    expect(state.transactions).toBe(1);
  });
  it.each(['manager', 'staff', 'customer', 'wholesale', 'shop_display'])('blocks %s before querying account information', async role => {
    const res = await fetch(`${base}/director/wholesale/account-a/statement`, { headers: { 'x-test-role': role } });
    expect(res.status).toBe(403);
    expect(state.transactions).toBe(0);
  });
  it('requires authentication', async () => {
    expect((await fetch(`${base}/director/wholesale/account-a/statement`)).status).toBe(401);
    expect(state.transactions).toBe(0);
  });
  it('returns not found for a missing account', async () => {
    const saved = state.account;
    state.account = null;
    try {
      expect((await fetch(`${base}/director/wholesale/missing/statement`, { headers: { 'x-test-role': 'director' } })).status).toBe(404);
    } finally { state.account = saved; }
  });
  it('does not intercept any other manager endpoint', async () => {
    expect((await fetch(`${base}/director/orders`, { headers: { 'x-test-role': 'manager' } })).status).toBe(200);
    expect(state.transactions).toBe(0);
  });
});
