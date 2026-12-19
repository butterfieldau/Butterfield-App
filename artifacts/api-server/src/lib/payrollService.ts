import { randomUUID } from 'crypto';
import {
  db,
  payrollRunsTable,
  payrollRunItemsTable,
  staffShiftsTable,
  staffRosterTable,
  staffProfilesTable,
  usersTable,
  storesTable,
  auditLogsTable,
} from '@workspace/db';
import { and, asc, desc, eq, gte, inArray, isNotNull, isNull, lte, ne } from 'drizzle-orm';
import type { AuthUser } from '../middlewares/auth.js';
import { recordAuditLog } from './auditLog.js';
import {
  computeActualMinutes,
  computeScheduledMinutes,
  sydneyDateToUtcBounds,
  toSydneyDateString,
} from './workforceReconciliation.js';

export const TAX_ESTIMATE_RATE = 0.20;
export const SUPER_RATE = 0.11;

export class PayrollServiceError extends Error {
  constructor(readonly status: number, message: string) {
    super(message);
  }
}

export function calculatePayBreakdown(paidMinutes: number, hourlyRateCents: number) {
  const grossPayCents = Math.round((paidMinutes / 60) * hourlyRateCents);
  const taxEstCents = Math.round(grossPayCents * TAX_ESTIMATE_RATE);
  const superCents = Math.round(grossPayCents * SUPER_RATE);
  const netEstCents = grossPayCents - taxEstCents;
  return { grossPayCents, taxEstCents, superCents, netEstCents };
}

