import { Router } from 'express';
import {
  db,
  usersTable,
  customerProfilesTable,
  staffProfilesTable,
  managerProfilesTable,
  staffShiftsTable,
  staffRosterTable,
  staffLeaveRequestsTable,
  staffStoreAssignmentsTable,
  storesTable,
  wholesaleAccountsTable,
  wholesaleOrdersTable,
  wholesaleCardsTable,
  pricingTiersTable,
  customerPricingTable,
  productsTable,
} from '@workspace/db';
import { eq, desc, asc, and, ne, isNull, count, sql, inArray } from 'drizzle-orm';
import { requireRole } from '../middlewares/auth.js';
import { requireManagerPermission } from '../middlewares/managerPermission.js';
import {
  isDirectorOrMaster,
  sanitizeStaffProfileForViewer,
  sanitizeWholesaleAccountForViewer,
} from '../lib/peoplePrivacy.js';
import { buildWholesaleAccountStatement } from '../lib/wholesaleAccountStatement.js';
import { formatInvoiceNumber } from '../lib/formatInvoiceNumber.js';
import { sydneyDateParts } from '../lib/sydneyTime.js';
import { ensureWorkforceSchemaReady } from '../lib/ensureWorkforceSchemaReady.js';

const router = Router();

// Scope guards per-route so this router never intercepts unrelated manager paths.
const allowedRoles = requireRole('director', 'manager', 'master');
const requireUsers = requireManagerPermission('users');

function getRouteParam(value: string | string[] | undefined): string {
  return Array.isArray(value) ? value[0] ?? '' : value ?? '';
}

function safeParseJsonArray(raw: string | null | undefined): string[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.map(String) : [];
  } catch {
    return [];
  }
}

function safeParseEmergencyContact(
  raw: string | null | undefined,
): { name?: string | null; phone?: string | null; relationship?: string | null } | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === 'object') return parsed;
    return null;
  } catch {
    return null;
  }
}

function sydneyWeekStartKey(date: Date): string {
  const parts = sydneyDateParts(date);
  const daysBack = parts.dayOfWeek === 0 ? 6 : parts.dayOfWeek - 1;
  const anchor = new Date(Date.UTC(parts.year, parts.month - 1, parts.day - daysBack));
  return anchor.toISOString().slice(0, 10);
}

// ── GET /director/people/summary ─────────────────────────────────────────────
router.get('/people/summary', allowedRoles, requireUsers, async (_req, res) => {
  const [
    [customerCount],
    [wholesaleTotal],
    [wholesalePending],
    [wholesaleSuspended],
    [staffActive],
    [staffPending],
    [staffTerminated],
  ] = await Promise.all([
    db.select({ count: count() }).from(usersTable).where(sql`${usersTable.role} IN ('customer', 'wholesale')`),
    db.select({ count: count() }).from(wholesaleAccountsTable),
    db.select({ count: count() }).from(wholesaleAccountsTable).where(eq(wholesaleAccountsTable.status, 'pending')),
    db.select({ count: count() }).from(wholesaleAccountsTable).where(eq(wholesaleAccountsTable.isSuspended, true)),
    db.select({ count: count() }).from(usersTable).where(and(
      sql`${usersTable.role} IN ('staff', 'manager', 'director', 'master')`,
      ne(usersTable.status, 'inactive'),
    )),
    db.select({ count: count() }).from(staffProfilesTable).where(and(
      eq(staffProfilesTable.approvedByAdmin, false),
      sql`${staffProfilesTable.userId} IN (SELECT id FROM users WHERE status != 'inactive')`,
    )),
    db.select({ count: count() }).from(usersTable).where(and(
      sql`${usersTable.role} IN ('staff', 'manager')`,
      eq(usersTable.status, 'inactive'),
    )),
  ]);

  return res.json({
    data: {
      customers: { total: customerCount.count },
      wholesale: {
        total: wholesaleTotal.count,
        pending: wholesalePending.count,
        suspended: wholesaleSuspended.count,
      },
      staff: {
        active: staffActive.count,
        pending: staffPending.count,
        terminated: staffTerminated.count,
      },
    },
  });
});

