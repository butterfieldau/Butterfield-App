import express from 'express';
import type { Server } from 'node:http';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

const exportState = vi.hoisted(() => ({
  selectResults: [] as unknown[][],
  registerReports: [] as any[],
}));

vi.mock('@workspace/db', () => {
  const table = new Proxy({}, { get: (_target, key) => String(key) });
  return {
    db: {
      select: () => {
        const builder: any = {};
        for (const method of ['from', 'where', 'groupBy', 'orderBy', 'leftJoin', 'innerJoin']) {
          builder[method] = () => builder;
        }
        builder.then = (resolve: (value: unknown[]) => unknown, reject: (error: unknown) => unknown) =>
          Promise.resolve(exportState.selectResults.shift() ?? []).then(resolve, reject);
        return builder;
      },
    },
    ordersTable: table,
    usersTable: table,
    wholesaleOrdersTable: table,
    wholesaleAccountsTable: table,
    staffShiftsTable: table,
    staffProfilesTable: table,
    staffWastageTable: table,
    customerProfilesTable: table,
    loyaltyTransactionsTable: table,
  };
});

vi.mock('drizzle-orm', () => {
  const expression = () => ({});
  const sql = () => ({});
  return {
    and: expression,
    gte: expression,
    lte: expression,
    eq: expression,
    desc: expression,
    sql,
  };
});

vi.mock('../middlewares/auth.js', () => ({
  requireRole: () => (_req: any, _res: any, next: any) => next(),
}));

vi.mock('../middlewares/managerPermission.js', () => ({
  requireManagerPermission: () => (_req: any, _res: any, next: any) => next(),
}));

vi.mock('../lib/registers.js', () => ({
  listRegisterSessionReports: async () => exportState.registerReports,
}));

import directorReportsExportRouter from '../routes/director-reports-export.js';

let server: Server;
let base: string;

beforeAll(async () => {
  const app = express();
  app.use((req, _res, next) => {
    req.user = { id: 'director-test', email: 'director@example.test', role: 'director', name: 'Director' };
    next();
  });
  app.use('/director', directorReportsExportRouter);
  server = app.listen(0, '127.0.0.1');
  await new Promise<void>(resolve => server.once('listening', resolve));
  base = `http://127.0.0.1:${(server.address() as { port: number }).port}`;
});

afterAll(() => new Promise<void>((resolve, reject) =>
  server.close(error => error ? reject(error) : resolve())));

beforeEach(() => {
  exportState.selectResults = [];
  exportState.registerReports = [];
});

async function exportCsv(kind: string) {
  return fetch(`${base}/director/reports/export/${kind}?from=2026-12-01&to=2026-12-27`);
}