async function computePeriodPayrollData(params: {
  periodStart: string;
  periodEnd: string;
  storeId?: string | null;
}) {
  const { startUtc } = sydneyDateToUtcBounds(params.periodStart);
  const { endUtc } = sydneyDateToUtcBounds(params.periodEnd);

  const rosterConditions = [
    gte(staffRosterTable.date, params.periodStart),
    lte(staffRosterTable.date, params.periodEnd),
  ];
  if (params.storeId) rosterConditions.push(eq(staffRosterTable.storeId, params.storeId));

  const shiftConditions = [
    gte(staffShiftsTable.clockIn, startUtc),
    lte(staffShiftsTable.clockIn, endUtc),
  ];
  if (params.storeId) shiftConditions.push(eq(staffShiftsTable.storeId, params.storeId));

  const [rosters, shifts] = await Promise.all([
    db.select().from(staffRosterTable).where(and(...rosterConditions)),
    db.select().from(staffShiftsTable).where(and(...shiftConditions)).orderBy(asc(staffShiftsTable.clockIn)),
  ]);

  const shiftIds = shifts.map((s) => s.id);
  const userIds = Array.from(new Set([
    ...rosters.map((r) => r.userId),
    ...shifts.map((s) => s.userId),
  ]));
  const linkedRosterIds = shifts.map((s) => s.rosterId).filter((x): x is string => Boolean(x));
  const extraRosterIds = linkedRosterIds.filter((id) => !rosters.some((r) => r.id === id));

  const [users, profiles, activeItems, extraRosters] = await Promise.all([
    userIds.length > 0
      ? db.select({ id: usersTable.id, name: usersTable.name }).from(usersTable).where(inArray(usersTable.id, userIds))
      : Promise.resolve([]),
    userIds.length > 0
      ? db.select({
          userId: staffProfilesTable.userId,
          position: staffProfilesTable.position,
          hourlyRateCents: staffProfilesTable.hourlyRateCents,
        }).from(staffProfilesTable).where(inArray(staffProfilesTable.userId, userIds))
      : Promise.resolve([]),
    shiftIds.length > 0
      ? db.select({ shiftId: payrollRunItemsTable.shiftId, payrollRunId: payrollRunItemsTable.payrollRunId })
          .from(payrollRunItemsTable)
          .where(and(inArray(payrollRunItemsTable.shiftId, shiftIds), eq(payrollRunItemsTable.isActive, true)))
      : Promise.resolve([]),
    extraRosterIds.length > 0
      ? db.select().from(staffRosterTable).where(inArray(staffRosterTable.id, extraRosterIds))
      : Promise.resolve([]),
  ]);

  const userMap = new Map(users.map((u) => [u.id, u.name ?? 'Unknown Staff']));
  const profileMap = new Map(profiles.map((p) => [p.userId, p]));
  const rosterById = new Map([...rosters, ...extraRosters].map((r) => [r.id, r]));
  const paidShiftSet = new Set(activeItems.map((i) => i.shiftId));

  // Estimated roster cost across all rostered shifts in the period
  let estimatedRosterMins = 0;
  let estimatedRosterCostCents = 0;
  for (const r of rosters) {
    const mins = computeScheduledMinutes(r.startTime, r.endTime);
    const rate = profileMap.get(r.userId)?.hourlyRateCents ?? 0;
    estimatedRosterMins += mins;
    estimatedRosterCostCents += Math.round((mins / 60) * rate);
  }

  // Actual completed shifts in the period (both approved & unapproved)
  let actualCompletedMins = 0;
  let actualLabourCostCents = 0;
  let openShiftsCount = 0;
  let unapprovedCompletedCount = 0;
  let alreadyInPayrollCount = 0;

  type EligibleLine = {
    shiftId: string;
    rosterId: string | null;
    userId: string;
    staffName: string;
    staffPosition: string;
    storeId: string | null;
    shiftDate: string;
    scheduledMinutes: number;
    workedMinutes: number;
    unpaidBreakMins: number;
    paidMinutes: number;
    hourlyRateCents: number;
    grossPayCents: number;
    taxEstCents: number;
    superCents: number;
    netEstCents: number;
  };

  const eligibleItems: EligibleLine[] = [];

  for (const sh of shifts) {
    if (!sh.clockOut) {
      openShiftsCount++;
      continue;
    }
    const { workedMinutes, paidMinutes } = computeActualMinutes(sh.clockIn, sh.clockOut, sh.unpaidBreakMins);
    const profile = profileMap.get(sh.userId);
    const snapshottedRate = sh.approvedHourlyRateCents ?? profile?.hourlyRateCents ?? 0;
    const pay = calculatePayBreakdown(paidMinutes, snapshottedRate);

    actualCompletedMins += paidMinutes;
    actualLabourCostCents += pay.grossPayCents;

    if (paidShiftSet.has(sh.id)) {
      alreadyInPayrollCount++;
      continue;
    }
    if (!sh.approvedAt) {
      unapprovedCompletedCount++;
      continue;
    }

    const linkedRoster = sh.rosterId ? rosterById.get(sh.rosterId) : null;
    const scheduledMinutes = linkedRoster
      ? computeScheduledMinutes(linkedRoster.startTime, linkedRoster.endTime)
      : 0;

    eligibleItems.push({
      shiftId: sh.id,
      rosterId: sh.rosterId ?? null,
      userId: sh.userId,
      staffName: userMap.get(sh.userId) ?? 'Unknown Staff',
      staffPosition: profile?.position ?? 'crew',
      storeId: sh.storeId ?? linkedRoster?.storeId ?? null,
      shiftDate: toSydneyDateString(sh.clockIn),
      scheduledMinutes,
      workedMinutes,
      unpaidBreakMins: sh.unpaidBreakMins,
      paidMinutes,
      hourlyRateCents: snapshottedRate,
      ...pay,
    });
  }

  const totalGrossCents = eligibleItems.reduce((a, i) => a + i.grossPayCents, 0);
  const totalTaxEstCents = eligibleItems.reduce((a, i) => a + i.taxEstCents, 0);
  const totalSuperCents = eligibleItems.reduce((a, i) => a + i.superCents, 0);
  const totalNetEstCents = eligibleItems.reduce((a, i) => a + i.netEstCents, 0);
  const eligibleStaffCount = new Set(eligibleItems.map((i) => i.userId)).size;

  return {
    estimatedRosterHours: Number((estimatedRosterMins / 60).toFixed(2)),
    estimatedRosterCostCents,
    actualHours: Number((actualCompletedMins / 60).toFixed(2)),
    actualLabourCostCents,
    totalGrossCents,
    totalTaxEstCents,
    totalSuperCents,
    totalNetEstCents,
    staffCount: eligibleStaffCount,
    shiftCount: eligibleItems.length,
    openShiftsCount,
    unapprovedCompletedCount,
    alreadyInPayrollCount,
    eligibleItems,
  };
}

