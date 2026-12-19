import {
  db,
  staffRosterTable,
  staffShiftsTable,
  staffProfilesTable,
  usersTable,
  storesTable,
  payrollRunItemsTable,
  payrollRunsTable,
  staffStoreAssignmentsTable,
} from '@workspace/db';
import { and, asc, desc, eq, gte, inArray, isNotNull, isNull, lte, ne, or } from 'drizzle-orm';
import { sydneyDateParts } from './sydneyTime.js';

export type DiscrepancyFlag =
  | 'late_arrival'
  | 'early_departure'
  | 'missed_clock_out'
  | 'unscheduled_shift'
  | 'no_show'
  | 'hours_variance'
  | 'override_applied';

export type DiscrepancySeverity = 'none' | 'warning' | 'error';

export const LATE_ARRIVAL_THRESHOLD_MINS = 10;
export const EARLY_DEPARTURE_THRESHOLD_MINS = 15;
export const HOURS_VARIANCE_THRESHOLD_MINS = 15;
export const MISSED_CLOCK_OUT_GRACE_MINS = 60;
export const UNSCHEDULED_MISSED_CLOCK_OUT_MINS = 12 * 60;
export const NO_SHOW_GRACE_MINS = 15;

/** Format a UTC Date as YYYY-MM-DD in Australia/Sydney timezone. */
export function toSydneyDateString(ref: Date = new Date()): string {
  const p = sydneyDateParts(ref);
  return `${p.year}-${String(p.monthNum).padStart(2, '0')}-${String(p.day).padStart(2, '0')}`;
}

/** Add N calendar days to a YYYY-MM-DD string using pure UTC calendar math. */
export function addCalendarDays(ymd: string, days: number): string {
  const [y, m, d] = ymd.split('-').map(Number);
  const dt = new Date(Date.UTC(y!, m! - 1, d! + days));
  return `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, '0')}-${String(dt.getUTCDate()).padStart(2, '0')}`;
}

/**
 * Convert a Sydney calendar date + HH:MM wall-clock time to an exact UTC Date,
 * accurately handling AEST (UTC+10) and AEDT (UTC+11) without locale-string parsing.
 */
export function sydneyDateTimeToUtc(ymd: string, hhmm: string): Date {
  const [y, m, d] = ymd.split('-').map(Number);
  const [h, min] = hhmm.split(':').map(Number);
  // First guess assuming UTC+10, then refine using Intl parts for exact DST offset
  const targetAsUtcMs = Date.UTC(y!, m! - 1, d!, h!, min!, 0, 0);
  let guess = new Date(targetAsUtcMs - 10 * 3600_000);
  for (let i = 0; i < 2; i++) {
    const p = sydneyDateParts(guess);
    const actualAsUtcMs = Date.UTC(p.year, p.month, p.day, p.hour, p.minute, 0, 0);
    const diffMs = targetAsUtcMs - actualAsUtcMs;
    if (diffMs === 0) break;
    guess = new Date(guess.getTime() + diffMs);
  }
  return guess;
}

/** Inclusive UTC start/end bounds for a Sydney YYYY-MM-DD date. */
export function sydneyDateToUtcBounds(ymd: string): { startUtc: Date; endUtc: Date } {
  const startUtc = sydneyDateTimeToUtc(ymd, '00:00');
  const nextDayStart = sydneyDateTimeToUtc(addCalendarDays(ymd, 1), '00:00');
  const endUtc = new Date(nextDayStart.getTime() - 1);
  return { startUtc, endUtc };
}

/** Compute scheduled shift duration in minutes (handles overnight if endTime <= startTime). */
export function computeScheduledMinutes(startTime: string, endTime: string): number {
  const [sh, sm] = startTime.split(':').map(Number);
  const [eh, em] = endTime.split(':').map(Number);
  const startTotal = (sh ?? 0) * 60 + (sm ?? 0);
  let endTotal = (eh ?? 0) * 60 + (em ?? 0);
  if (endTotal <= startTotal) endTotal += 24 * 60;
  return Math.max(0, endTotal - startTotal);
}