// ── GET /director/people/wholesale ───────────────────────────────────────────
router.get('/people/wholesale', allowedRoles, requireUsers, async (req, res) => {
  const search = String(req.query.search ?? '').trim().toLowerCase();
  const statusFilter = String(req.query.status ?? 'all').trim().toLowerCase();
  const limit = Math.min(Math.max(parseInt(String(req.query.limit ?? '200'), 10) || 200, 1), 500);
  const offset = Math.max(parseInt(String(req.query.offset ?? '0'), 10) || 0, 0);
  const canViewFinancials = isDirectorOrMaster(req.user!.role);

  const [accounts, tiers, orderStats] = await Promise.all([
    db.select().from(wholesaleAccountsTable).orderBy(desc(wholesaleAccountsTable.createdAt)),
    db.select({ id: pricingTiersTable.id, name: pricingTiersTable.name, defaultDiscountPct: pricingTiersTable.defaultDiscountPct })
      .from(pricingTiersTable),
    db.select({
      accountId: wholesaleOrdersTable.accountId,
      orderCount: count(),
      totalValueCents: sql<number>`COALESCE(SUM(CASE WHEN LOWER(${wholesaleOrdersTable.status}) NOT IN ('cancelled','canceled','refunded','void','voided') THEN ${wholesaleOrdersTable.totalCents} ELSE 0 END), 0)`,
      outstandingCents: sql<number>`COALESCE(SUM(CASE WHEN ${wholesaleOrdersTable.isPaid} = false AND LOWER(${wholesaleOrdersTable.status}) NOT IN ('cancelled','canceled','refunded','void','voided') AND LOWER(COALESCE(${wholesaleOrdersTable.invoiceStatus}, '')) NOT IN ('paid','void','voided','cancelled','canceled','draft','failed') AND LOWER(${wholesaleOrdersTable.stripePaymentStatus}) NOT IN ('paid','succeeded') THEN ${wholesaleOrdersTable.totalCents} ELSE 0 END), 0)`,
      lastOrderAt: sql<string>`MAX(${wholesaleOrdersTable.createdAt})::text`,
    })
      .from(wholesaleOrdersTable)
      .groupBy(wholesaleOrdersTable.accountId),
  ]);

  const userIds = accounts.map((a) => a.userId);
  const users = userIds.length > 0
    ? await db.select({
        id: usersTable.id,
        name: usersTable.name,
        email: usersTable.email,
        phone: usersTable.phone,
        role: usersTable.role,
        status: usersTable.status,
        profileImage: usersTable.profileImage,
        createdAt: usersTable.createdAt,
        lastLogin: usersTable.lastLogin,
      }).from(usersTable).where(inArray(usersTable.id, userIds))
    : [];

  const userMap = Object.fromEntries(users.map((u) => [u.id, u]));
  const tierMap = Object.fromEntries(tiers.map((t) => [t.id, t]));
  const statsMap = Object.fromEntries(orderStats.map((s) => [s.accountId, {
    orderCount: Number(s.orderCount ?? 0),
    totalValueCents: Number(s.totalValueCents ?? 0),
    outstandingCents: Number(s.outstandingCents ?? 0),
    lastOrderAt: s.lastOrderAt ?? null,
  }]));

  let result = accounts.map((acc) => {
    const user = userMap[acc.userId] ?? null;
    const stats = statsMap[acc.id] ?? { orderCount: 0, totalValueCents: 0, outstandingCents: 0, lastOrderAt: null };
    const sanitized = sanitizeWholesaleAccountForViewer(acc, req.user!.role)!;
    const tier = canViewFinancials && acc.tierId ? (tierMap[acc.tierId] ?? null) : null;

    return {
      ...sanitized,
      currentBalanceCents: stats.outstandingCents,
      user,
      tier,
      orderStats: stats,
    };
  });

  if (statusFilter === 'approved') {
    result = result.filter((a) => a.status === 'approved' && !a.isSuspended);
  } else if (statusFilter === 'pending') {
    result = result.filter((a) => a.status === 'pending');
  } else if (statusFilter === 'suspended') {
    result = result.filter((a) => a.isSuspended);
  } else if (statusFilter === 'rejected') {
    result = result.filter((a) => a.status === 'rejected');
  }

  if (search) {
    result = result.filter((a) =>
      a.companyName.toLowerCase().includes(search) ||
      (a.contactName && a.contactName.toLowerCase().includes(search)) ||
      (a.email && a.email.toLowerCase().includes(search)) ||
      (a.accountsEmail && a.accountsEmail.toLowerCase().includes(search)) ||
      (a.abn && a.abn.toLowerCase().includes(search)) ||
      (a.user?.name && a.user.name.toLowerCase().includes(search)) ||
      (a.user?.email && a.user.email.toLowerCase().includes(search)),
    );
  }

  const total = result.length;
  const paged = result.slice(offset, offset + limit);

  return res.json({
    data: paged,
    total,
    limit,
    offset,
    hasMore: offset + paged.length < total,
  });
});