export async function previewPayrollRun(params: {
  periodStart: string;
  periodEnd: string;
  storeId?: string | null;
}) {
  const data = await computePeriodPayrollData(params);

  // Check if an active run already exists for this period/store
  const existingRunConditions = [
    eq(payrollRunsTable.periodStart, params.periodStart),
    eq(payrollRunsTable.periodEnd, params.periodEnd),
    ne(payrollRunsTable.status, 'voided'),
  ];
  if (params.storeId) {
    existingRunConditions.push(eq(payrollRunsTable.storeId, params.storeId));
  } else {
    existingRunConditions.push(isNull(payrollRunsTable.storeId));
  }
  const [existingRun] = await db
    .select({ id: payrollRunsTable.id, status: payrollRunsTable.status })
    .from(payrollRunsTable)
    .where(and(...existingRunConditions))
    .limit(1);

  return {
    ...data,
    existingRun: existingRun ?? null,
    staffBreakdown: groupItemsByStaff(data.eligibleItems),
  };
}

export function groupItemsByStaff<
  T extends {
    userId: string;
    staffName: string;
    staffPosition: string;
    hourlyRateCents: number;
    scheduledMinutes: number;
    paidMinutes: number;
    grossPayCents: number;
    taxEstCents: number;
    superCents: number;
    netEstCents: number;
  },
>(items: T[]) {
  const map = new Map<string, {
    userId: string;
    staffName: string;
    staffPosition: string;
    hourlyRateCents: number;
    shiftCount: number;
    scheduledMinutes: number;
    paidMinutes: number;
    grossPayCents: number;
    taxEstCents: number;
    superCents: number;
    netEstCents: number;
  }>();

  for (const item of items) {
    const existing = map.get(item.userId);
    if (!existing) {
      map.set(item.userId, {
        userId: item.userId,
        staffName: item.staffName,
        staffPosition: item.staffPosition,
        hourlyRateCents: item.hourlyRateCents,
        shiftCount: 1,
        scheduledMinutes: item.scheduledMinutes,
        paidMinutes: item.paidMinutes,
        grossPayCents: item.grossPayCents,
        taxEstCents: item.taxEstCents,
        superCents: item.superCents,
        netEstCents: item.netEstCents,
      });
    } else {
      existing.shiftCount += 1;
      existing.scheduledMinutes += item.scheduledMinutes;
      existing.paidMinutes += item.paidMinutes;
      existing.grossPayCents += item.grossPayCents;
      existing.taxEstCents += item.taxEstCents;
      existing.superCents += item.superCents;
      existing.netEstCents += item.netEstCents;
    }
  }

  return Array.from(map.values()).sort((a, b) => a.staffName.localeCompare(b.staffName));
}

