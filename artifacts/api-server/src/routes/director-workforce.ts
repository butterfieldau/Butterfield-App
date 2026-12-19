import { Router } from 'express';
import { db, auditLogsTable, staffRosterTable, staffShiftsTable } from '@workspace/db';
import { and, desc, eq, inArray } from 'drizzle-orm';
import { requireRole } from '../middlewares/auth.js';
import { requireManagerPermission } from '../middlewares/managerPermission.js';
import { isDirectorOrMaster } from '../lib/peoplePrivacy.js';
import { ensureWorkforceSchemaReady } from '../lib/ensureWorkforceSchemaReady.js';
import {
  addCalendarDays,
  getActivePayrollItemsByShiftIds,
  reconcileWorkforcePeriod,
  toSydneyDateString,
} from '../lib/workforceReconciliation.js';
import {
  buildPayrollRunCsv,
  createPayrollRun,
  finalisePayrollRun,
  getPayrollRunDetail,
  listPayrollRuns,
  PayrollServiceError,
  previewPayrollRun,
  reviewPayrollRun,
  voidPayrollRun,
} from '../lib/payrollService.js';
import { recordAuditLog } from '../lib/auditLog.js';

const router = Router();
router.use(requireRole('director', 'manager', 'master'));

const requireTimesheets = requireManagerPermission('timesheets');

const YMD_RE = /^\d{4}-\d{2}-\d{2}$/;

function defaultWeekRange(): { from: string; to: string } {
  const today = toSydneyDateString(new Date());
  const [y, m, d] = today.split('-').map(Number);
  const dow = new Date(Date.UTC(y!, m! - 1, d!)).getUTCDay();
  const daysBack = dow === 0 ? 6 : dow - 1;
  const from = addCalendarDays(today, -daysBack);
  const to = addCalendarDays(from, 6);
  return { from, to };
}

function requireDirectorOnly(req: any, res: any, next: any) {
  if (!isDirectorOrMaster(req.user?.role)) {
    return res.status(403).json({ error: 'Only directors and masters can manage payroll runs.' });
  }
  return next();
}

function handlePayrollError(res: any, err: unknown) {
  if (err instanceof PayrollServiceError) {
    return res.status(err.status).json({ error: err.message });
  }
  throw err;
}

// ── GET /director/workforce/reconciliation ───────────────────────────────────
// Returns rostered shifts, actual clock-in/out shifts, scheduled vs actual hours,
// discrepancy flags, and period labour cost KPIs in Sydney time.
router.get('/workforce/reconciliation', requireTimesheets, async (req, res) => {
  await ensureWorkforceSchemaReady();
  const q = req.query as Record<string, string | undefined>;
  const fallback = defaultWeekRange();
  const from = q.from && YMD_RE.test(q.from) ? q.from : fallback.from;
  const to = q.to && YMD_RE.test(q.to) ? q.to : fallback.to;
  if (to < from) {
    return res.status(400).json({ error: 'End date must be on or after start date.' });
  }

  const storeId = q.storeId && q.storeId !== 'all' ? q.storeId : null;
  const userId = q.userId && q.userId !== 'all' ? q.userId : null;
  const canViewAllPayRates = isDirectorOrMaster(req.user!.role);
  const rawLimit = q.limit ? Math.min(Math.max(parseInt(q.limit, 10) || 200, 1), 500) : null;
  const offset = Math.max(parseInt(q.offset ?? '0', 10) || 0, 0);

  const result = await reconcileWorkforcePeriod({
    from,
    to,
    storeId,
    userId,
    canViewAllPayRates,
    viewerUserId: req.user!.id,
  });

  const total = result.entries.length;
  const entries = rawLimit !== null
    ? result.entries.slice(offset, offset + rawLimit)
    : offset > 0
      ? result.entries.slice(offset)
      : result.entries;

  return res.json({
    data: {
      ...result,
      entries,
      pagination: {
        total,
        limit: rawLimit ?? total,
        offset,
        hasMore: offset + entries.length < total,
      },
    },
  });
});