/** Compute scheduled start & end UTC timestamps for a roster entry. */
export function getRosterUtcWindow(date: string, startTime: string, endTime: string): {
  scheduledStartUtc: Date;
  scheduledEndUtc: Date;
  scheduledMinutes: number;
} {
  const scheduledStartUtc = sydneyDateTimeToUtc(date, startTime);
  const endDate = endTime <= startTime ? addCalendarDays(date, 1) : date;
  const scheduledEndUtc = sydneyDateTimeToUtc(endDate, endTime);
  const scheduledMinutes = Math.max(0, Math.round((scheduledEndUtc.getTime() - scheduledStartUtc.getTime()) / 60_000));
  return { scheduledStartUtc, scheduledEndUtc, scheduledMinutes };
}

/** Compute worked & paid minutes for a clock-in/out shift. */
export function computeActualMinutes(
  clockIn: Date,
  clockOut: Date | null,
  unpaidBreakMins: number,
): { workedMinutes: number; paidMinutes: number } {
  if (!clockOut) return { workedMinutes: 0, paidMinutes: 0 };
  const totalMins = Math.max(0, Math.floor((clockOut.getTime() - clockIn.getTime()) / 60_000));
  const paidMinutes = Math.max(0, totalMins - Math.max(0, unpaidBreakMins || 0));
  return { workedMinutes: totalMins, paidMinutes };
}

export function evaluateShiftDiscrepancies(params: {
  roster: {
    date: string;
    startTime: string;
    endTime: string;
  } | null;
  shift: {
    clockIn: Date;
    clockOut: Date | null;
    unpaidBreakMins: number;
    wasOverride: boolean;
  } | null;
  now?: Date;
}): {
  scheduledMinutes: number;
  workedMinutes: number;
  paidMinutes: number;
  varianceMinutes: number | null;
  arrivalDeltaMinutes: number | null;
  departureDeltaMinutes: number | null;
  flags: DiscrepancyFlag[];
  severity: DiscrepancySeverity;
} {
  const now = params.now ?? new Date();
  const flags: DiscrepancyFlag[] = [];

  const rosterWin = params.roster
    ? getRosterUtcWindow(params.roster.date, params.roster.startTime, params.roster.endTime)
    : null;
  const scheduledMinutes = rosterWin?.scheduledMinutes ?? 0;

  if (!params.shift) {
    // Roster-only slot: NEVER treated as worked hours
    if (rosterWin && now.getTime() > rosterWin.scheduledEndUtc.getTime() + NO_SHOW_GRACE_MINS * 60_000) {
      flags.push('no_show');
    }
    return {
      scheduledMinutes,
      workedMinutes: 0,
      paidMinutes: 0,
      varianceMinutes: flags.includes('no_show') ? -scheduledMinutes : null,
      arrivalDeltaMinutes: null,
      departureDeltaMinutes: null,
      flags,
      severity: flags.includes('no_show') ? 'error' : 'none',
    };
  }

  const { workedMinutes, paidMinutes } = computeActualMinutes(
    params.shift.clockIn,
    params.shift.clockOut,
    params.shift.unpaidBreakMins,
  );

  let arrivalDeltaMinutes: number | null = null;
  let departureDeltaMinutes: number | null = null;
  let varianceMinutes: number | null = null;

  if (!rosterWin) {
    flags.push('unscheduled_shift');
  } else {
    arrivalDeltaMinutes = Math.round((params.shift.clockIn.getTime() - rosterWin.scheduledStartUtc.getTime()) / 60_000);
    if (arrivalDeltaMinutes > LATE_ARRIVAL_THRESHOLD_MINS) {
      flags.push('late_arrival');
    }
    if (params.shift.clockOut) {
      departureDeltaMinutes = Math.round((params.shift.clockOut.getTime() - rosterWin.scheduledEndUtc.getTime()) / 60_000);
      if (departureDeltaMinutes < -EARLY_DEPARTURE_THRESHOLD_MINS) {
        flags.push('early_departure');
      }
      varianceMinutes = paidMinutes - scheduledMinutes;
      if (Math.abs(varianceMinutes) > HOURS_VARIANCE_THRESHOLD_MINS) {
        flags.push('hours_variance');
      }
    }
  }

  if (!params.shift.clockOut) {
    const openMins = Math.floor((now.getTime() - params.shift.clockIn.getTime()) / 60_000);
    const shiftDay = toSydneyDateString(params.shift.clockIn);
    const today = toSydneyDateString(now);
    const pastScheduledGrace = rosterWin
      ? now.getTime() > rosterWin.scheduledEndUtc.getTime() + MISSED_CLOCK_OUT_GRACE_MINS * 60_000
      : false;

    if (pastScheduledGrace || openMins > UNSCHEDULED_MISSED_CLOCK_OUT_MINS || shiftDay < today) {
      flags.push('missed_clock_out');
    }
  }

  if (params.shift.wasOverride) {
    flags.push('override_applied');
  }

  const severity: DiscrepancySeverity =
    flags.includes('missed_clock_out') || flags.includes('no_show')
      ? 'error'
      : flags.length > 0
        ? 'warning'
        : 'none';

  return {
    scheduledMinutes,
    workedMinutes,
    paidMinutes,
    varianceMinutes,
    arrivalDeltaMinutes,
    departureDeltaMinutes,
    flags,
    severity,
  };
}

