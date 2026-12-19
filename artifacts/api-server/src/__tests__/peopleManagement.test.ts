import express from 'express';
import type { Server } from 'node:http';
import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import {
  db,
  usersTable,
  customerProfilesTable,
  ordersTable,
  wholesaleAccountsTable,
  wholesaleOrdersTable,
  staffProfilesTable,
  managerProfilesTable,
  staffShiftsTable,
  staffRosterTable,
  staffLeaveRequestsTable,
} from '@workspace/db';
import { eq, inArray } from 'drizzle-orm';
import {
  getForbiddenStaffEditFields,
  getForbiddenWholesaleEditFields,
  sanitizeStaffProfileForViewer,
  sanitizeWholesaleAccountForViewer,
} from '../lib/peoplePrivacy.js';
import { buildWholesaleAccountStatement } from '../lib/wholesaleAccountStatement.js';
import { ensureWorkforceSchemaReady } from '../lib/ensureWorkforceSchemaReady.js';

vi.mock('../middlewares/auth.js', () => ({
  requireRole: (...roles: string[]) => (req: any, res: any, next: any) =>
    !req.user
      ? res.status(401).json({ error: 'Unauthorized' })
      : roles.includes(req.user.role)
        ? next()
        : res.status(403).json({ error: 'Forbidden' }),
}));

import directorCustomersRouter from '../routes/director-customers.js';
import directorPeopleRouter from '../routes/director-people.js';
import directorRouter from '../routes/director.js';

describe('peoplePrivacy helpers', () => {
  it('strips TFN, DOB, hourlyRateCents, and clockPin hashes for managers viewing other staff', () => {
    const raw = {
      userId: 'u-1',
      employeeId: 'EMP-1',
      position: 'Baker',
      taxFileNumber: '123-456-789',
      dateOfBirth: '1995-04-12',
      hourlyRateCents: 3250,
      clockPin: '$2a$10$hash',
      settingsPinHash: '$2a$10$hash2',
    };
    const forManager = sanitizeStaffProfileForViewer(raw, 'manager', { isSelf: false })!;
    expect(forManager.taxFileNumber).toBeNull();
    expect(forManager.dateOfBirth).toBeNull();
    expect(forManager.hourlyRateCents).toBeNull();
    expect((forManager as any).clockPin).toBeUndefined();
    expect((forManager as any).settingsPinHash).toBeUndefined();
    expect(forManager.hasClockPin).toBe(true);
    expect(forManager.sensitiveFieldsRedacted).toBe(true);

    const forDirector = sanitizeStaffProfileForViewer(raw, 'director', { isSelf: false })!;
    expect(forDirector.taxFileNumber).toBe('123-456-789');
    expect(forDirector.dateOfBirth).toBe('1995-04-12');
    expect(forDirector.hourlyRateCents).toBe(3250);
    expect((forDirector as any).clockPin).toBeUndefined();
    expect(forDirector.hasClockPin).toBe(true);
    expect(forDirector.sensitiveFieldsRedacted).toBe(false);
  });

  it('redacts wholesale financial terms for managers but preserves them for directors', () => {
    const raw = {
      id: 'wa-1',
      companyName: 'Test Cafe',
      creditEnabled: true,
      creditLimitCents: 500000,
      creditNotes: 'Approved by CEO',
      paymentTerms: 'net_14',
      pricingTier: 'gold',
      tierId: 'tier-1',
      customPricingEnabled: true,
      internalNotes: 'Confidential margin note',
    };
    const forManager = sanitizeWholesaleAccountForViewer(raw, 'manager')!;
    expect(forManager.creditEnabled).toBe(false);
    expect(forManager.creditLimitCents).toBeNull();
    expect(forManager.creditNotes).toBeNull();
    expect(forManager.paymentTerms).toBeNull();
    expect(forManager.pricingTier).toBeNull();
    expect(forManager.tierId).toBeNull();
    expect(forManager.internalNotes).toBeNull();
    expect(forManager.financialTermsRedacted).toBe(true);

    const forDirector = sanitizeWholesaleAccountForViewer(raw, 'director')!;
    expect(forDirector.creditLimitCents).toBe(500000);
    expect(forDirector.paymentTerms).toBe('net_14');
    expect(forDirector.internalNotes).toBe('Confidential margin note');
    expect(forDirector.financialTermsRedacted).toBe(false);
  });

  it('identifies forbidden edit fields for managers', () => {
    expect(getForbiddenStaffEditFields({ hourlyRateCents: 3000, position: 'Lead' }, 'manager')).toEqual(['hourlyRateCents']);
    expect(getForbiddenStaffEditFields({ taxFileNumber: '111', dateOfBirth: '1990-01-01' }, 'director')).toEqual([]);
    expect(getForbiddenWholesaleEditFields({ creditLimitCents: 1000, companyName: 'X' }, 'manager')).toEqual(['creditLimitCents']);
    expect(getForbiddenWholesaleEditFields({ paymentTerms: 'net_30', internalNotes: 'hi' }, 'master')).toEqual([]);
  });
});