// ── POST /director/workforce/link-shift ──────────────────────────────────────
// Manually link or unlink a timeclock shift to a rostered shift (audited).
router.post('/workforce/link-shift', requireTimesheets, async (req, res) => {
  await ensureWorkforceSchemaReady();
  const { shiftId, rosterId, reason } = req.body as {
    shiftId?: string;
    rosterId?: string | null;
    reason?: string;
  };
  if (!shiftId) return res.status(400).json({ error: 'shiftId is required.' });

  const [shift] = await db.select().from(staffShiftsTable).where(eq(staffShiftsTable.id, shiftId));
  if (!shift) return res.status(404).json({ error: 'Shift not found.' });

  const payrollMap = await getActivePayrollItemsByShiftIds([shiftId]);
  const payrollInfo = payrollMap.get(shiftId);
  if (payrollInfo?.status === 'finalised') {
    return res.status(409).json({ error: 'Cannot modify a shift that is part of a finalised payroll run.' });
  }

  if (rosterId) {
    const [roster] = await db.select().from(staffRosterTable).where(eq(staffRosterTable.id, rosterId));
    if (!roster) return res.status(404).json({ error: 'Roster shift not found.' });
    if (roster.userId !== shift.userId) {
      return res.status(400).json({ error: 'Shift and roster entry must belong to the same staff member.' });
    }
    const [existingLink] = await db
      .select({ id: staffShiftsTable.id })
      .from(staffShiftsTable)
      .where(eq(staffShiftsTable.rosterId, rosterId));
    if (existingLink && existingLink.id !== shiftId) {
      return res.status(409).json({ error: 'That rostered shift is already linked to another timesheet.' });
    }
  }

  const [updated] = await db
    .update(staffShiftsTable)
    .set({ rosterId: rosterId ?? null, updatedAt: new Date() })
    .where(eq(staffShiftsTable.id, shiftId))
    .returning();

  await recordAuditLog({
    actor: req.user,
    entityType: 'timesheet',
    entityId: shiftId,
    action: rosterId ? 'timesheet_linked_to_roster' : 'timesheet_unlinked_from_roster',
    reason: reason ?? null,
    before: { rosterId: shift.rosterId ?? null },
    after: { rosterId: updated!.rosterId ?? null },
  });

  return res.json({ data: updated });
});

const SENSITIVE_AUDIT_KEYS = new Set([
  'approvedHourlyRateCents',
  'hourlyRateCents',
  'grossPayCents',
  'totalGrossCents',
  'totalNetEstCents',
  'totalTaxEstCents',
  'totalSuperCents',
  'estimatedRosterCostCents',
  'actualLabourCostCents',
]);

function redactAuditPayloadForManager(raw: string | null): string | null {
  if (!raw) return raw;
  try {
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      const cleaned: Record<string, unknown> = {};
      for (const [k, v] of Object.entries(parsed)) {
        if (!SENSITIVE_AUDIT_KEYS.has(k)) cleaned[k] = v;
      }
      return JSON.stringify(cleaned);
    }
  } catch {
    return null;
  }
  return raw;
}

// ── GET /director/workforce/audit-logs ───────────────────────────────────────
router.get('/workforce/audit-logs', requireTimesheets, async (req, res) => {
  await ensureWorkforceSchemaReady();
  const { entityId, entityType, limit } = req.query as Record<string, string | undefined>;
  const canViewPayroll = isDirectorOrMaster(req.user!.role);
  const allowedTypes = canViewPayroll
    ? ['timesheet', 'roster', 'payroll_run']
    : ['timesheet', 'roster'];

  const conditions: any[] = [inArray(auditLogsTable.entityType, allowedTypes)];
  if (entityType && allowedTypes.includes(entityType)) {
    conditions.push(eq(auditLogsTable.entityType, entityType));
  }
  if (entityId) {
    conditions.push(eq(auditLogsTable.entityId, entityId));
  }

  const maxRows = Math.min(Math.max(parseInt(limit ?? '50', 10) || 50, 1), 200);
  const offset = Math.max(parseInt(String(req.query.offset ?? '0'), 10) || 0, 0);
  const rows = await db
    .select()
    .from(auditLogsTable)
    .where(and(...conditions))
    .orderBy(desc(auditLogsTable.createdAt))
    .limit(maxRows)
    .offset(offset);

  const safeRows = canViewPayroll
    ? rows
    : rows.map((row) => ({
        ...row,
        beforeJson: redactAuditPayloadForManager(row.beforeJson),
        afterJson: redactAuditPayloadForManager(row.afterJson),
      }));

  return res.json({ data: safeRows });
});

// ── Payroll Runs (Director / Master only) ────────────────────────────────────