/**
 * Find the best unlinked staff_roster row matching a staff member's clock-in time.
 * Looks on the same Sydney date (and previous day for late-night/overnight shifts),
 * excludes roster rows already linked to another staff_shifts record,
 * and matches if clockIn falls within [scheduledStart - 3h, scheduledEnd + 30m].
 */
export async function findMatchingRosterForClockIn(
  userId: string,
  clockIn: Date,
  storeId?: string | null,
): Promise<{ id: string; storeId: string | null } | null> {
  const sydneyDay = toSydneyDateString(clockIn);
  const prevDay = addCalendarDays(sydneyDay, -1);

  const candidates = await db
    .select({
      id: staffRosterTable.id,
      date: staffRosterTable.date,
      startTime: staffRosterTable.startTime,
      endTime: staffRosterTable.endTime,
      storeId: staffRosterTable.storeId,
    })
    .from(staffRosterTable)
    .where(and(
      eq(staffRosterTable.userId, userId),
      inArray(staffRosterTable.date, [prevDay, sydneyDay]),
    ));

  if (candidates.length === 0) return null;

  const candidateIds = candidates.map((c) => c.id);
  const alreadyLinked = await db
    .select({ rosterId: staffShiftsTable.rosterId })
    .from(staffShiftsTable)
    .where(inArray(staffShiftsTable.rosterId, candidateIds));
  const takenSet = new Set(alreadyLinked.map((r) => r.rosterId).filter(Boolean));

  const clockInMs = clockIn.getTime();
  const EARLY_WINDOW_MS = 3 * 60 * 60 * 1000; // 3 hours before start
  const LATE_WINDOW_MS = 30 * 60 * 1000;      // 30 mins after scheduled end

  const scored = candidates
    .filter((c) => !takenSet.has(c.id))
    .map((c) => {
      const win = getRosterUtcWindow(c.date, c.startTime, c.endTime);
      const inWindow =
        clockInMs >= win.scheduledStartUtc.getTime() - EARLY_WINDOW_MS &&
        clockInMs <= win.scheduledEndUtc.getTime() + LATE_WINDOW_MS;
      if (!inWindow) return null;
      const storePenalty = storeId && c.storeId && c.storeId !== storeId ? 10_000_000 : 0;
      const startDiff = Math.abs(clockInMs - win.scheduledStartUtc.getTime());
      return { id: c.id, storeId: c.storeId, score: storePenalty + startDiff };
    })
    .filter((x): x is { id: string; storeId: string | null; score: number } => x !== null)
    .sort((a, b) => a.score - b.score);

  return scored[0] ? { id: scored[0].id, storeId: scored[0].storeId } : null;
}

