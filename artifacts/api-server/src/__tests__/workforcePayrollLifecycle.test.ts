import express from 'express';
import type { Server } from 'node:http';
import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import {
  db,
  usersTable,
  staffProfilesTable,
  managerProfilesTable,
  staffRosterTable,
  staffShiftsTable,
  payrollRunsTable,
  payrollRunItemsTable,
  auditLogsTable,
} from '@workspace/db';
import { eq, inArray } from 'drizzle-orm';
import {
  evaluateShiftDiscrepancies,
  sydneyDateTimeToUtc,
  toSydneyDateString,
} from '../lib/workforceReconciliation.js';

vi.mock('../middlewares/auth.js', () => ({
  requireRole: (...roles: string[]) => (req: any, res: any, next: any) =>
    !req.user
      ? res.status(401).json({ error: 'Unauthorized' })
      : roles.includes(req.user.role)
        ? next()
        : res.status(403).json({ error: 'Forbidden' }),
}));

import directorRosterRouter from '../routes/director-roster.js';
import directorWorkforceRouter from '../routes/director-workforce.js';
import directorRouter from '../routes/director.js';
import staffRouter from '../routes/staff.js';

describe('Sydney time & discrepancy evaluation (unit)', () => {
  it('converts Sydney wall-clock times accurately across AEST and AEDT', () => {
    // July is AEST (UTC+10): 09:00 Sydney = 23:00 previous day UTC
    const winter = sydneyDateTimeToUtc('2026-07-15', '09:00');
    expect(winter.toISOString()).toBe('2026-07-14T23:00:00.000Z');
    expect(toSydneyDateString(winter)).toBe('2026-07-15');

    // December is AEDT (UTC+11): 09:00 Sydney = 22:00 previous day UTC
    const summer = sydneyDateTimeToUtc('2026-12-15', '09:00');
    expect(summer.toISOString()).toBe('2026-12-14T22:00:00.000Z');
    expect(toSydneyDateString(summer)).toBe('2026-12-15');
  });

  it('never counts unworked rostered shifts as worked hours and flags no-show once past end+grace', () => {
    const roster = { date: '2026-11-10', startTime: '09:00', endTime: '17:00' };
    const beforeShift = sydneyDateTimeToUtc('2026-11-10', '08:00');
    const upcoming = evaluateShiftDiscrepancies({ roster, shift: null, now: beforeShift });
    expect(upcoming.scheduledMinutes).toBe(480);
    expect(upcoming.workedMinutes).toBe(0);
    expect(upcoming.paidMinutes).toBe(0);
    expect(upcoming.flags).toEqual([]);

    const afterGrace = sydneyDateTimeToUtc('2026-11-10', '18:00');
    const noShow = evaluateShiftDiscrepancies({ roster, shift: null, now: afterGrace });
    expect(noShow.paidMinutes).toBe(0);
    expect(noShow.flags).toContain('no_show');
    expect(noShow.severity).toBe('error');
  });

  it('detects late arrival, early departure, hours variance, missed clock-out, and unscheduled shifts', () => {
    const roster = { date: '2026-11-10', startTime: '09:00', endTime: '17:00' };
    const lateShift = evaluateShiftDiscrepancies({
      roster,
      shift: {
        clockIn: sydneyDateTimeToUtc('2026-11-10', '09:22'),
        clockOut: sydneyDateTimeToUtc('2026-11-10', '16:30'),
        unpaidBreakMins: 30,
        wasOverride: false,
      },
      now: sydneyDateTimeToUtc('2026-11-10', '19:00'),
    });
    expect(lateShift.flags).toContain('late_arrival');
    expect(lateShift.flags).toContain('early_departure');
    expect(lateShift.flags).toContain('hours_variance');
    expect(lateShift.arrivalDeltaMinutes).toBe(22);

    const missedOut = evaluateShiftDiscrepancies({
      roster,
      shift: {
        clockIn: sydneyDateTimeToUtc('2026-11-10', '09:00'),
        clockOut: null,
        unpaidBreakMins: 0,
        wasOverride: false,
      },
      now: sydneyDateTimeToUtc('2026-11-10', '19:00'),
    });
    expect(missedOut.flags).toContain('missed_clock_out');
    expect(missedOut.severity).toBe('error');

    const unscheduled = evaluateShiftDiscrepancies({
      roster: null,
      shift: {
        clockIn: sydneyDateTimeToUtc('2026-11-10', '10:00'),
        clockOut: sydneyDateTimeToUtc('2026-11-10', '14:00'),
        unpaidBreakMins: 0,
        wasOverride: false,
      },
      now: sydneyDateTimeToUtc('2026-11-10', '19:00'),
    });
    expect(unscheduled.flags).toContain('unscheduled_shift');
    expect(unscheduled.paidMinutes).toBe(240);
  });
});