export async function createPayrollRun(params: {
  periodStart: string;
  periodEnd: string;
  storeId?: string | null;
  notes?: string | null;
  actor: AuthUser;
}) {
  const computed = await computePeriodPayrollData(params);
  if (computed.eligibleItems.length === 0) {
    throw new PayrollServiceError(
      400,
      computed.unapprovedCompletedCount > 0
        ? `No approved shifts available for payroll (${computed.unapprovedCompletedCount} completed shift(s) still require approval).`
        : computed.alreadyInPayrollCount > 0
          ? 'All approved shifts in this period are already included in an active payroll run.'
          : 'No approved, completed shifts found in this period.',
    );
  }

  const runId = randomUUID();
  const now = new Date();

  try {
    const created = await db.transaction(async (tx) => {
      // Guard duplicate active run for period + store
      const dupConditions = [
        eq(payrollRunsTable.periodStart, params.periodStart),
        eq(payrollRunsTable.periodEnd, params.periodEnd),
        ne(payrollRunsTable.status, 'voided'),
      ];
      if (params.storeId) {
        dupConditions.push(eq(payrollRunsTable.storeId, params.storeId));
      } else {
        dupConditions.push(isNull(payrollRunsTable.storeId));
      }
      const [existingRun] = await tx
        .select({ id: payrollRunsTable.id, status: payrollRunsTable.status })
        .from(payrollRunsTable)
        .where(and(...dupConditions))
        .limit(1);

      if (existingRun) {
        throw new PayrollServiceError(
          409,
          `An active payroll run (${existingRun.status}) already exists for ${params.periodStart} to ${params.periodEnd}.`,
        );
      }

      // Lock the eligible shifts in stable order to prevent concurrent duplicate payroll runs
      const shiftIds = computed.eligibleItems.map((i) => i.shiftId).sort();
      const lockedShifts = await tx
        .select({
          id: staffShiftsTable.id,
          approvedAt: staffShiftsTable.approvedAt,
          clockOut: staffShiftsTable.clockOut,
        })
        .from(staffShiftsTable)
        .where(inArray(staffShiftsTable.id, shiftIds))
        .orderBy(asc(staffShiftsTable.id))
        .for('update');

      if (lockedShifts.length !== shiftIds.length || lockedShifts.some((s) => !s.approvedAt || !s.clockOut)) {
        throw new PayrollServiceError(409, 'Some shifts changed approval status while generating payroll. Refresh and try again.');
      }

      // Double-check no shift is already in an active payroll_run_items row
      const existingItems = await tx
        .select({ shiftId: payrollRunItemsTable.shiftId })
        .from(payrollRunItemsTable)
        .where(and(inArray(payrollRunItemsTable.shiftId, shiftIds), eq(payrollRunItemsTable.isActive, true)));

      if (existingItems.length > 0) {
        throw new PayrollServiceError(409, 'One or more shifts are already included in an active payroll run.');
      }

      const [run] = await tx
        .insert(payrollRunsTable)
        .values({
          id: runId,
          periodStart: params.periodStart,
          periodEnd: params.periodEnd,
          storeId: params.storeId ?? null,
          status: 'draft',
          estimatedRosterHours: computed.estimatedRosterHours,
          estimatedRosterCostCents: computed.estimatedRosterCostCents,
          actualHours: computed.actualHours,
          actualLabourCostCents: computed.actualLabourCostCents,
          totalGrossCents: computed.totalGrossCents,
          totalTaxEstCents: computed.totalTaxEstCents,
          totalSuperCents: computed.totalSuperCents,
          totalNetEstCents: computed.totalNetEstCents,
          staffCount: computed.staffCount,
          shiftCount: computed.shiftCount,
          notes: params.notes ?? null,
          createdById: params.actor.id,
          createdAt: now,
          updatedAt: now,
        })
        .returning();

      const itemRows = computed.eligibleItems.map((item) => ({
        id: randomUUID(),
        payrollRunId: runId,
        shiftId: item.shiftId,
        rosterId: item.rosterId,
        userId: item.userId,
        staffName: item.staffName,
        staffPosition: item.staffPosition,
        storeId: item.storeId,
        shiftDate: item.shiftDate,
        scheduledMinutes: item.scheduledMinutes,
        workedMinutes: item.workedMinutes,
        unpaidBreakMins: item.unpaidBreakMins,
        paidMinutes: item.paidMinutes,
        hourlyRateCents: item.hourlyRateCents,
        grossPayCents: item.grossPayCents,
        taxEstCents: item.taxEstCents,
        superCents: item.superCents,
        netEstCents: item.netEstCents,
        isActive: true,
        createdAt: now,
      }));

      const insertedItems = await tx.insert(payrollRunItemsTable).values(itemRows).returning();

      return { run: run!, items: insertedItems };
    });

    await recordAuditLog({
      actor: params.actor,
      entityType: 'payroll_run',
      entityId: created.run.id,
      action: 'payroll_run_created',
      reason: params.notes ?? null,
      after: {
        periodStart: created.run.periodStart,
        periodEnd: created.run.periodEnd,
        storeId: created.run.storeId,
        status: created.run.status,
        shiftCount: created.run.shiftCount,
        staffCount: created.run.staffCount,
        totalGrossCents: created.run.totalGrossCents,
      },
    });

    return {
      ...created,
      staffBreakdown: groupItemsByStaff(created.items),
    };
  } catch (err: any) {
    if (err instanceof PayrollServiceError) throw err;
    if (err?.code === '23505') {
      throw new PayrollServiceError(409, 'Duplicate payroll run or shift entry prevented by database constraint.');
    }
    throw err;
  }
}

export async function reviewPayrollRun(params: {
  runId: string;
  reviewNote?: string | null;
  actor: AuthUser;
}) {
  const [existing] = await db.select().from(payrollRunsTable).where(eq(payrollRunsTable.id, params.runId));
  if (!existing) throw new PayrollServiceError(404, 'Payroll run not found.');
  if (existing.status === 'finalised') {
    throw new PayrollServiceError(409, 'This payroll run is already finalised and locked.');
  }
  if (existing.status === 'voided') {
    throw new PayrollServiceError(409, 'Cannot review a voided payroll run.');
  }

  const now = new Date();
  const [updated] = await db
    .update(payrollRunsTable)
    .set({
      status: 'reviewed',
      reviewedById: params.actor.id,
      reviewedAt: now,
      reviewNote: params.reviewNote ?? existing.reviewNote ?? null,
      updatedAt: now,
    })
    .where(and(
      eq(payrollRunsTable.id, params.runId),
      inArray(payrollRunsTable.status, ['draft', 'reviewed']),
    ))
    .returning();

  if (!updated) {
    throw new PayrollServiceError(409, 'Payroll run status changed concurrently. Refresh and try again.');
  }

  await recordAuditLog({
    actor: params.actor,
    entityType: 'payroll_run',
    entityId: existing.id,
    action: 'payroll_run_reviewed',
    reason: params.reviewNote ?? null,
    before: { status: existing.status, reviewedById: existing.reviewedById, reviewedAt: existing.reviewedAt },
    after: { status: updated.status, reviewedById: updated.reviewedById, reviewedAt: updated.reviewedAt },
  });

  return updated;
}