describe('Director report CSV exports', () => {
  it('exports the business workbook as an Excel download', async () => {
    exportState.selectResults = [[], [], [], []];
    const response = await fetch(`${base}/director/reports/export?from=2026-12-01&to=2026-12-27`);
    const file = await response.arrayBuffer();
    expect(response.status).toBe(200);
    expect(response.headers.get('content-type')).toContain('spreadsheetml');
    expect(response.headers.get('content-disposition')).toContain('.xlsx');
    expect(file.byteLength).toBeGreaterThan(0);
  });

  it('exports register sessions', async () => {
    exportState.registerReports = [{
      tradingDate: '2026-12-20',
      registerName: 'Front Register',
      registerLocation: 'Merrylands',
      openedByName: 'Alex',
      closedByName: 'Alex',
      autoClosed: false,
      closeNote: null,
      varianceNote: null,
      summary: {
        startingFloatCents: 10000,
        cashSalesCents: 20000,
        cardSalesCents: 30000,
        otherSalesCents: 0,
        totalRefundsCents: 0,
        discountsCents: 0,
        surchargesCents: 0,
        cashAddedCents: 0,
        cashRemovedCents: 0,
        expectedCashCents: 30000,
        actualCountedCashCents: 30000,
        varianceCents: 0,
        totalSalesCents: 50000,
      },
    }];
    const response = await exportCsv('register');
    const csv = await response.text();
    expect(response.headers.get('content-type')).toContain('text/csv');
    expect(csv).toContain('Front Register');
    expect(csv).toContain('2026-12-20');
  });

  it('exports staff hours and estimated wages', async () => {
    exportState.selectResults = [[{
      name: 'Alex',
      employeeId: 'BF-01',
      position: 'Crew',
      clockIn: new Date('2026-12-20T00:00:00Z'),
      clockOut: new Date('2026-12-20T08:00:00Z'),
      unpaidBreakMins: 30,
      hourlyRateCents: 3000,
      approvedAt: new Date('2026-12-21T00:00:00Z'),
    }]];
    const csv = await (await exportCsv('staff-hours')).text();
    expect(csv).toContain('Alex');
    expect(csv).toContain('7.50');
    expect(csv).toContain('225.00');
  });

  it('exports wastage entries', async () => {
    exportState.selectResults = [[{
      productName: 'Chocolate Cookie',
      quantity: '2',
      unit: 'units',
      reason: 'Damaged',
      estimatedCostCents: 500,
      notes: 'Cracked',
      createdAt: new Date('2026-12-20T00:00:00Z'),
      staffName: 'Alex',
    }]];
    const csv = await (await exportCsv('wastage')).text();
    expect(csv).toContain('Chocolate Cookie');
    expect(csv).toContain('Damaged');
    expect(csv).toContain('5.00');
  });

  it('exports customer details and lifetime order spend', async () => {
    exportState.selectResults = [
      [{ id: 'customer-1', name: 'Taylor', email: 'taylor@example.test', phone: '0400000000', createdAt: new Date('2026-12-10T00:00:00Z'), loyaltyTier: 'gold', loyaltyPoints: 40 }],
      [{ userId: 'customer-1', totalCents: 12500 }],
    ];
    const csv = await (await exportCsv('customers')).text();
    expect(csv).toContain('Taylor');
    expect(csv).toContain('gold');
    expect(csv).toContain('125.00');
  });

  it('exports product sales for the selected period', async () => {
    exportState.selectResults = [[{
      items: [{ name: 'Flat White', quantity: 2, unitPriceCents: 550 }],
    }]];
    const csv = await (await exportCsv('products')).text();
    expect(csv).toContain('Flat White');
    expect(csv).toContain('2');
    expect(csv).toContain('11.00');
  });

  it('exports wholesale orders', async () => {
    exportState.selectResults = [[{
      orderNumber: 'WS-123',
      companyName: 'Example Cafe',
      contactName: 'Taylor',
      poReference: 'PO-22',
      status: 'confirmed',
      deliveryType: 'delivery',
      totalCents: 25000,
      refundedCents: 0,
      isPaid: true,
      invoiceNumber: 'INV-22',
      invoiceStatus: 'paid',
      createdAt: new Date('2026-12-20T00:00:00Z'),
    }]];
    const csv = await (await exportCsv('wholesale')).text();
    expect(csv).toContain('Example Cafe');
    expect(csv).toContain('PO-22');
    expect(csv).toContain('250.00');
  });

  it('exports loyalty transactions', async () => {
    exportState.selectResults = [[{
      customerName: 'Taylor',
      customerEmail: 'taylor@example.test',
      points: 5,
      type: 'earn',
      description: 'Purchase points',
      referenceId: 'order-1',
      createdAt: new Date('2026-12-20T00:00:00Z'),
    }]];
    const csv = await (await exportCsv('loyalty')).text();
    expect(csv).toContain('Taylor');
    expect(csv).toContain('Purchase points');
    expect(csv).toContain('order-1');
  });

  it('rejects invalid date ranges and unknown report types', async () => {
    const invalidDate = await fetch(`${base}/director/reports/export/register?from=2026-02-30&to=2026-12-27`);
    const unknown = await exportCsv('unknown');
    expect(invalidDate.status).toBe(400);
    expect(unknown.status).toBe(404);
  });
});