// ── GET /director/people/wholesale/:accountId ────────────────────────────────
router.get('/people/wholesale/:accountId', allowedRoles, requireUsers, async (req, res) => {
  const accountId = getRouteParam(req.params.accountId);
  const canViewFinancials = isDirectorOrMaster(req.user!.role);

  const [account] = await db.select().from(wholesaleAccountsTable).where(eq(wholesaleAccountsTable.id, accountId));
  if (!account) return res.status(404).json({ error: 'Wholesale account not found.' });

  const [
    [user],
    orders,
    tierRows,
    customPricingRows,
    cards,
    [custProfile],
    [staffProfile],
  ] = await Promise.all([
    db.select({
      id: usersTable.id,
      name: usersTable.name,
      email: usersTable.email,
      phone: usersTable.phone,
      role: usersTable.role,
      status: usersTable.status,
      profileImage: usersTable.profileImage,
      createdAt: usersTable.createdAt,
      lastLogin: usersTable.lastLogin,
    }).from(usersTable).where(eq(usersTable.id, account.userId)),
    db.select().from(wholesaleOrdersTable)
      .where(eq(wholesaleOrdersTable.accountId, account.id))
      .orderBy(desc(wholesaleOrdersTable.createdAt)),
    account.tierId && canViewFinancials
      ? db.select().from(pricingTiersTable).where(eq(pricingTiersTable.id, account.tierId))
      : Promise.resolve([]),
    canViewFinancials
      ? db.select({
          id: customerPricingTable.id,
          productId: customerPricingTable.productId,
          productName: productsTable.name,
          category: customerPricingTable.category,
          unitPriceCents: customerPricingTable.unitPriceCents,
          discountPct: customerPricingTable.discountPct,
          startsAt: customerPricingTable.startsAt,
          endsAt: customerPricingTable.endsAt,
          isActive: customerPricingTable.isActive,
          notes: customerPricingTable.notes,
        })
          .from(customerPricingTable)
          .leftJoin(productsTable, eq(customerPricingTable.productId, productsTable.id))
          .where(and(
            eq(customerPricingTable.customerId, account.userId),
            eq(customerPricingTable.isActive, true),
          ))
      : Promise.resolve([]),
    canViewFinancials
      ? db.select().from(wholesaleCardsTable).where(eq(wholesaleCardsTable.accountId, account.id))
      : Promise.resolve([]),
    db.select({ userId: customerProfilesTable.userId })
      .from(customerProfilesTable)
      .where(eq(customerProfilesTable.userId, account.userId)),
    db.select({ userId: staffProfilesTable.userId, employeeId: staffProfilesTable.employeeId })
      .from(staffProfilesTable)
      .where(eq(staffProfilesTable.userId, account.userId)),
  ]);

  // Align balances with buildWholesaleAccountStatement for guaranteed parity.
  let statementSummary: {
    outstandingCents: number;
    overdueCents: number;
    currentCents: number;
    undatedCents: number;
    unpaidInvoiceCount: number;
    reconciled: boolean;
    reconcileWarning: string | null;
  };
  try {
    const stmt = buildWholesaleAccountStatement(account, orders);
    statementSummary = {
      outstandingCents: stmt.totals.outstandingCents,
      overdueCents: stmt.totals.overdueCents,
      currentCents: stmt.totals.currentCents,
      undatedCents: stmt.totals.undatedCents,
      unpaidInvoiceCount: stmt.invoices.length,
      reconciled: true,
      reconcileWarning: null,
    };
  } catch (err) {
    const unpaidFallback = orders.filter((o) =>
      !o.isPaid && !['cancelled', 'canceled', 'refunded', 'void', 'voided'].includes(o.status.toLowerCase()),
    );
    statementSummary = {
      outstandingCents: unpaidFallback.reduce((s, o) => s + Math.max(0, o.totalCents - (o.refundedCents ?? 0)), 0),
      overdueCents: 0,
      currentCents: 0,
      undatedCents: 0,
      unpaidInvoiceCount: unpaidFallback.length,
      reconciled: false,
      reconcileWarning: err instanceof Error ? err.message : 'Statement reconciliation warning.',
    };
  }

  const nonCancelledOrders = orders.filter((o) => !['cancelled', 'canceled', 'void', 'voided'].includes(o.status.toLowerCase()));
  const totalOrderedCents = nonCancelledOrders.reduce((s, o) => s + o.totalCents, 0);
  const paidOrders = nonCancelledOrders.filter((o) => o.isPaid || (o.invoiceStatus ?? '').toLowerCase() === 'paid');
  const totalPaidCents = paidOrders.reduce((s, o) => s + Math.max(0, o.totalCents - (o.refundedCents ?? 0)), 0);

  const sanitizedAccount = sanitizeWholesaleAccountForViewer(account, req.user!.role)!;
  const creditLimitCents = canViewFinancials ? (account.creditLimitCents ?? 0) : null;
  const availableCreditCents = canViewFinancials && account.creditEnabled && (account.creditLimitCents ?? 0) > 0
    ? Math.max(0, account.creditLimitCents - statementSummary.outstandingCents)
    : null;

  const invoices = orders.map((o) => ({
    id: o.id,
    orderNumber: o.orderNumber,
    invoiceNumber: formatInvoiceNumber(o),
    status: o.status,
    invoiceStatus: o.invoiceStatus,
    isPaid: o.isPaid,
    paidAt: o.paidAt,
    invoiceDueDate: o.invoiceDueDate,
    totalCents: o.totalCents,
    refundedCents: o.refundedCents,
    paymentMethodType: o.paymentMethodType,
    poReference: o.poReference,
    createdAt: o.createdAt,
  }));

  const payments = paidOrders.map((o) => ({
    id: o.id,
    orderNumber: o.orderNumber,
    invoiceNumber: formatInvoiceNumber(o),
    amountCents: Math.max(0, o.totalCents - (o.refundedCents ?? 0)),
    refundedCents: o.refundedCents,
    paidAt: o.paidAt ?? o.updatedAt ?? o.createdAt,
    paymentMethodType: o.paymentMethodType ?? 'unknown',
    stripePaymentStatus: o.stripePaymentStatus,
  }));

  const contacts = [
    {
      role: 'Primary Contact',
      name: account.contactName || user?.name || '—',
      email: account.email || user?.email || null,
      phone: account.phone || user?.phone || null,
    },
    ...(account.accountsEmail
      ? [{
          role: 'Accounts / Invoicing',
          name: 'Accounts Team',
          email: account.accountsEmail,
          phone: null,
        }]
      : []),
    ...(account.accountManager || account.accountManagerEmail || account.accountManagerPhone
      ? [{
          role: 'Account Manager',
          name: account.accountManager || 'Assigned Manager',
          email: account.accountManagerEmail || null,
          phone: account.accountManagerPhone || null,
        }]
      : []),
  ];

  return res.json({
    data: {
      account: {
        ...sanitizedAccount,
        currentBalanceCents: statementSummary.outstandingCents,
      },
      user: user ?? null,
      contacts,
      financialSummary: {
        outstandingBalanceCents: statementSummary.outstandingCents,
        overdueCents: statementSummary.overdueCents,
        currentCents: statementSummary.currentCents,
        undatedCents: statementSummary.undatedCents,
        unpaidInvoiceCount: statementSummary.unpaidInvoiceCount,
        totalOrderedCents,
        totalPaidCents,
        orderCount: nonCancelledOrders.length,
        creditLimitCents,
        availableCreditCents,
        reconciled: statementSummary.reconciled,
        reconcileWarning: statementSummary.reconcileWarning,
        financialTermsRedacted: !canViewFinancials,
      },
      orders,
      invoices,
      payments,
      savedCards: cards,
      pricing: {
        tier: tierRows[0] ?? null,
        pricingTierLabel: canViewFinancials ? account.pricingTier : null,
        customPricingEnabled: canViewFinancials ? account.customPricingEnabled : false,
        customOverrides: customPricingRows,
        redacted: !canViewFinancials,
      },
      notes: {
        customerNotes: account.notes ?? null,
        internalNotes: canViewFinancials ? (account.internalNotes ?? null) : null,
        creditNotes: canViewFinancials ? (account.creditNotes ?? null) : null,
        redacted: !canViewFinancials,
      },
      linkedAccounts: {
        userId: account.userId,
        role: user?.role ?? 'wholesale',
        hasCustomerProfile: Boolean(custProfile),
        hasWholesaleAccount: true,
        hasStaffProfile: Boolean(staffProfile),
        staffEmployeeId: staffProfile?.employeeId ?? null,
      },
    },
  });
});

