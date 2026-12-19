import { db, staffShiftsTable } from '@workspace/db';
import { and, asc, eq, inArray, isNotNull, isNull } from 'drizzle-orm';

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
    const approved = await tx.update(staffShiftsTable)
      .set({ approvedAt: new Date(), approvedById: actorId })
      .where(and(
        inArray(staffShiftsTable.id, uniqueIds),
        isNotNull(staffShiftsTable.clockOut),
        isNull(staffShiftsTable.approvedAt),
        selfOnly ? eq(staffShiftsTable.userId, actorId) : undefined,
      )).returning({ id: staffShiftsTable.id });
    return { approvedCount: approved.length, skippedCount: uniqueIds.length - approved.length };
  });
}