describe('Unified People & Account Management API integration', () => {
  const runId = `test-people-${randomUUID().slice(0, 8)}`;
  const customerId = `${runId}-cust`;
  const wholesaleUserId = `${runId}-ws-user`;
  const wholesaleAccountId = `${runId}-ws-acct`;
  const staffUserId = `${runId}-staff`;
  const managerUserId = `${runId}-mgr`;
  const directorUserId = `${runId}-dir`;
  const createdUserIds = [customerId, wholesaleUserId, staffUserId, managerUserId, directorUserId];

  let server: Server;
  let base: string;

  const fetchAs = (role: string, userId: string, path: string, init?: RequestInit) =>
    fetch(`${base}${path}`, {
      ...init,
      headers: {
        'content-type': 'application/json',
        'x-test-role': role,
        'x-test-user-id': userId,
        ...(init?.headers ?? {}),
      },
    });

  beforeAll(async () => {
    const app = express();
    app.use(express.json());
    app.use((req, _res, next) => {
      const role = req.headers['x-test-role'];
      const uid = req.headers['x-test-user-id'];
      if (role) {
        req.user = {
          id: String(uid ?? 'test-user'),
          role: String(role) as any,
          name: 'Test User',
          email: 'test@example.invalid',
        };
      }
      req.log = { warn: vi.fn(), error: vi.fn(), info: vi.fn() } as any;
      next();
    });
    app.use('/director', directorCustomersRouter);
    app.use('/director', directorPeopleRouter);
    app.use('/director', directorRouter);

    server = app.listen(0, '127.0.0.1');
    await new Promise<void>((resolve) => server.once('listening', resolve));
    base = `http://127.0.0.1:${(server.address() as { port: number }).port}`;

    // Seed users
    await db.insert(usersTable).values([
      { id: customerId, email: `${customerId}@test.invalid`, passwordHash: 'x', role: 'customer', name: 'High Volume Customer', status: 'active' },
      { id: wholesaleUserId, email: `${wholesaleUserId}@test.invalid`, passwordHash: 'x', role: 'wholesale', name: 'Cafe Owner', status: 'active' },
      { id: staffUserId, email: `${staffUserId}@test.invalid`, passwordHash: 'x', role: 'staff', name: 'Alex Baker', status: 'active' },
      { id: managerUserId, email: `${managerUserId}@test.invalid`, passwordHash: 'x', role: 'manager', name: 'Store Manager', status: 'active' },
      { id: directorUserId, email: `${directorUserId}@test.invalid`, passwordHash: 'x', role: 'director', name: 'Director Admin', status: 'active' },
    ]);

    // Manager with 'users' permission
    await db.insert(managerProfilesTable).values({
      userId: managerUserId,
      permissions: JSON.stringify(['users', 'orders']),
      createdByUserId: directorUserId,
    });

    // Customer profile + 60 valid orders (exceeds old 50-row cap!) + 2 cancelled + 1 refunded + 1 voided
    await db.insert(customerProfilesTable).values({
      userId: customerId,
      referralCode: `REF-${runId}`,
      loyaltyPoints: 420,
      loyaltyTier: 'gold',
      totalSpentCents: 100, // intentionally stale to prove SQL aggregation is used!
      totalVisits: 1,
    });

    const orderRows: any[] = [];
    const now = Date.now();
    for (let i = 0; i < 60; i++) {
      orderRows.push({
        id: `${runId}-ord-${i}`,
        userId: customerId,
        type: i % 3 === 0 ? 'delivery' : 'pickup',
        status: 'completed',
        items: [{ name: 'Choc Chip Cookie', quantity: 2 }],
        subtotalCents: 1500,
        totalCents: 1500,
        createdAt: new Date(now - i * 3600_000),
      });
    }
    orderRows.push(
      { id: `${runId}-ord-cancel-1`, userId: customerId, type: 'pickup', status: 'cancelled', items: [], subtotalCents: 5000, totalCents: 5000, createdAt: new Date(now - 1000) },
      { id: `${runId}-ord-cancel-2`, userId: customerId, type: 'pickup', status: 'cancelled', items: [], subtotalCents: 2000, totalCents: 2000, createdAt: new Date(now - 2000) },
      { id: `${runId}-ord-refund-1`, userId: customerId, type: 'pickup', status: 'refunded', items: [], subtotalCents: 3000, totalCents: 3000, createdAt: new Date(now - 3000) },
      { id: `${runId}-ord-void-1`, userId: customerId, type: 'pickup', status: 'voided', items: [], subtotalCents: 4000, totalCents: 4000, createdAt: new Date(now - 4000) },
    );
    await db.insert(ordersTable).values(orderRows);

    // Wholesale account + orders
    await db.insert(wholesaleAccountsTable).values({
      id: wholesaleAccountId,
      userId: wholesaleUserId,
      companyName: 'Sunrise Espresso Pty Ltd',
      abn: '12 345 678 901',
      contactName: 'Cafe Owner',
      email: 'owner@sunrise.invalid',
      accountsEmail: 'accounts@sunrise.invalid',
      status: 'approved',
      creditEnabled: true,
      creditLimitCents: 200000,
      paymentTerms: 'net_14',
      pricingTier: 'gold',
      notes: 'Deliver via rear lane',
      internalNotes: 'Key wholesale partner',
      creditNotes: 'Reviewed quarterly',
    });

    await db.insert(wholesaleOrdersTable).values([
      {
        id: `${runId}-wso-1`,
        accountId: wholesaleAccountId,
        userId: wholesaleUserId,
        status: 'confirmed',
        items: [{ productName: 'Box of 12', qty: 2, unitPriceCents: 4000 }],
        totalCents: 8000,
        isPaid: false,
        stripePaymentStatus: 'pending',
        createdAt: new Date(now - 30 * 86400_000), // overdue on net_14
      },
      {
        id: `${runId}-wso-2`,
        accountId: wholesaleAccountId,
        userId: wholesaleUserId,
        status: 'delivered',
        items: [{ productName: 'Box of 12', qty: 3, unitPriceCents: 4000 }],
        totalCents: 12000,
        isPaid: true,
        paidAt: new Date(now - 5 * 86400_000),
        stripePaymentStatus: 'paid',
        paymentMethodType: 'credit_card',
        createdAt: new Date(now - 10 * 86400_000),
      },
      {
        id: `${runId}-wso-3`,
        accountId: wholesaleAccountId,
        userId: wholesaleUserId,
        status: 'cancelled',
        items: [],
        totalCents: 9999,
        isPaid: false,
        stripePaymentStatus: 'pending',
        createdAt: new Date(now - 2 * 86400_000),
      },
    ]);

    // Ensure workforce schema columns (roster_id, approved_hourly_rate_cents) exist
    await ensureWorkforceSchemaReady();

    // Staff profile + shift + roster + leave
    await db.insert(staffProfilesTable).values({
      userId: staffUserId,
      employeeId: `EMP-${runId}`,
      position: 'Head Baker',
      department: 'kitchen',
      employmentStatus: 'full-time',
      isManager: false,
      approvedByAdmin: true,
      hourlyRateCents: 3500,
      taxFileNumber: '987-654-321',
      dateOfBirth: '1992-08-15',
      clockPin: '$2a$10$fakehash',
    });

    const shiftStart = new Date(now - 6 * 3600_000);
    const shiftEnd = new Date(now - 2 * 3600_000); // 4h shift = 240 mins, 30m break = 210 paid mins = 3.5h
    await db.insert(staffShiftsTable).values({
      id: `${runId}-shift-1`,
      userId: staffUserId,
      clockIn: shiftStart,
      clockOut: shiftEnd,
      hoursWorked: '3.50',
      unpaidBreakMins: 30,
      approvedAt: new Date(),
      approvedById: directorUserId,
    });

    await db.insert(staffRosterTable).values({
      id: `${runId}-roster-1`,
      userId: staffUserId,
      date: '2026-12-20',
      startTime: '06:00',
      endTime: '14:00',
      role: 'crew',
      createdBy: directorUserId,
    });

    await db.insert(staffLeaveRequestsTable).values({
      id: `${runId}-leave-1`,
      userId: staffUserId,
      startDate: '2026-12-24',
      endDate: '2026-12-26',
      type: 'annual',
      reason: 'Family holiday',
      status: 'pending',
    });
  });

  afterAll(async () => {
    await db.delete(ordersTable).where(eq(ordersTable.userId, customerId));
    await db.delete(wholesaleOrdersTable).where(eq(wholesaleOrdersTable.accountId, wholesaleAccountId));
    await db.delete(wholesaleAccountsTable).where(eq(wholesaleAccountsTable.id, wholesaleAccountId));
    await db.delete(customerProfilesTable).where(eq(customerProfilesTable.userId, customerId));
    await db.delete(staffShiftsTable).where(eq(staffShiftsTable.userId, staffUserId));
    await db.delete(staffRosterTable).where(eq(staffRosterTable.userId, staffUserId));
    await db.delete(staffLeaveRequestsTable).where(eq(staffLeaveRequestsTable.userId, staffUserId));
    await db.delete(staffProfilesTable).where(eq(staffProfilesTable.userId, staffUserId));
    await db.delete(managerProfilesTable).where(eq(managerProfilesTable.userId, managerUserId));
    await db.delete(usersTable).where(inArray(usersTable.id, createdUserIds));
    await new Promise<void>((resolve, reject) => server.close((err) => (err ? reject(err) : resolve())));
  });

  it('matches customer lifetime spend & order count across list and detail views even beyond 50 orders', async () => {
    const listRes = await fetchAs('director', directorUserId, `/director/customers?search=${encodeURIComponent('High Volume Customer')}`);
    expect(listRes.status).toBe(200);
    const listBody = (await listRes.json()) as { data: any[] };
    const listed = listBody.data.find((c) => c.id === customerId);
    expect(listed).toBeDefined();
    expect(listed.orderCount).toBe(60);
    expect(listed.totalSpentCents).toBe(90000);

    const detailRes = await fetchAs('director', directorUserId, `/director/customers/${customerId}`);
    expect(detailRes.status).toBe(200);
    const detail = ((await detailRes.json()) as { data: any }).data;
    expect(detail.orderStats.orderCount).toBe(listed.orderCount);
    expect(detail.orderStats.totalSpentCents).toBe(listed.totalSpentCents);
    expect(detail.orderStats.avgOrderCents).toBe(1500);
    expect(detail.orderStats.totalOrderRecords).toBe(64);
    expect(detail.orderStats.cancelledCount).toBe(2);
    expect(detail.orderStats.refundedCount).toBe(1);
    expect(detail.orders.length).toBe(50);

    // Complete paginated order history
    const page2Res = await fetchAs('director', directorUserId, `/director/customers/${customerId}/orders?limit=25&offset=50`);
    expect(page2Res.status).toBe(200);
    const page2 = (await page2Res.json()) as { data: any[]; total: number };
    expect(page2.total).toBe(64);
    expect(page2.data.length).toBe(14);
  });

  it('aligns wholesale profile balances with buildWholesaleAccountStatement and enforces manager financial privacy', async () => {
    const [accountRow] = await db.select().from(wholesaleAccountsTable).where(eq(wholesaleAccountsTable.id, wholesaleAccountId));
    const orderRows = await db.select().from(wholesaleOrdersTable).where(eq(wholesaleOrdersTable.accountId, wholesaleAccountId));
    const expectedStatement = buildWholesaleAccountStatement(accountRow, orderRows);

    const dirRes = await fetchAs('director', directorUserId, `/director/people/wholesale/${wholesaleAccountId}`);
    expect(dirRes.status).toBe(200);
    const dirData = ((await dirRes.json()) as { data: any }).data;
    expect(dirData.financialSummary.outstandingBalanceCents).toBe(expectedStatement.totals.outstandingCents);
    expect(dirData.financialSummary.overdueCents).toBe(expectedStatement.totals.overdueCents);
    expect(dirData.financialSummary.totalPaidCents).toBe(12000);
    expect(dirData.payments.length).toBe(1);
    expect(dirData.account.creditLimitCents).toBe(200000);
    expect(dirData.notes.internalNotes).toBe('Key wholesale partner');

    // Manager sees operational business details & orders, but financial terms & internal notes are redacted
    const mgrRes = await fetchAs('manager', managerUserId, `/director/people/wholesale/${wholesaleAccountId}`);
    expect(mgrRes.status).toBe(200);
    const mgrData = ((await mgrRes.json()) as { data: any }).data;
    expect(mgrData.account.companyName).toBe('Sunrise Espresso Pty Ltd');
    expect(mgrData.account.creditLimitCents).toBeNull();
    expect(mgrData.account.paymentTerms).toBeNull();
    expect(mgrData.pricing.redacted).toBe(true);
    expect(mgrData.notes.internalNotes).toBeNull();
    expect(mgrData.notes.creditNotes).toBeNull();

    // Manager cannot edit wholesale financial fields
    const patchRes = await fetchAs('manager', managerUserId, `/director/wholesale/${wholesaleAccountId}`, {
      method: 'PATCH',
      body: JSON.stringify({ creditLimitCents: 999999 }),
    });
    expect(patchRes.status).toBe(403);
  });

  it('surfaces full staff employment/payroll data to directors and redacts sensitive fields from managers', async () => {
    const dirRes = await fetchAs('director', directorUserId, `/director/people/staff/${staffUserId}`);
    expect(dirRes.status).toBe(200);
    const dirData = ((await dirRes.json()) as { data: any }).data;
    expect(dirData.staffProfile.taxFileNumber).toBe('987-654-321');
    expect(dirData.staffProfile.dateOfBirth).toBe('1992-08-15');
    expect(dirData.staffProfile.hourlyRateCents).toBe(3500);
    expect(dirData.staffProfile.clockPin).toBeUndefined();
    expect(dirData.staffProfile.hasClockPin).toBe(true);
    expect(dirData.rosteredShifts.length).toBe(1);
    expect(dirData.availability.leaveRequests.length).toBe(1);
    expect(dirData.timesheets.length).toBe(1);
    expect(dirData.payrollHistory.length).toBe(1);
    expect(dirData.payrollHistory[0].totalHours).toBe(3.5);
    expect(dirData.payrollHistory[0].grossPayCents).toBe(12250);

    // Manager receives redacted sensitive employee fields
    const mgrRes = await fetchAs('manager', managerUserId, `/director/people/staff/${staffUserId}`);
    expect(mgrRes.status).toBe(200);
    const mgrData = ((await mgrRes.json()) as { data: any }).data;
    expect(mgrData.sensitiveFieldsRedacted).toBe(true);
    expect(mgrData.staffProfile.taxFileNumber).toBeNull();
    expect(mgrData.staffProfile.dateOfBirth).toBeNull();
    expect(mgrData.staffProfile.hourlyRateCents).toBeNull();
    expect(mgrData.payrollHistory[0].totalHours).toBe(3.5);
    expect(mgrData.payrollHistory[0].grossPayCents).toBeNull();
    expect(mgrData.payrollHistory[0].payRedacted).toBe(true);

    // Legacy /director/users and /director/staff/:userId also redact for managers
    const legacyUsersRes = await fetchAs('manager', managerUserId, '/director/users');
    expect(legacyUsersRes.status).toBe(200);
    const legacyStaff = ((await legacyUsersRes.json()) as { data: any[] }).data.find((u) => u.id === staffUserId);
    expect(legacyStaff.staffProfile.taxFileNumber).toBeNull();
    expect(legacyStaff.staffProfile.dateOfBirth).toBeNull();
    expect(legacyStaff.staffProfile.hourlyRateCents).toBeNull();

    // Manager blocked from modifying sensitive staff fields
    const patchRes = await fetchAs('manager', managerUserId, `/director/staff/${staffUserId}`, {
      method: 'PATCH',
      body: JSON.stringify({ hourlyRateCents: 9900 }),
    });
    expect(patchRes.status).toBe(403);
  });

  it('blocks staff and customer roles from all People endpoints', async () => {
    for (const role of ['staff', 'customer', 'wholesale']) {
      expect((await fetchAs(role, 'u-x', '/director/people/summary')).status).toBe(403);
      expect((await fetchAs(role, 'u-x', '/director/people/wholesale')).status).toBe(403);
      expect((await fetchAs(role, 'u-x', '/director/people/staff')).status).toBe(403);
      expect((await fetchAs(role, 'u-x', '/director/customers')).status).toBe(403);
    }
  });
});