router.get('/payroll-runs', requireDirectorOnly, async (req, res) => {
  await ensureWorkforceSchemaReady();
  const limit = Math.min(Math.max(parseInt(String(req.query.limit ?? '30'), 10) || 30, 1), 100);
  const runs = await listPayrollRuns(limit);
  return res.json({ data: runs });
});

router.post('/payroll-runs/preview', requireDirectorOnly, async (req, res) => {
  await ensureWorkforceSchemaReady();
  const { periodStart, periodEnd, storeId } = req.body as {
    periodStart?: string;
    periodEnd?: string;
    storeId?: string | null;
  };
  if (!periodStart || !periodEnd || !YMD_RE.test(periodStart) || !YMD_RE.test(periodEnd)) {
    return res.status(400).json({ error: 'periodStart and periodEnd must be YYYY-MM-DD.' });
  }
  if (periodEnd < periodStart) {
    return res.status(400).json({ error: 'periodEnd must be on or after periodStart.' });
  }
  const preview = await previewPayrollRun({
    periodStart,
    periodEnd,
    storeId: storeId && storeId !== 'all' ? storeId : null,
  });
  return res.json({ data: preview });
});

router.post('/payroll-runs', requireDirectorOnly, async (req, res) => {
  await ensureWorkforceSchemaReady();
  const { periodStart, periodEnd, storeId, notes } = req.body as {
    periodStart?: string;
    periodEnd?: string;
    storeId?: string | null;
    notes?: string | null;
  };
  if (!periodStart || !periodEnd || !YMD_RE.test(periodStart) || !YMD_RE.test(periodEnd)) {
    return res.status(400).json({ error: 'periodStart and periodEnd must be YYYY-MM-DD.' });
  }
  if (periodEnd < periodStart) {
    return res.status(400).json({ error: 'periodEnd must be on or after periodStart.' });
  }
  try {
    const created = await createPayrollRun({
      periodStart,
      periodEnd,
      storeId: storeId && storeId !== 'all' ? storeId : null,
      notes: notes ?? null,
      actor: req.user!,
    });
    return res.status(201).json({ data: created });
  } catch (err) {
    return handlePayrollError(res, err);
  }
});

router.get('/payroll-runs/:id', requireDirectorOnly, async (req, res) => {
  await ensureWorkforceSchemaReady();
  try {
    const detail = await getPayrollRunDetail(String(req.params.id));
    return res.json({ data: detail });
  } catch (err) {
    return handlePayrollError(res, err);
  }
});

router.post('/payroll-runs/:id/review', requireDirectorOnly, async (req, res) => {
  await ensureWorkforceSchemaReady();
  const { reviewNote } = (req.body ?? {}) as { reviewNote?: string | null };
  try {
    const updated = await reviewPayrollRun({
      runId: String(req.params.id),
      reviewNote: reviewNote ?? null,
      actor: req.user!,
    });
    return res.json({ data: updated });
  } catch (err) {
    return handlePayrollError(res, err);
  }
});

router.post('/payroll-runs/:id/finalise', requireDirectorOnly, async (req, res) => {
  await ensureWorkforceSchemaReady();
  try {
    const updated = await finalisePayrollRun({
      runId: String(req.params.id),
      actor: req.user!,
    });
    return res.json({ data: updated });
  } catch (err) {
    return handlePayrollError(res, err);
  }
});

router.post('/payroll-runs/:id/void', requireDirectorOnly, async (req, res) => {
  await ensureWorkforceSchemaReady();
  const { reason } = (req.body ?? {}) as { reason?: string };
  if (!reason || !reason.trim()) {
    return res.status(400).json({ error: 'A reason is required to void a draft payroll run.' });
  }
  try {
    const updated = await voidPayrollRun({
      runId: String(req.params.id),
      reason: reason.trim(),
      actor: req.user!,
    });
    return res.json({ data: updated });
  } catch (err) {
    return handlePayrollError(res, err);
  }
});

router.get('/payroll-runs/:id/export.csv', requireDirectorOnly, async (req, res) => {
  await ensureWorkforceSchemaReady();
  try {
    const detail = await getPayrollRunDetail(String(req.params.id));
    const csv = buildPayrollRunCsv(detail.run, detail.items);
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="payroll-${detail.run.periodStart}-to-${detail.run.periodEnd}.csv"`,
    );
    return res.send(csv);
  } catch (err) {
    return handlePayrollError(res, err);
  }
});

export default router;
