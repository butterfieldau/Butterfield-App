import express from 'express';
import type { Server } from 'node:http';
import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import {
  db,
  usersTable,
  customerProfilesTable,
  ordersTable,
} from '@workspace/db';
import { inArray, sql } from 'drizzle-orm';
import {
  ADMIN_PERFORMANCE_INDEX_NAMES,
  dropAdminPerformanceIndexes,
  ensureAdminPerformanceIndexesReady,
} from '../lib/ensureAdminPerformanceIndexesReady.js';
import { queryUnifiedOrders } from '../lib/unifiedOrders.js';
import { getUnifiedFinancialTransactions } from '../lib/financialService.js';

vi.mock('../middlewares/auth.js', () => ({
  requireRole: (...roles: string[]) => (req: any, res: any, next: any) =>
    !req.user
      ? res.status(401).json({ error: 'Unauthorized' })
      : roles.includes(req.user.role)
        ? next()
        : res.status(403).json({ error: 'Forbidden' }),
}));

vi.mock('../middlewares/managerPermission.js', () => ({
  requireManagerPermission: () => (_req: any, _res: any, next: any) => next(),
}));

describe('Admin performance indexes, structured JSONB search & pagination', () => {
  let server: Server;
  let baseUrl = '';
  const runId = `test-perf-${randomUUID().slice(0, 8)}`;
  const cust1Id = `${runId}-c1`;
  const cust2Id = `${runId}-c2`;
  const order1Id = `${runId}-o1`;
  const order2Id = `${runId}-o2`;

  beforeAll(async () => {
    const [{ default: customersRouter }, { default: peopleRouter }, { default: reportsExportRouter }] =
      await Promise.all([
        import('../routes/director-customers.js'),
        import('../routes/director-people.js'),
        import('../routes/director-reports-export.js'),
      ]);

    const app = express();
    app.use(express.json());
    app.use((req, _res, next) => {
      req.user = {
        id: `${runId}-director`,
        email: `${runId}-dir@test.local`,
        role: 'director',
        name: 'Perf Director',
      };
      next();
    });
    app.use('/director', customersRouter);
    app.use('/director', peopleRouter);
    app.use('/director', reportsExportRouter);

    await new Promise<void>((resolve) => {
      server = app.listen(0, () => {
        const addr = server.address();
        if (addr && typeof addr === 'object') baseUrl = `http://127.0.0.1:${addr.port}`;
        resolve();
      });
    });

    const now = Date.now();
    await db.insert(usersTable).values([
      {
        id: cust1Id,
        email: `${runId}-alpha@test.local`,
        passwordHash: 'x',
        role: 'customer',
        name: `Alpha ${runId}`,
        phone: '0400111222',
        status: 'active',
        createdAt: new Date(now - 2 * 86400_000),
      },
      {
        id: cust2Id,
        email: `${runId}-beta@test.local`,
        passwordHash: 'x',
        role: 'customer',
        name: `Beta ${runId}`,
        phone: '0400333444',
        status: 'active',
        createdAt: new Date(now - 1 * 86400_000),
      },
    ]);

    await db.insert(customerProfilesTable).values([
      { userId: cust1Id, referralCode: `REF-${runId}-1`, loyaltyPoints: 100, coffeeStampCount: 3, stampCount: 3 },
      { userId: cust2Id, referralCode: `REF-${runId}-2`, loyaltyPoints: 0, coffeeStampCount: 0, stampCount: 0 },
    ]);

    await db.insert(ordersTable).values([
      {
        id: order1Id,
        orderNumber: `PF-${runId.slice(-4)}-1`,
        userId: cust1Id,
        status: 'completed',
        type: 'pickup',
        source: 'customer_app',
        totalCents: 2400,
        items: [
          { name: `Pistachio Cookie ${runId}`, quantity: 4, unitPriceCents: 600, imageUrl: 'https://cdn.example/secret-token.jpg' },
        ],
        createdAt: new Date(now - 3600_000),
      },
      {
        id: order2Id,
        orderNumber: `PF-${runId.slice(-4)}-2`,
        userId: cust2Id,
        status: 'completed',
        type: 'pickup',
        source: 'pos',
        totalCents: 1200,
        items: [
          { name: `Flat White ${runId}`, quantity: 2, unitPriceCents: 600 },
        ],
        createdAt: new Date(now - 1800_000),
      },
    ]);
  });

  afterAll(async () => {
    await db.delete(ordersTable).where(inArray(ordersTable.id, [order1Id, order2Id]));
    await db.delete(customerProfilesTable).where(inArray(customerProfilesTable.userId, [cust1Id, cust2Id]));
    await db.delete(usersTable).where(inArray(usersTable.id, [cust1Id, cust2Id]));
    if (server) await new Promise<void>((resolve) => server.close(() => resolve()));
  });

  it('creates and cleanly reverses all admin performance indexes', async () => {
    await ensureAdminPerformanceIndexesReady();
    const res1 = await db.execute(sql`
      SELECT indexname FROM pg_indexes
      WHERE schemaname = 'public' AND indexname = ANY(ARRAY[${sql.join(ADMIN_PERFORMANCE_INDEX_NAMES.map((n) => sql`${n}`), sql`, `)}])
    `);
    const names1 = (((res1 as any).rows ?? res1) as Array<{ indexname: string }>).map((r) => r.indexname);
    expect(names1.length).toBe(ADMIN_PERFORMANCE_INDEX_NAMES.length);

    // Reversibility check: drop and recreate cleanly
    await dropAdminPerformanceIndexes();
    await ensureAdminPerformanceIndexesReady();
    const res2 = await db.execute(sql`
      SELECT indexname FROM pg_indexes
      WHERE schemaname = 'public' AND indexname = ANY(ARRAY[${sql.join(ADMIN_PERFORMANCE_INDEX_NAMES.map((n) => sql`${n}`), sql`, `)}])
    `);
    const names2 = (((res2 as any).rows ?? res2) as Array<{ indexname: string }>).map((r) => r.indexname);
    expect(names2.length).toBe(ADMIN_PERFORMANCE_INDEX_NAMES.length);
  });

  it('supports SQL search, structured JSONB item search (ignoring metadata fields), and pagination on GET /director/customers', async () => {
    // 1. Pagination test scoped by runId search
    const page1: any = await fetch(`${baseUrl}/director/customers?search=${encodeURIComponent(runId)}&limit=1&offset=0`).then((r) => r.json());
    expect(page1.data).toHaveLength(1);
    expect(page1.total).toBe(2);
    expect(page1.hasMore).toBe(true);

    const page2: any = await fetch(`${baseUrl}/director/customers?search=${encodeURIComponent(runId)}&limit=1&offset=1`).then((r) => r.json());
    expect(page2.data).toHaveLength(1);
    expect(page2.hasMore).toBe(false);
    expect(page2.data[0].id).not.toBe(page1.data[0].id);

    // 2. Structured JSONB search matches item name
    const byItem: any = await fetch(`${baseUrl}/director/customers?search=${encodeURIComponent(runId)}&searchOrders=${encodeURIComponent(`Pistachio Cookie ${runId}`)}`).then((r) => r.json());
    expect(byItem.data).toHaveLength(1);
    expect(byItem.data[0].id).toBe(cust1Id);

    // 3. Structured JSONB search does NOT false-match unrelated JSON fields like imageUrl
    const byFalseKey: any = await fetch(`${baseUrl}/director/customers?search=${encodeURIComponent(runId)}&searchOrders=secret-token`).then((r) => r.json());
    expect(byFalseKey.data).toHaveLength(0);
  });

  it('computes SQL topProducts accurately on GET /director/customers/:id', async () => {
    const detail: any = await fetch(`${baseUrl}/director/customers/${cust1Id}`).then((r) => r.json());
    expect(detail.data.orderStats.topProducts).toEqual([
      { name: `Pistachio Cookie ${runId}`, qty: 4 },
    ]);
  });

  it('returns pagination metadata on queryUnifiedOrders and getUnifiedFinancialTransactions', async () => {
    const unified = await queryUnifiedOrders({ search: runId, limit: 1, offset: 0 });
    expect(unified.data).toHaveLength(1);
    expect(unified.pagination.total).toBe(2);
    expect(unified.pagination.hasMore).toBe(true);

    const unifiedPage2 = await queryUnifiedOrders({ search: runId, limit: 1, offset: 1 });
    expect(unifiedPage2.data).toHaveLength(1);
    expect(unifiedPage2.pagination.hasMore).toBe(false);
    expect(unifiedPage2.data[0].id).not.toBe(unified.data[0].id);

    const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Australia/Sydney' }).format(new Date());
    const txns = await getUnifiedFinancialTransactions({ from: today, to: today, limit: 1, offset: 0 });
    expect(txns.limit).toBe(1);
    expect(txns.offset).toBe(0);
    expect(typeof txns.hasMore).toBe('boolean');
  });

  it('rejects oversized export ranges (>366 days) on GET /director/reports/export', async () => {
    const resp = await fetch(`${baseUrl}/director/reports/export?from=2024-01-01&to=2026-12-19`);
    expect(resp.status).toBe(400);
  });
});