export async function finalisePayrollRun(params: {
  runId: string;
  actor: AuthUser;
}) {
  const [existing] = await db.select().from(payrollRunsTable).where(eq(payrollRunsTable.id, params.runId));
  if (!existing) throw new PayrollServiceError(404, 'Payroll run not found.');
  if (existing.status === 'finalised') {
    throw new PayrollServiceError(409, 'This payroll run is already finalised.');
  }
  if (existing.status === 'voided') {
    throw new PayrollServiceError(409, 'Cannot finalise a voided payroll run.');
  }
  if (existing.status !== 'reviewed') {
    throw new PayrollServiceError(
      400,
      'Payroll run must be explicitly reviewed before finalisation.',
    );
  }

  const now = new Date();
  const [updated] = await db
    .update(payrollRunsTable)
    .set({
      status: 'finalised',
      finalisedById: params.actor.id,
      finalisedAt: now,
      updatedAt: now,
    })
    .where(and(
      eq(payrollRunsTable.id, params.runId),
      eq(payrollRunsTable.status, 'reviewed'),
    ))
    .returning();

  if (!updated) {
    throw new PayrollServiceError(409, 'Payroll run status changed concurrently before finalisation. Refresh and try again.');
  }

  await recordAuditLog({
    actor: params.actor,
    entityType: 'payroll_run',
    entityId: existing.id,
    action: 'payroll_run_finalised',
    before: { status: existing.status },
    after: {
      status: updated.status,
      finalisedById: updated.finalisedById,
      finalisedAt: updated.finalisedAt,
      totalGrossCents: updated.totalGrossCents,
      shiftCount: updated.shiftCount,
    },
  });

  return updated;
}

export async function voidPayrollRun(params: {
  runId: string;
  reason: string;
  actor: AuthUser;
}) {
  const [existing] = await db.select().from(payrollRunsTable).where(eq(payrollRunsTable.id, params.runId));
  if (!existing) throw new PayrollServiceError(404, 'Payroll run not found.');
  if (existing.status === 'finalised') {
    throw new PayrollServiceError(409, 'Finalised payroll runs are immutable and cannot be voided.');
  }
  if (existing.status === 'voided') {
    throw new PayrollServiceError(409, 'Payroll run is already voided.');
  }

  const now = new Date();
  const updated = await db.transaction(async (tx) => {
    const [run] = await tx
      .update(payrollRunsTable)
      .set({
        status: 'voided',
        voidedById: params.actor.id,
        voidedAt: now,
        voidReason: params.reason,
        updatedAt: now,
      })
      .where(and(
        eq(payrollRunsTable.id, params.runId),
        inArray(payrollRunsTable.status, ['draft', 'reviewed']),
      ))
      .returning();

    if (!run) {
      throw new PayrollServiceError(409, 'Payroll run status changed concurrently and can no longer be voided.');
    }

    await tx
      .update(payrollRunItemsTable)
      .set({ isActive: false })
      .where(eq(payrollRunItemsTable.payrollRunId, params.runId));

    return run;
  });

  await recordAuditLog({
    actor: params.actor,
    entityType: 'payroll_run',
    entityId: existing.id,
    action: 'payroll_run_voided',
    reason: params.reason,
    before: { status: existing.status },
    after: { status: updated.status, voidReason: params.reason },
  });

  return updated;
}