// ── GET /director/people/staff ───────────────────────────────────────────────
router.get('/people/staff', allowedRoles, requireUsers, async (req, res) => {
  await ensureWorkforceSchemaReady();
  const search = String(req.query.search ?? '').trim().toLowerCase();
  const statusFilter = String(req.query.status ?? 'active').trim().toLowerCase();
  const roleFilter = String(req.query.role ?? 'all').trim().toLowerCase();
  const limit = Math.min(Math.max(parseInt(String(req.query.limit ?? '200'), 10) || 200, 1), 500);
  const offset = Math.max(parseInt(String(req.query.offset ?? '0'), 10) || 0, 0);

  const staffUsers = await db.select({
    id: usersTable.id,
    name: usersTable.name,
    email: usersTable.email,
    phone: usersTable.phone,
    role: usersTable.role,
    status: usersTable.status,
    profileImage: usersTable.profileImage,
    createdAt: usersTable.createdAt,
    lastLogin: usersTable.lastLogin,
  })
    .from(usersTable)
    .where(sql`${usersTable.role} IN ('staff', 'manager', 'director', 'master')`)
    .orderBy(desc(usersTable.createdAt));

  const userIds = staffUsers.map((u) => u.id);
  if (userIds.length === 0) return res.json({ data: [] });

  const [profiles, managerProfiles, storeAssignments, activeShifts] = await Promise.all([
    db.select().from(staffProfilesTable).where(inArray(staffProfilesTable.userId, userIds)),
    db.select().from(managerProfilesTable).where(inArray(managerProfilesTable.userId, userIds)),
    db.select({
      staffId: staffStoreAssignmentsTable.staffId,
      storeId: staffStoreAssignmentsTable.storeId,
      isPrimary: staffStoreAssignmentsTable.isPrimary,
      storeName: storesTable.name,
    })
      .from(staffStoreAssignmentsTable)
      .leftJoin(storesTable, eq(staffStoreAssignmentsTable.storeId, storesTable.id))
      .where(and(
        inArray(staffStoreAssignmentsTable.staffId, userIds),
        eq(staffStoreAssignmentsTable.isActive, true),
        isNull(storesTable.deletedAt),
      )),
    db.select({ userId: staffShiftsTable.userId, clockIn: staffShiftsTable.clockIn })
      .from(staffShiftsTable)
      .where(and(inArray(staffShiftsTable.userId, userIds), isNull(staffShiftsTable.clockOut))),
  ]);

  const spMap = Object.fromEntries(profiles.map((p) => [p.userId, p]));
  const mpMap = Object.fromEntries(managerProfiles.map((m) => [m.userId, safeParseJsonArray(m.permissions)]));
  const activeShiftMap = Object.fromEntries(activeShifts.map((s) => [s.userId, s.clockIn]));
  const storesMap: Record<string, Array<{ storeId: string; storeName: string | null; isPrimary: boolean }>> = {};
  for (const a of storeAssignments) {
    if (!storesMap[a.staffId]) storesMap[a.staffId] = [];
    storesMap[a.staffId].push({ storeId: a.storeId, storeName: a.storeName, isPrimary: a.isPrimary });
  }

  let result = staffUsers.map((u) => {
    const rawProfile = spMap[u.id] ?? null;
    const isSelf = u.id === req.user!.id;
    const staffProfile = rawProfile
      ? sanitizeStaffProfileForViewer(
          { ...rawProfile, emergencyContact: safeParseEmergencyContact(rawProfile.emergencyContact) },
          req.user!.role,
          { isSelf },
        )
      : null;

    return {
      ...u,
      staffProfile,
      managerPermissions: mpMap[u.id] ?? [],
      stores: storesMap[u.id] ?? [],
      isClockedIn: Boolean(activeShiftMap[u.id]),
      clockedInAt: activeShiftMap[u.id] ?? null,
    };
  });

  if (statusFilter === 'active') {
    result = result.filter((u) => u.status !== 'inactive');
  } else if (statusFilter === 'pending') {
    result = result.filter((u) => u.status !== 'inactive' && u.staffProfile && !u.staffProfile.approvedByAdmin);
  } else if (statusFilter === 'terminated') {
    result = result.filter((u) => (u.role === 'staff' || u.role === 'manager') && u.status === 'inactive');
  }

  if (roleFilter !== 'all') {
    result = result.filter((u) => u.role === roleFilter);
  }

  if (search) {
    result = result.filter((u) =>
      u.name.toLowerCase().includes(search) ||
      u.email.toLowerCase().includes(search) ||
      (u.phone && u.phone.toLowerCase().includes(search)) ||
      (u.staffProfile?.position && u.staffProfile.position.toLowerCase().includes(search)) ||
      (u.staffProfile?.department && u.staffProfile.department.toLowerCase().includes(search)) ||
      (u.staffProfile?.employeeId && u.staffProfile.employeeId.toLowerCase().includes(search)),
    );
  }

  const total = result.length;
  const paged = result.slice(offset, offset + limit);

  return res.json({
    data: paged,
    total,
    limit,
    offset,
    hasMore: offset + paged.length < total,
  });
});