/** Resolve a staff member's primary active store assignment (used when rostering without explicit storeId). */
export async function getPrimaryStoreIdForStaff(userId: string): Promise<string | null> {
  const rows = await db
    .select({
      storeId: staffStoreAssignmentsTable.storeId,
      isPrimary: staffStoreAssignmentsTable.isPrimary,
    })
    .from(staffStoreAssignmentsTable)
    .where(and(
      eq(staffStoreAssignmentsTable.staffId, userId),
      eq(staffStoreAssignmentsTable.isActive, true),
    ))
    .orderBy(desc(staffStoreAssignmentsTable.isPrimary), asc(staffStoreAssignmentsTable.createdAt))
    .limit(1);
  return rows[0]?.storeId ?? null;
}

/** Check if a user already has an overlapping shift in staff_shifts (prevents duplicate timesheets). */
export async function hasOverlappingShift(params: {
  userId: string;
  clockIn: Date;
  clockOut: Date | null;
  excludeShiftId?: string;
}): Promise<boolean> {
  const effectiveEnd = params.clockOut ?? new Date(params.clockIn.getTime() + 12 * 3600_000);
  const windowStart = new Date(params.clockIn.getTime() - 24 * 3600_000);
  const windowEnd = new Date(effectiveEnd.getTime() + 24 * 3600_000);

  const conditions = [
    eq(staffShiftsTable.userId, params.userId),
    gte(staffShiftsTable.clockIn, windowStart),
    lte(staffShiftsTable.clockIn, windowEnd),
  ];
  if (params.excludeShiftId) {
    conditions.push(ne(staffShiftsTable.id, params.excludeShiftId));
  }

  const nearby = await db
    .select({
      id: staffShiftsTable.id,
      clockIn: staffShiftsTable.clockIn,
      clockOut: staffShiftsTable.clockOut,
    })
    .from(staffShiftsTable)
    .where(and(...conditions));

  for (const s of nearby) {
    const sStart = s.clockIn.getTime();
    const sEnd = s.clockOut ? s.clockOut.getTime() : sStart + 12 * 3600_000;
    const pStart = params.clockIn.getTime();
    const pEnd = effectiveEnd.getTime();
    // Overlap if intervals intersect (strictly)
    if (pStart < sEnd && sStart < pEnd) {
      return true;
    }
  }
  return false;
}

/** Look up active (non-voided) payroll run membership for a list of shift IDs. */
export async function getActivePayrollItemsByShiftIds(shiftIds: string[]) {
  if (shiftIds.length === 0) return new Map<string, { payrollRunId: string; status: string; hourlyRateCents: number; grossPayCents: number }>();
  const rows = await db
    .select({
      shiftId: payrollRunItemsTable.shiftId,
      payrollRunId: payrollRunItemsTable.payrollRunId,
      hourlyRateCents: payrollRunItemsTable.hourlyRateCents,
      grossPayCents: payrollRunItemsTable.grossPayCents,
      status: payrollRunsTable.status,
    })
    .from(payrollRunItemsTable)
    .innerJoin(payrollRunsTable, eq(payrollRunItemsTable.payrollRunId, payrollRunsTable.id))
    .where(and(
      inArray(payrollRunItemsTable.shiftId, shiftIds),
      eq(payrollRunItemsTable.isActive, true),
    ));

  const map = new Map<string, { payrollRunId: string; status: string; hourlyRateCents: number; grossPayCents: number }>();
  for (const r of rows) {
    map.set(r.shiftId, {
      payrollRunId: r.payrollRunId,
      status: r.status,
      hourlyRateCents: r.hourlyRateCents,
      grossPayCents: r.grossPayCents,
    });
  }
  return map;
}

export type ReconciledWorkforceEntry = {
  id: string;
  entryType: 'linked' | 'rostered_only' | 'unscheduled';
  date: string;
  userId: string;
  staffName: string;
  staffEmail: string | null;
  position: string;
  storeId: string | null;
  storeName: string | null;
  rosterId: string | null;
  rosterStartTime: string | null;
  rosterEndTime: string | null;
  rosterRole: string | null;
  rosterConfirmed: boolean | null;
  rosterNotes: string | null;
  shiftId: string | null;
  clockIn: string | null;
  clockOut: string | null;
  unpaidBreakMins: number;
  wasOverride: boolean;
  overrideReason: string | null;
  approvedAt: string | null;
  approvedById: string | null;
  scheduledMinutes: number;
  workedMinutes: number;
  paidMinutes: number;
  varianceMinutes: number | null;
  arrivalDeltaMinutes: number | null;
  departureDeltaMinutes: number | null;
  flags: DiscrepancyFlag[];
  severity: DiscrepancySeverity;
  status: 'rostered_upcoming' | 'no_show' | 'clocked_in' | 'pending_approval' | 'approved' | 'in_payroll';
  hourlyRateCents: number | null;
  estimatedRosterCostCents: number | null;
  actualPayCents: number | null;
  payrollRunId: string | null;
  payrollRunStatus: string | null;
};