describe('Integrated Workforce, Timesheets and Payroll end-to-end lifecycle', () => {
  const runTag = `wf-${randomUUID().slice(0, 8)}`;
  const directorId = `${runTag}-director`;
  const managerId = `${runTag}-manager`;
  const staffId = `${runTag}-staff`;
  // Use a dedicated isolated past week so no real production/dev data collides
  const periodStart = '2024-02-05';
  const periodEnd = '2024-02-11';
  const shiftDate = '2024-02-06';

  let server: Server;
  let baseUrl: string;
  const createdRunIds: string[] = [];
  const createdShiftIds: string[] = [];
  const createdRosterIds: string[] = [];

  async function apiFetch(
    path: string,
    actor: { id: string; role: string; name: string },
    init?: RequestInit,
  ) {
    const res = await fetch(`${baseUrl}${path}`, {
      ...init,
      headers: {
        'content-type': 'application/json',
        'x-test-user': JSON.stringify(actor),
        ...(init?.headers ?? {}),
      },
    });
    const text = await res.text();
    let json: any = null;
    try { json = JSON.parse(text); } catch {}
    return { status: res.status, json, text };
  }

  const directorActor = { id: directorId, role: 'director', name: 'Test Director' };
  const managerActor = { id: managerId, role: 'manager', name: 'Test Manager' };
  const staffActor = { id: staffId, role: 'staff', name: 'Test Baker' };

  beforeAll(async () => {
    const app = express();
    app.use(express.json());
    app.use((req: any, _res, next) => {
      const hdr = req.headers['x-test-user'];
      if (typeof hdr === 'string') req.user = JSON.parse(hdr);
      next();
    });
    app.use('/api/director', directorRosterRouter);
    app.use('/api/director', directorWorkforceRouter);
    app.use('/api/director', directorRouter);
    app.use('/api/staff', staffRouter);

    await new Promise<void>((resolve) => {
      server = app.listen(0, () => resolve());
    });
    const addr = server.address() as { port: number };
    baseUrl = `http://127.0.0.1:${addr.port}`;

    await db.insert(usersTable).values([
      { id: directorId, email: `${directorId}@test.local`, name: 'Test Director', role: 'director', passwordHash: 'x', status: 'active' },
      { id: managerId, email: `${managerId}@test.local`, name: 'Test Manager', role: 'manager', passwordHash: 'x', status: 'active' },
      { id: staffId, email: `${staffId}@test.local`, name: 'Test Baker', role: 'staff', passwordHash: 'x', status: 'active' },
    ]);

    await db.insert(staffProfilesTable).values({
      userId: staffId,
      employeeId: `EMP-${runTag}`,
      position: 'baker',
      department: 'kitchen',
      employmentStatus: 'casual',
      hourlyRateCents: 3000, // $30.00/hr initial rate
      approvedByAdmin: true,
    });

    await db.insert(managerProfilesTable).values({
      userId: managerId,
      permissions: JSON.stringify(['timesheets']),
    });
  });

  afterAll(async () => {
    if (server) await new Promise<void>((resolve) => server.close(() => resolve()));

    if (createdRunIds.length > 0) {
      await db.delete(payrollRunItemsTable).where(inArray(payrollRunItemsTable.payrollRunId, createdRunIds));
      await db.delete(payrollRunsTable).where(inArray(payrollRunsTable.id, createdRunIds));
    }
    if (createdShiftIds.length > 0) {
      await db.delete(staffShiftsTable).where(inArray(staffShiftsTable.id, createdShiftIds));
    }
    if (createdRosterIds.length > 0) {
      await db.delete(staffRosterTable).where(inArray(staffRosterTable.id, createdRosterIds));
    }
    await db.delete(auditLogsTable).where(inArray(auditLogsTable.actorUserId, [directorId, managerId, staffId]));
    await db.delete(managerProfilesTable).where(eq(managerProfilesTable.userId, managerId));
    await db.delete(staffProfilesTable).where(eq(staffProfilesTable.userId, staffId));
    await db.delete(usersTable).where(inArray(usersTable.id, [directorId, managerId, staffId]));
  });

  it('runs the full lifecycle: roster -> confirm -> clock link -> discrepancy -> audited approval -> reviewed & finalised payroll -> rate change immutability', async () => {
    // 1. Create rostered shift (09:00 - 17:00 = 8h = $240 est. at $30/hr)
    const rosterRes = await apiFetch('/api/director/roster', directorActor, {
      method: 'POST',
      body: JSON.stringify({
        userId: staffId,
        date: shiftDate,
        startTime: '09:00',
        endTime: '17:00',
        role: 'crew',
      }),
    });
    expect(rosterRes.status).toBe(201);
    const rosterId = rosterRes.json.data.id as string;
    createdRosterIds.push(rosterId);

    // 2. Staff confirms shift via self-service endpoint
    const confirmRes = await apiFetch(`/api/staff/roster/${rosterId}/confirm`, staffActor, {
      method: 'PATCH',
    });
    expect(confirmRes.status).toBe(200);
    expect(confirmRes.json.data.isConfirmed).toBe(true);

    // 3. Before any clock-in, reconciliation shows rostered shift with 0 worked hours (never treated as worked)
    const preRecon = await apiFetch(
      `/api/director/workforce/reconciliation?from=${periodStart}&to=${periodEnd}&userId=${staffId}`,
      directorActor,
    );
    expect(preRecon.status).toBe(200);
    expect(preRecon.json.data.entries.length).toBe(1);
    expect(preRecon.json.data.entries[0].entryType).toBe('rostered_only');
    expect(preRecon.json.data.entries[0].scheduledMinutes).toBe(480);
    expect(preRecon.json.data.entries[0].paidMinutes).toBe(0);
    expect(preRecon.json.data.entries[0].estimatedRosterCostCents).toBe(24000);

    // 4. Record actual shift arriving 20 mins late (09:20 - 17:00, 30m unpaid break -> 7h 10m paid = 430m)
    const clockInIso = sydneyDateTimeToUtc(shiftDate, '09:20').toISOString();
    const clockOutIso = sydneyDateTimeToUtc(shiftDate, '17:00').toISOString();
    const shiftRes = await apiFetch('/api/director/timesheets', directorActor, {
      method: 'POST',
      body: JSON.stringify({
        userId: staffId,
        clockIn: clockInIso,
        clockOut: clockOutIso,
        unpaidBreakMins: 30,
      }),
    });
    expect(shiftRes.status).toBe(200);
    const shiftId = shiftRes.json.data.id as string;
    createdShiftIds.push(shiftId);
    // Automatically linked to the matching roster entry!
    expect(shiftRes.json.data.rosterId).toBe(rosterId);

    // 5. Duplicate overlapping timesheet is rejected with 409
    const dupShiftRes = await apiFetch('/api/director/timesheets', directorActor, {
      method: 'POST',
      body: JSON.stringify({
        userId: staffId,
        clockIn: clockInIso,
        clockOut: clockOutIso,
        unpaidBreakMins: 30,
      }),
    });
    expect(dupShiftRes.status).toBe(409);

    // 6. Reconciliation now links roster + shift and flags late_arrival & hours_variance
    const linkedRecon = await apiFetch(
      `/api/director/workforce/reconciliation?from=${periodStart}&to=${periodEnd}&userId=${staffId}`,
      directorActor,
    );
    expect(linkedRecon.status).toBe(200);
    const entry = linkedRecon.json.data.entries[0];
    expect(entry.entryType).toBe('linked');
    expect(entry.flags).toContain('late_arrival');
    expect(entry.flags).toContain('hours_variance');
    expect(entry.paidMinutes).toBe(430);

    // Manager viewing reconciliation sees hours & flags, but pay rates are redacted
    const mgrRecon = await apiFetch(
      `/api/director/workforce/reconciliation?from=${periodStart}&to=${periodEnd}&userId=${staffId}`,
      managerActor,
    );
    expect(mgrRecon.status).toBe(200);
    expect(mgrRecon.json.data.entries[0].hourlyRateCents).toBeNull();
    expect(mgrRecon.json.data.summary.estimatedRosterCostCents).toBeNull();

    // 7. Manager adjusts break to 0m (460m paid) with audit reason, then approves via batch endpoint
    const editRes = await apiFetch(`/api/director/timesheets/${shiftId}`, managerActor, {
      method: 'PATCH',
      body: JSON.stringify({ unpaidBreakMins: 0, reason: 'Staff worked through lunch break' }),
    });
    expect(editRes.status).toBe(200);

    const approveRes = await apiFetch('/api/director/timesheets/approve', managerActor, {
      method: 'POST',
      body: JSON.stringify({ ids: [shiftId] }),
    });
    expect(approveRes.status).toBe(200);
    expect(approveRes.json.approvedCount).toBe(1);

    // Manager cannot generate payroll runs (403)
    const mgrPayrollRes = await apiFetch('/api/director/payroll-runs', managerActor, {
      method: 'POST',
      body: JSON.stringify({ periodStart, periodEnd }),
    });
    expect(mgrPayrollRes.status).toBe(403);

    // 8. Director previews & generates draft payroll run from approved timesheets
    const previewRes = await apiFetch('/api/director/payroll-runs/preview', directorActor, {
      method: 'POST',
      body: JSON.stringify({ periodStart, periodEnd }),
    });
    expect(previewRes.status).toBe(200);
    expect(previewRes.json.data.shiftCount).toBe(1);
    const expectedGross = Math.round((460 / 60) * 3000); // $230.00 = 23000 cents
    expect(previewRes.json.data.totalGrossCents).toBe(expectedGross);

    const createRunRes = await apiFetch('/api/director/payroll-runs', directorActor, {
      method: 'POST',
      body: JSON.stringify({ periodStart, periodEnd, notes: 'Weekly test pay run' }),
    });
    expect(createRunRes.status).toBe(201);
    const runId = createRunRes.json.data.run.id as string;
    createdRunIds.push(runId);
    expect(createRunRes.json.data.run.status).toBe('draft');
    expect(createRunRes.json.data.run.totalGrossCents).toBe(expectedGross);

    // 9. Duplicate payroll run for the same period is prevented (409)
    const dupRunRes = await apiFetch('/api/director/payroll-runs', directorActor, {
      method: 'POST',
      body: JSON.stringify({ periodStart, periodEnd }),
    });
    expect(dupRunRes.status).toBe(400); // 0 eligible shifts left (already in active payroll run)

    // 10. Finalising directly from draft is rejected — explicit review is required first
    const prematureFinalise = await apiFetch(`/api/director/payroll-runs/${runId}/finalise`, directorActor, {
      method: 'POST',
      body: JSON.stringify({}),
    });
    expect(prematureFinalise.status).toBe(400);

    // 11. Explicit review -> Finalise
    const reviewRes = await apiFetch(`/api/director/payroll-runs/${runId}/review`, directorActor, {
      method: 'POST',
      body: JSON.stringify({ reviewNote: 'Verified hours and rates' }),
    });
    expect(reviewRes.status).toBe(200);
    expect(reviewRes.json.data.status).toBe('reviewed');

    const finaliseRes = await apiFetch(`/api/director/payroll-runs/${runId}/finalise`, directorActor, {
      method: 'POST',
      body: JSON.stringify({}),
    });
    expect(finaliseRes.status).toBe(200);
    expect(finaliseRes.json.data.status).toBe('finalised');

    // 12. Finalised payroll run cannot be voided, and its shift cannot be edited or deleted
    const voidFinalised = await apiFetch(`/api/director/payroll-runs/${runId}/void`, directorActor, {
      method: 'POST',
      body: JSON.stringify({ reason: 'Attempt to void finalised run' }),
    });
    expect(voidFinalised.status).toBe(409);

    const editLockedShift = await apiFetch(`/api/director/timesheets/${shiftId}`, directorActor, {
      method: 'PATCH',
      body: JSON.stringify({ unpaidBreakMins: 30 }),
    });
    expect(editLockedShift.status).toBe(409);

    const deleteLockedShift = await apiFetch(`/api/director/timesheets/${shiftId}`, directorActor, {
      method: 'DELETE',
    });
    expect(deleteLockedShift.status).toBe(409);

    // 13. Update employee's pay rate from $30/hr to $45/hr — historical finalised payroll MUST remain unchanged!
    await db
      .update(staffProfilesTable)
      .set({ hourlyRateCents: 4500 })
      .where(eq(staffProfilesTable.userId, staffId));

    const detailAfterRateChange = await apiFetch(`/api/director/payroll-runs/${runId}`, directorActor);
    expect(detailAfterRateChange.status).toBe(200);
    expect(detailAfterRateChange.json.data.run.totalGrossCents).toBe(expectedGross);
    expect(detailAfterRateChange.json.data.items[0].hourlyRateCents).toBe(3000);
    expect(detailAfterRateChange.json.data.items[0].grossPayCents).toBe(expectedGross);

    // CSV export also preserves the snapshotted $30.00/hr rate
    const csvRes = await apiFetch(`/api/director/payroll-runs/${runId}/export.csv`, directorActor);
    expect(csvRes.status).toBe(200);
    expect(csvRes.text).toContain('"30.00"');
    expect(csvRes.text).toContain('"finalised"');

    // 14. Verify complete audit trail exists for directors and pay rates are redacted for managers
    const auditRes = await apiFetch('/api/director/workforce/audit-logs?limit=50', directorActor);
    expect(auditRes.status).toBe(200);
    const actions = new Set((auditRes.json.data as Array<{ action: string }>).map((a) => a.action));
    expect(actions.has('roster_created')).toBe(true);
    expect(actions.has('timesheet_created')).toBe(true);
    expect(actions.has('timesheet_updated')).toBe(true);
    expect(actions.has('timesheet_approved')).toBe(true);
    expect(actions.has('payroll_run_created')).toBe(true);
    expect(actions.has('payroll_run_reviewed')).toBe(true);
    expect(actions.has('payroll_run_finalised')).toBe(true);

    const mgrAuditRes = await apiFetch('/api/director/workforce/audit-logs?limit=50', managerActor);
    expect(mgrAuditRes.status).toBe(200);
    const mgrLogs = mgrAuditRes.json.data as Array<{ entityType: string; beforeJson: string | null; afterJson: string | null }>;
    expect(mgrLogs.some((l) => l.entityType === 'payroll_run')).toBe(false);
    for (const log of mgrLogs) {
      expect(log.beforeJson ?? '').not.toContain('approvedHourlyRateCents');
      expect(log.afterJson ?? '').not.toContain('approvedHourlyRateCents');
      expect(log.afterJson ?? '').not.toContain('hourlyRateCents');
    }
  });
});
