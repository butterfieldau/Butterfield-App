import { auditLogsTable, db, staffShiftsTable, usersTable } from '@workspace/db';
import { and, asc, eq, inArray, isNotNull, isNull } from 'drizzle-orm';
import { randomUUID } from 'crypto';

export class TimesheetApprovalError extends Error {
  constructor(readonly status: number, message: string) { super(message); }
}

export async function approveTimesheetBatch(ids: string[], actorId: string, selfOnly: boolean) {
  const uniqueIds = [...new Set(ids)];
  return db.transaction(async tx => {
    // Lock in a stable order, so concurrent approvals do not change existing
    // approval attribution or race against timesheet edits.
    const rows = await tx.select({ id: staffShiftsTable.id, userId: staffShiftsTable.userId })
      .from(staffShiftsTable).where(inArray(staffShiftsTable.id, uniqueIds))
      .orderBy(asc(staffShiftsTable.id)).for('update');
    if (rows.length !== uniqueIds.length) {
      throw new TimesheetApprovalError(404, 'Some timesheets no longer exist. Refresh and try again.');
    }
    if (selfOnly && rows.some(row => row.userId !== actorId)) {
      throw new TimesheetApprovalError(403, 'You can only approve your own timesheets.');
    }
    const approvedAt = new Date();
    const approved = await tx.update(staffShiftsTable)
      .set({ approvedAt, approvedById: actorId })
      .where(and(
        inArray(staffShiftsTable.id, uniqueIds),
        isNotNull(staffShiftsTable.clockOut),
        isNull(staffShiftsTable.approvedAt),
        selfOnly ? eq(staffShiftsTable.userId, actorId) : undefined,
      )).returning({ id: staffShiftsTable.id });
    if (approved.length > 0) {
      const [actor] = await tx.select({ name: usersTable.name, role: usersTable.role })
        .from(usersTable).where(eq(usersTable.id, actorId));
      await tx.insert(auditLogsTable).values(approved.map(({ id }) => ({
        id: randomUUID(),
        actorUserId: actorId,
        actorName: actor?.name ?? null,
        actorRole: actor?.role ?? null,
        entityType: 'staff_shift',
        entityId: id,
        action: 'timesheet_approved',
        beforeJson: JSON.stringify({ approvedAt: null, approvedById: null }),
        afterJson: JSON.stringify({ approvedAt: approvedAt.toISOString(), approvedById: actorId }),
        metadataJson: JSON.stringify({ source: 'bulk_timesheet_approval' }),
      })));
    }
    return { approvedCount: approved.length, skippedCount: uniqueIds.length - approved.length };
  });
}