export async function reconcileWorkforcePeriod(params: {
  from: string;
  to: string;
  storeId?: string | null;
  userId?: string | null;
  canViewAllPayRates: boolean;
  viewerUserId: string;
  now?: Date;
}) {
  const now = params.now ?? new Date();
  const { startUtc } = sydneyDateToUtcBounds(params.from);
  const { endUtc } = sydneyDateToUtcBounds(params.to);

  const rosterConditions = [
    gte(staffRosterTable.date, params.from),
    lte(staffRosterTable.date, params.to),
  ];
  if (params.storeId) rosterConditions.push(eq(staffRosterTable.storeId, params.storeId));
  if (params.userId) rosterConditions.push(eq(staffRosterTable.userId, params.userId));

  const rosterRows = await db
    .select()
    .from(staffRosterTable)
    .where(and(...rosterConditions))
    .orderBy(desc(staffRosterTable.date), asc(staffRosterTable.startTime));

  const rosterIds = rosterRows.map((r) => r.id);

  const shiftConditions = [
    gte(staffShiftsTable.clockIn, startUtc),
    lte(staffShiftsTable.clockIn, endUtc),
  ];
  if (params.storeId) shiftConditions.push(eq(staffShiftsTable.storeId, params.storeId));
  if (params.userId) shiftConditions.push(eq(staffShiftsTable.userId, params.userId));

  const shiftWhere = rosterIds.length > 0
    ? or(
        and(...shiftConditions),
        inArray(staffShiftsTable.rosterId, rosterIds),
      )
    : and(...shiftConditions);

  const shiftRows = await db
    .select()
    .from(staffShiftsTable)
    .where(shiftWhere)
    .orderBy(desc(staffShiftsTable.clockIn));

  // Filter any shifts pulled in via rosterId if userId/storeId filter was specified
  const filteredShifts = shiftRows.filter((s) => {
    if (params.userId && s.userId !== params.userId) return false;
    if (params.storeId && s.storeId && s.storeId !== params.storeId) return false;
    return true;
  });

  // Also fetch any roster rows referenced by shifts in range whose roster date fell outside [from, to]
  const shiftRosterIds = filteredShifts.map((s) => s.rosterId).filter((id): id is string => Boolean(id));
  const missingRosterIds = shiftRosterIds.filter((id) => !rosterIds.includes(id));
  const extraRosters = missingRosterIds.length > 0
    ? await db.select().from(staffRosterTable).where(inArray(staffRosterTable.id, missingRosterIds))
    : [];

  const allRosters = [...rosterRows, ...extraRosters];
  const rosterById = new Map(allRosters.map((r) => [r.id, r]));

  const userIds = Array.from(new Set([
    ...allRosters.map((r) => r.userId),
    ...filteredShifts.map((s) => s.userId),
  ]));
  const storeIds = Array.from(new Set([
    ...allRosters.map((r) => r.storeId).filter((x): x is string => Boolean(x)),
    ...filteredShifts.map((s) => s.storeId).filter((x): x is string => Boolean(x)),
  ]));

  const [users, profiles, stores, payrollMap] = await Promise.all([
    userIds.length > 0
      ? db.select({ id: usersTable.id, name: usersTable.name, email: usersTable.email })
          .from(usersTable)
          .where(inArray(usersTable.id, userIds))
      : Promise.resolve([]),
    userIds.length > 0
      ? db.select({
          userId: staffProfilesTable.userId,
          position: staffProfilesTable.position,
          hourlyRateCents: staffProfilesTable.hourlyRateCents,
        })
          .from(staffProfilesTable)
          .where(inArray(staffProfilesTable.userId, userIds))
      : Promise.resolve([]),
    storeIds.length > 0
      ? db.select({ id: storesTable.id, name: storesTable.name })
          .from(storesTable)
          .where(inArray(storesTable.id, storeIds))
      : Promise.resolve([]),
    getActivePayrollItemsByShiftIds(filteredShifts.map((s) => s.id)),
  ]);

  const userMap = new Map(users.map((u) => [u.id, u]));
  const profileMap = new Map(profiles.map((p) => [p.userId, p]));
  const storeMap = new Map(stores.map((st) => [st.id, st.name]));

  const shiftByRosterId = new Map<string, (typeof filteredShifts)[number]>();
  for (const sh of filteredShifts) {
    if (sh.rosterId && !shiftByRosterId.has(sh.rosterId)) {
      shiftByRosterId.set(sh.rosterId, sh);
    }
  }

  const entries: ReconciledWorkforceEntry[] = [];
  const consumedShiftIds = new Set<string>();

  const canSeeRateFor = (uid: string) => params.canViewAllPayRates || uid === params.viewerUserId;

  // 1. Process all rostered shifts in the requested period
  for (const r of rosterRows) {
    const linkedShift = shiftByRosterId.get(r.id) ?? null;
    if (linkedShift) consumedShiftIds.add(linkedShift.id);

    const user = userMap.get(r.userId);
    const profile = profileMap.get(r.userId);
    const payrollInfo = linkedShift ? payrollMap.get(linkedShift.id) ?? null : null;
    const effectiveRateCents =
      payrollInfo?.hourlyRateCents ??
      linkedShift?.approvedHourlyRateCents ??
      profile?.hourlyRateCents ??
      0;

    const evalRes = evaluateShiftDiscrepancies({
      roster: { date: r.date, startTime: r.startTime, endTime: r.endTime },
      shift: linkedShift
        ? {
            clockIn: linkedShift.clockIn,
            clockOut: linkedShift.clockOut,
            unpaidBreakMins: linkedShift.unpaidBreakMins,
            wasOverride: linkedShift.wasOverride,
          }
        : null,
      now,
    });

    const resolvedStoreId = linkedShift?.storeId ?? r.storeId ?? null;
    const showPay = canSeeRateFor(r.userId);
    const estRosterCost = effectiveRateCents > 0
      ? Math.round((evalRes.scheduledMinutes / 60) * effectiveRateCents)
      : 0;
    const actualPay = linkedShift?.clockOut
      ? (payrollInfo?.grossPayCents ?? Math.round((evalRes.paidMinutes / 60) * effectiveRateCents))
      : 0;

    let status: ReconciledWorkforceEntry['status'];
    if (!linkedShift) {
      status = evalRes.flags.includes('no_show') ? 'no_show' : 'rostered_upcoming';
    } else if (payrollInfo) {
      status = 'in_payroll';
    } else if (!linkedShift.clockOut) {
      status = 'clocked_in';
    } else if (linkedShift.approvedAt) {
      status = 'approved';
    } else {
      status = 'pending_approval';
    }

    entries.push({
      id: linkedShift ? `linked:${r.id}:${linkedShift.id}` : `roster:${r.id}`,
      entryType: linkedShift ? 'linked' : 'rostered_only',
      date: r.date,
      userId: r.userId,
      staffName: user?.name ?? 'Unknown Staff',
      staffEmail: user?.email ?? null,
      position: profile?.position ?? r.role ?? 'crew',
      storeId: resolvedStoreId,
      storeName: resolvedStoreId ? (storeMap.get(resolvedStoreId) ?? null) : null,
      rosterId: r.id,
      rosterStartTime: r.startTime,
      rosterEndTime: r.endTime,
      rosterRole: r.role,
      rosterConfirmed: r.isConfirmed,
      rosterNotes: r.notes,
      shiftId: linkedShift?.id ?? null,
      clockIn: linkedShift ? linkedShift.clockIn.toISOString() : null,
      clockOut: linkedShift?.clockOut ? linkedShift.clockOut.toISOString() : null,
      unpaidBreakMins: linkedShift?.unpaidBreakMins ?? 0,
      wasOverride: linkedShift?.wasOverride ?? false,
      overrideReason: linkedShift?.overrideReason ?? null,
      approvedAt: linkedShift?.approvedAt ? linkedShift.approvedAt.toISOString() : null,
      approvedById: linkedShift?.approvedById ?? null,
      scheduledMinutes: evalRes.scheduledMinutes,
      workedMinutes: evalRes.workedMinutes,
      paidMinutes: evalRes.paidMinutes,
      varianceMinutes: evalRes.varianceMinutes,
      arrivalDeltaMinutes: evalRes.arrivalDeltaMinutes,
      departureDeltaMinutes: evalRes.departureDeltaMinutes,
      flags: evalRes.flags,
      severity: evalRes.severity,
      status,
      hourlyRateCents: showPay ? effectiveRateCents : null,
      estimatedRosterCostCents: showPay ? estRosterCost : null,
      actualPayCents: showPay && linkedShift?.clockOut ? actualPay : null,
      payrollRunId: payrollInfo?.payrollRunId ?? null,
      payrollRunStatus: payrollInfo?.status ?? null,
    });
  }

  // 2. Process remaining shifts (unscheduled, or linked to a roster outside date filter)
  for (const sh of filteredShifts) {
    if (consumedShiftIds.has(sh.id)) continue;
    const r = sh.rosterId ? rosterById.get(sh.rosterId) ?? null : null;
    const user = userMap.get(sh.userId);
    const profile = profileMap.get(sh.userId);
    const payrollInfo = payrollMap.get(sh.id) ?? null;
    const effectiveRateCents =
      payrollInfo?.hourlyRateCents ??
      sh.approvedHourlyRateCents ??
      profile?.hourlyRateCents ??
      0;

    const evalRes = evaluateShiftDiscrepancies({
      roster: r ? { date: r.date, startTime: r.startTime, endTime: r.endTime } : null,
      shift: {
        clockIn: sh.clockIn,
        clockOut: sh.clockOut,
        unpaidBreakMins: sh.unpaidBreakMins,
        wasOverride: sh.wasOverride,
      },
      now,
    });

    const resolvedStoreId = sh.storeId ?? r?.storeId ?? null;
    const showPay = canSeeRateFor(sh.userId);
    const estRosterCost = r && effectiveRateCents > 0
      ? Math.round((evalRes.scheduledMinutes / 60) * effectiveRateCents)
      : 0;
    const actualPay = sh.clockOut
      ? (payrollInfo?.grossPayCents ?? Math.round((evalRes.paidMinutes / 60) * effectiveRateCents))
      : 0;

    let status: ReconciledWorkforceEntry['status'];
    if (payrollInfo) {
      status = 'in_payroll';
    } else if (!sh.clockOut) {
      status = 'clocked_in';
    } else if (sh.approvedAt) {
      status = 'approved';
    } else {
      status = 'pending_approval';
    }

    entries.push({
      id: `shift:${sh.id}`,
      entryType: r ? 'linked' : 'unscheduled',
      date: r?.date ?? toSydneyDateString(sh.clockIn),
      userId: sh.userId,
      staffName: user?.name ?? 'Unknown Staff',
      staffEmail: user?.email ?? null,
      position: profile?.position ?? r?.role ?? 'crew',
      storeId: resolvedStoreId,
      storeName: resolvedStoreId ? (storeMap.get(resolvedStoreId) ?? null) : null,
      rosterId: r?.id ?? null,
      rosterStartTime: r?.startTime ?? null,
      rosterEndTime: r?.endTime ?? null,
      rosterRole: r?.role ?? null,
      rosterConfirmed: r?.isConfirmed ?? null,
      rosterNotes: r?.notes ?? null,
      shiftId: sh.id,
      clockIn: sh.clockIn.toISOString(),
      clockOut: sh.clockOut ? sh.clockOut.toISOString() : null,
      unpaidBreakMins: sh.unpaidBreakMins,
      wasOverride: sh.wasOverride,
      overrideReason: sh.overrideReason ?? null,
      approvedAt: sh.approvedAt ? sh.approvedAt.toISOString() : null,
      approvedById: sh.approvedById ?? null,
      scheduledMinutes: evalRes.scheduledMinutes,
      workedMinutes: evalRes.workedMinutes,
      paidMinutes: evalRes.paidMinutes,
      varianceMinutes: evalRes.varianceMinutes,
      arrivalDeltaMinutes: evalRes.arrivalDeltaMinutes,
      departureDeltaMinutes: evalRes.departureDeltaMinutes,
      flags: evalRes.flags,
      severity: evalRes.severity,
      status,
      hourlyRateCents: showPay ? effectiveRateCents : null,
      estimatedRosterCostCents: showPay ? estRosterCost : null,
      actualPayCents: showPay && sh.clockOut ? actualPay : null,
      payrollRunId: payrollInfo?.payrollRunId ?? null,
      payrollRunStatus: payrollInfo?.status ?? null,
    });
  }

  // Sort newest date first, then by start time / clock-in
  entries.sort((a, b) => {
    const dateCmp = b.date.localeCompare(a.date);
    if (dateCmp !== 0) return dateCmp;
    const aTime = a.clockIn ?? `${a.date}T${a.rosterStartTime ?? '00:00'}`;
    const bTime = b.clockIn ?? `${b.date}T${b.rosterStartTime ?? '00:00'}`;
    return bTime.localeCompare(aTime);
  });

  // Compute summary metrics
  let totalScheduledMinutes = 0;
  let totalPaidMinutes = 0;
  let totalApprovedMinutes = 0;
  let estimatedRosterCostCents = 0;
  let actualLabourCostCents = 0;
  let approvedLabourCostCents = 0;
  let pendingApprovalCount = 0;
  let approvedCount = 0;
  let activeShiftCount = 0;
  let discrepancyCount = 0;
  let missedClockOutCount = 0;
  let lateArrivalCount = 0;
  let unscheduledCount = 0;
  let noShowCount = 0;

  for (const e of entries) {
    totalScheduledMinutes += e.scheduledMinutes;
    totalPaidMinutes += e.paidMinutes;
    if (e.approvedAt && e.clockOut) {
      totalApprovedMinutes += e.paidMinutes;
    }
    if (params.canViewAllPayRates) {
      estimatedRosterCostCents += e.estimatedRosterCostCents ?? 0;
      actualLabourCostCents += e.actualPayCents ?? 0;
      if (e.approvedAt && e.clockOut) {
        approvedLabourCostCents += e.actualPayCents ?? 0;
      }
    }
    if (e.status === 'pending_approval') pendingApprovalCount++;
    if (e.status === 'approved' || e.status === 'in_payroll') approvedCount++;
    if (e.status === 'clocked_in') activeShiftCount++;
    if (e.flags.length > 0) discrepancyCount++;
    if (e.flags.includes('missed_clock_out')) missedClockOutCount++;
    if (e.flags.includes('late_arrival')) lateArrivalCount++;
    if (e.flags.includes('unscheduled_shift')) unscheduledCount++;
    if (e.flags.includes('no_show')) noShowCount++;
  }

  return {
    period: { from: params.from, to: params.to },
    summary: {
      estimatedRosterHours: Number((totalScheduledMinutes / 60).toFixed(2)),
      estimatedRosterCostCents: params.canViewAllPayRates ? estimatedRosterCostCents : null,
      actualHours: Number((totalPaidMinutes / 60).toFixed(2)),
      actualLabourCostCents: params.canViewAllPayRates ? actualLabourCostCents : null,
      approvedHours: Number((totalApprovedMinutes / 60).toFixed(2)),
      approvedLabourCostCents: params.canViewAllPayRates ? approvedLabourCostCents : null,
      pendingApprovalCount,
      approvedCount,
      activeShiftCount,
      discrepancyCount,
      missedClockOutCount,
      lateArrivalCount,
      unscheduledCount,
      noShowCount,
      totalEntries: entries.length,
    },
    entries,
  };
}
