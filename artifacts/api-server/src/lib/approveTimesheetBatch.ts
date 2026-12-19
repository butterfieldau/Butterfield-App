import { db, staffShiftsTable, staffProfilesTable } from '@workspace/db';
import { and, asc, eq, inArray, isNotNull, isNull } from 'drizzle-orm';
import type { AuthUser } from '../middlewares/auth.js';
import { recordAuditLog } from './auditLog.js';

export class TimesheetApprovalError extends Error {
  constructor(readonly status: number, message: string) { super(message); }
}

export async function approveTimesheetBatch(
  ids: string[],
  actorId: string,
  selfOnly: boolean,
  actor?: AuthUser | null,
) {
  const uniqueIds = [...new Set(ids)];
  const now = new Date();

  const { approvedRows, skippedCount } = await db.transaction(async tx => {
    // Lock in a stable order, so concurrent approvals do not change existing
    // approval attribution or race against timesheet edits.
    const rows = await tx.select({
      id: staffShiftsTable.id,
      userId: staffShiftsTable.userId,
      clockIn: staffShiftsTable.clockIn,
      clockOut: staffShiftsTable.clockOut,
      hoursWorked: staffShiftsTable.hoursWorked,
      unpaidBreakMins: staffShiftsTable.unpaidBreakMins,
      approvedAt: staffShiftsTable.approvedAt,
      approvedHourlyRateCents: staffShiftsTable.approvedHourlyRateCents,
    })
      .from(staffShiftsTable).where(inArray(staffShiftsTable.id, uniqueIds))
      .orderBy(asc(staffShiftsTable.id)).for('update');
    if (rows.length !== uniqueIds.length) {
      throw new TimesheetApprovalError(404, 'Some timesheets no longer exist. Refresh and try again.');
    }
    if (selfOnly && rows.some(row => row.userId !== actorId)) {
      throw new TimesheetApprovalError(403, 'You can only approve your own timesheets.');
    }

    const approved = await tx.update(staffShiftsTable)
      .set({ approvedAt: now, approvedById: actorId })
      .where(and(
        inArray(staffShiftsTable.id, uniqueIds),
        isNotNull(staffShiftsTable.clockOut),
        isNull(staffShiftsTable.approvedAt),
        selfOnly ? eq(staffShiftsTable.userId, actorId) : undefined,
      )).returning({
        id: staffShiftsTable.id,
        userId: staffShiftsTable.userId,
        approvedAt: staffShiftsTable.approvedAt,
        approvedById: staffShiftsTable.approvedById,
      });

    // Snapshot hourly rates onto newly approved shifts that do not already have one
    if (approved.length > 0 && staffProfilesTable) {
      const targetUserIds = [...new Set(approved.map(a => a.userId).filter(Boolean))];
      if (targetUserIds.length > 0) {
        const profiles = await tx.select({
          userId: staffProfilesTable.userId,
          hourlyRateCents: staffProfilesTable.hourlyRateCents,
        }).from(staffProfilesTable).where(inArray(staffProfilesTable.userId, targetUserIds));
        const rateByUser = new Map(profiles.map(p => [p.userId, p.hourlyRateCents]));
        for (const item of approved) {
          const rate = rateByUser.get(item.userId);
          if (typeof rate === 'number') {
            await tx.update(staffShiftsTable)
              .set({ approvedHourlyRateCents: rate })
              .where(and(
                eq(staffShiftsTable.id, item.id),
                isNull(staffShiftsTable.approvedHourlyRateCents),
              ));
          }
        }
      }
    }

    const beforeById = new Map(rows.map(r => [r.id, r]));
    return {
      approvedRows: approved.map(a => ({ before: beforeById.get(a.id), after: a })),
      skippedCount: uniqueIds.length - approved.length,
    };
  });

  // Record audit trail for every approved timesheet
  const auditActor: AuthUser = actor ?? {
    id: actorId,
    name: 'Director',
    email: '',
    role: 'director',
  };
  for (const { before, after } of approvedRows) {
    await recordAuditLog({
      actor: auditActor,
      entityType: 'timesheet',
      entityId: after.id,
      action: 'timesheet_approved',
      before: before ? { approvedAt: before.approvedAt ?? null, hoursWorked: before.hoursWorked ?? null } : null,
      after: { approvedAt: after.approvedAt ?? now, approvedById: actorId },
      metadata: { batchSize: uniqueIds.length },
    }).catch(() => {});
  }

  return { approvedCount: approvedRows.length, skippedCount };
}