// ── GET /director/people/staff/:userId ───────────────────────────────────────
router.get('/people/staff/:userId', allowedRoles, requireUsers, async (req, res) => {
  await ensureWorkforceSchemaReady();
  const userId = getRouteParam(req.params.userId);
  const isSelf = userId === req.user!.id;
  const canViewSensitive = isDirectorOrMaster(req.user!.role) || isSelf;

  const [user] = await db.select().from(usersTable).where(eq(usersTable.id, userId));
  if (!user) return res.status(404).json({ error: 'Staff member not found.' });

  const [
    [rawProfile],
    [managerProfile],
    storeAssignments,
    shifts,
    rosterShifts,
    leaveRequests,
    [custProfile],
    [waAccount],
  ] = await Promise.all([
    db.select().from(staffProfilesTable).where(eq(staffProfilesTable.userId, userId)),
    db.select().from(managerProfilesTable).where(eq(managerProfilesTable.userId, userId)),
    db.select({
      id: staffStoreAssignmentsTable.id,
      storeId: staffStoreAssignmentsTable.storeId,
      isPrimary: staffStoreAssignmentsTable.isPrimary,
      isActive: staffStoreAssignmentsTable.isActive,
      storeName: storesTable.name,
      suburb: storesTable.suburb,
    })
      .from(staffStoreAssignmentsTable)
      .leftJoin(storesTable, eq(staffStoreAssignmentsTable.storeId, storesTable.id))
      .where(and(
        eq(staffStoreAssignmentsTable.staffId, userId),
        eq(staffStoreAssignmentsTable.isActive, true),
        isNull(storesTable.deletedAt),
      )),
    db.select({
      id: staffShiftsTable.id,
      userId: staffShiftsTable.userId,
      rosterId: staffShiftsTable.rosterId,
      clockIn: staffShiftsTable.clockIn,
      clockOut: staffShiftsTable.clockOut,
      hoursWorked: staffShiftsTable.hoursWorked,
      unpaidBreakMins: staffShiftsTable.unpaidBreakMins,
      approvedAt: staffShiftsTable.approvedAt,
      approvedById: staffShiftsTable.approvedById,
      approvedHourlyRateCents: staffShiftsTable.approvedHourlyRateCents,
      approvedBy: staffShiftsTable.approvedBy,
      storeId: staffShiftsTable.storeId,
      storeName: storesTable.name,
      notes: staffShiftsTable.notes,
      wasOverride: staffShiftsTable.wasOverride,
    })
      .from(staffShiftsTable)
      .leftJoin(storesTable, eq(staffShiftsTable.storeId, storesTable.id))
      .where(eq(staffShiftsTable.userId, userId))
      .orderBy(desc(staffShiftsTable.clockIn))
      .limit(60),
    db.select().from(staffRosterTable)
      .where(eq(staffRosterTable.userId, userId))
      .orderBy(desc(staffRosterTable.date), asc(staffRosterTable.startTime))
      .limit(40),
    db.select().from(staffLeaveRequestsTable)
      .where(eq(staffLeaveRequestsTable.userId, userId))
      .orderBy(desc(staffLeaveRequestsTable.createdAt))
      .limit(20),
    db.select({ userId: customerProfilesTable.userId })
      .from(customerProfilesTable)
      .where(eq(customerProfilesTable.userId, userId)),
    db.select({ id: wholesaleAccountsTable.id, companyName: wholesaleAccountsTable.companyName })
      .from(wholesaleAccountsTable)
      .where(eq(wholesaleAccountsTable.userId, userId)),
  ]);

  const { passwordHash: _pw, ...safeUser } = user;
  const hourlyRateCents = rawProfile?.hourlyRateCents ?? 0;

  const staffProfile = rawProfile
    ? sanitizeStaffProfileForViewer(
        {
          ...rawProfile,
          emergencyContact: safeParseEmergencyContact(rawProfile.emergencyContact),
          permissionsList: safeParseJsonArray(rawProfile.permissions),
          trainingCompletedList: safeParseJsonArray(rawProfile.trainingCompleted),
        },
        req.user!.role,
        { isSelf },
      )
    : null;

  // Look up active payroll run items for this staff member's shifts so historical pay uses snapshotted rates
  const { getActivePayrollItemsByShiftIds } = await import('../lib/workforceReconciliation.js');
  const payrollByShift = await getActivePayrollItemsByShiftIds(shifts.map((s) => s.id));

  // Build weekly payroll history from completed shifts using snapshotted rates where available
  const payrollBuckets = new Map<string, {
    weekStart: string;
    shiftCount: number;
    approvedShiftCount: number;
    totalPaidMins: number;
    approvedPaidMins: number;
    grossPayCents: number;
    approvedPayCents: number;
  }>();

  const timesheets = shifts.map((s) => {
    const startMs = new Date(s.clockIn).getTime();
    const endMs = s.clockOut ? new Date(s.clockOut).getTime() : null;
    const totalMins = endMs !== null ? Math.max(0, Math.floor((endMs - startMs) / 60000)) : null;
    const paidMins = totalMins !== null ? Math.max(0, totalMins - (s.unpaidBreakMins ?? 0)) : null;
    const payrollInfo = payrollByShift.get(s.id);
    const effectiveRateCents = payrollInfo?.hourlyRateCents ?? s.approvedHourlyRateCents ?? hourlyRateCents;
    const shiftPayCents = paidMins !== null
      ? (payrollInfo?.grossPayCents ?? Math.round((paidMins / 60) * effectiveRateCents))
      : null;
    const estimatedPayCents = canViewSensitive ? shiftPayCents : null;

    if (paidMins !== null && shiftPayCents !== null) {
      const weekKey = sydneyWeekStartKey(new Date(s.clockIn));
      const existing = payrollBuckets.get(weekKey) ?? {
        weekStart: weekKey,
        shiftCount: 0,
        approvedShiftCount: 0,
        totalPaidMins: 0,
        approvedPaidMins: 0,
        grossPayCents: 0,
        approvedPayCents: 0,
      };
      existing.shiftCount += 1;
      existing.totalPaidMins += paidMins;
      existing.grossPayCents += shiftPayCents;
      if (s.approvedAt) {
        existing.approvedShiftCount += 1;
        existing.approvedPaidMins += paidMins;
        existing.approvedPayCents += shiftPayCents;
      }
      payrollBuckets.set(weekKey, existing);
    }

    return {
      ...s,
      paidMins,
      estimatedPayCents,
      payrollRunId: payrollInfo?.payrollRunId ?? null,
      payrollRunStatus: payrollInfo?.status ?? null,
    };
  });

  const payrollHistory = Array.from(payrollBuckets.values())
    .sort((a, b) => b.weekStart.localeCompare(a.weekStart))
    .slice(0, 12)
    .map((bucket) => ({
      weekStart: bucket.weekStart,
      shiftCount: bucket.shiftCount,
      approvedShiftCount: bucket.approvedShiftCount,
      totalHours: Number((bucket.totalPaidMins / 60).toFixed(2)),
      approvedHours: Number((bucket.approvedPaidMins / 60).toFixed(2)),
      grossPayCents: canViewSensitive ? bucket.grossPayCents : null,
      approvedPayCents: canViewSensitive ? bucket.approvedPayCents : null,
      payRedacted: !canViewSensitive,
    }));

  const pendingLeaveCount = leaveRequests.filter((l) => l.status === 'pending').length;
  const approvedLeave = leaveRequests.filter((l) => l.status === 'approved');

  return res.json({
    data: {
      ...safeUser,
      staffProfile,
      permissions: {
        role: user.role,
        isManager: rawProfile?.isManager ?? false,
        canViewOrders: rawProfile?.canViewOrders ?? false,
        taskPermissions: safeParseJsonArray(rawProfile?.permissions),
        managerPermissions: safeParseJsonArray(managerProfile?.permissions),
      },
      storeAssignments,
      availability: {
        leaveRequests,
        pendingLeaveCount,
        approvedLeaveCount: approvedLeave.length,
      },
      rosteredShifts: rosterShifts,
      timesheets,
      recentShifts: timesheets.slice(0, 15),
      payrollHistory,
      sensitiveFieldsRedacted: !canViewSensitive,
      linkedAccounts: {
        userId: user.id,
        role: user.role,
        hasCustomerProfile: Boolean(custProfile),
        hasWholesaleAccount: Boolean(waAccount),
        wholesaleAccountId: waAccount?.id ?? null,
        wholesaleCompanyName: waAccount?.companyName ?? null,
        hasStaffProfile: Boolean(rawProfile),
      },
    },
  });
});

export default router;