export async function listPayrollRuns(limit = 30) {
  const runs = await db
    .select()
    .from(payrollRunsTable)
    .orderBy(desc(payrollRunsTable.periodStart), desc(payrollRunsTable.createdAt))
    .limit(limit);

  const actorIds = Array.from(new Set(
    runs.flatMap((r) => [r.createdById, r.reviewedById, r.finalisedById, r.voidedById]).filter((x): x is string => Boolean(x)),
  ));
  const storeIds = Array.from(new Set(runs.map((r) => r.storeId).filter((x): x is string => Boolean(x))));

  const [actors, stores] = await Promise.all([
    actorIds.length > 0
      ? db.select({ id: usersTable.id, name: usersTable.name }).from(usersTable).where(inArray(usersTable.id, actorIds))
      : Promise.resolve([]),
    storeIds.length > 0
      ? db.select({ id: storesTable.id, name: storesTable.name }).from(storesTable).where(inArray(storesTable.id, storeIds))
      : Promise.resolve([]),
  ]);

  const actorMap = new Map(actors.map((a) => [a.id, a.name ?? 'Director']));
  const storeMap = new Map(stores.map((s) => [s.id, s.name]));

  return runs.map((r) => ({
    ...r,
    storeName: r.storeId ? (storeMap.get(r.storeId) ?? null) : null,
    createdByName: actorMap.get(r.createdById) ?? null,
    reviewedByName: r.reviewedById ? (actorMap.get(r.reviewedById) ?? null) : null,
    finalisedByName: r.finalisedById ? (actorMap.get(r.finalisedById) ?? null) : null,
    voidedByName: r.voidedById ? (actorMap.get(r.voidedById) ?? null) : null,
  }));
}

export async function getPayrollRunDetail(runId: string) {
  const [run] = await db.select().from(payrollRunsTable).where(eq(payrollRunsTable.id, runId));
  if (!run) throw new PayrollServiceError(404, 'Payroll run not found.');

  const [items, auditRows] = await Promise.all([
    db.select().from(payrollRunItemsTable)
      .where(eq(payrollRunItemsTable.payrollRunId, runId))
      .orderBy(asc(payrollRunItemsTable.staffName), asc(payrollRunItemsTable.shiftDate)),
    db.select().from(auditLogsTable)
      .where(and(eq(auditLogsTable.entityType, 'payroll_run'), eq(auditLogsTable.entityId, runId)))
      .orderBy(desc(auditLogsTable.createdAt))
      .limit(20),
  ]);

  const actorIds = Array.from(new Set(
    [run.createdById, run.reviewedById, run.finalisedById, run.voidedById].filter((x): x is string => Boolean(x)),
  ));
  const actors = actorIds.length > 0
    ? await db.select({ id: usersTable.id, name: usersTable.name }).from(usersTable).where(inArray(usersTable.id, actorIds))
    : [];
  const actorMap = new Map(actors.map((a) => [a.id, a.name ?? 'Director']));

  return {
    run: {
      ...run,
      createdByName: actorMap.get(run.createdById) ?? null,
      reviewedByName: run.reviewedById ? (actorMap.get(run.reviewedById) ?? null) : null,
      finalisedByName: run.finalisedById ? (actorMap.get(run.finalisedById) ?? null) : null,
      voidedByName: run.voidedById ? (actorMap.get(run.voidedById) ?? null) : null,
    },
    items,
    staffBreakdown: groupItemsByStaff(items),
    auditLogs: auditRows,
  };
}

export function buildPayrollRunCsv(
  run: { periodStart: string; periodEnd: string; status: string },
  items: Array<{
    staffName: string;
    staffPosition: string;
    shiftDate: string;
    scheduledMinutes: number;
    paidMinutes: number;
    unpaidBreakMins: number;
    hourlyRateCents: number;
    grossPayCents: number;
    taxEstCents: number;
    superCents: number;
    netEstCents: number;
  }>,
): string {
  const esc = (v: string | number) => `"${String(v).replace(/"/g, '""')}"`;
  const headers = [
    'Period Start', 'Period End', 'Run Status', 'Staff Name', 'Position', 'Shift Date',
    'Scheduled Hours', 'Paid Hours', 'Unpaid Break (m)', 'Snapshotted Rate ($/hr)',
    'Gross Pay ($)', 'Tax Est ($)', 'Super 11% ($)', 'Net Pay Est ($)',
  ];
  const rows = items.map((i) => [
    run.periodStart,
    run.periodEnd,
    run.status,
    i.staffName,
    i.staffPosition,
    i.shiftDate,
    (i.scheduledMinutes / 60).toFixed(2),
    (i.paidMinutes / 60).toFixed(2),
    i.unpaidBreakMins,
    (i.hourlyRateCents / 100).toFixed(2),
    (i.grossPayCents / 100).toFixed(2),
    (i.taxEstCents / 100).toFixed(2),
    (i.superCents / 100).toFixed(2),
    (i.netEstCents / 100).toFixed(2),
  ].map(esc).join(','));

  return [headers.map(esc).join(','), ...rows].join('\n');
}
