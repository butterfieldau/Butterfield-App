import { beforeEach, describe, expect, it, vi } from 'vitest';
const fixture = vi.hoisted(() => ({
  rows: [{ id: 'one', userId: 'staff-a' }],
  approved: [{ id: 'one', userId: 'staff-a' }],
  ids: vi.fn(), lock: vi.fn(), set: vi.fn(), predicate: vi.fn(), audit: vi.fn(),
}));
vi.mock('@workspace/db', () => ({
  staffShiftsTable: {
    id: 'id',
    userId: 'user',
    clockIn: 'in',
    clockOut: 'out',
    hoursWorked: 'hours',
    unpaidBreakMins: 'break',
    approvedAt: 'approval',
    approvedById: 'approved_by',
    approvedHourlyRateCents: 'rate',
  },
  staffProfilesTable: null,
  db: { transaction: async (work: any) => work({
    select: () => ({ from: () => ({ where: (predicate: unknown) => {
      fixture.ids(predicate);
      return { orderBy: () => ({ for: async (lock: string) => {
        fixture.lock(lock); return fixture.rows;
      } }) };
    } }) }),
    update: () => ({ set: (values: unknown) => {
      fixture.set(values);
      return { where: (predicate: unknown) => {
        fixture.predicate(predicate);
        return { returning: async () => fixture.approved };
      } };
    } }),
  }) },
}));
vi.mock('../lib/auditLog.js', () => ({
  recordAuditLog: (...args: unknown[]) => {
    fixture.audit(...args);
    return Promise.resolve();
  },
}));
vi.mock('drizzle-orm', () => ({
  and: (...values: unknown[]) => values,
  inArray: (column: unknown, values: unknown[]) => ['in', column, values],
  asc: (column: unknown) => ['asc', column],
  eq: (column: unknown, value: unknown) => ['eq', column, value],
  isNull: (column: unknown) => ['null', column],
  isNotNull: (column: unknown) => ['not-null', column],
}));
import { approveTimesheetBatch } from '../lib/approveTimesheetBatch.js';
import { ApproveDirectorTimesheetsBody } from '@workspace/api-zod';

beforeEach(() => {
  vi.clearAllMocks();
  fixture.rows = [{ id: 'one', userId: 'staff-a' }];
  fixture.approved = [{ id: 'one', userId: 'staff-a' }];
});
describe('bulk timesheet approval', () => {
  it('approves the explicit snapshot with server-owned approval attribution, without editing pay or hours', async () => {
    expect(await approveTimesheetBatch(['one'], 'director', false)).toEqual({ approvedCount: 1, skippedCount: 0 });
    expect(fixture.set).toHaveBeenCalledWith({ approvedAt: expect.any(Date), approvedById: 'director' });
    expect(fixture.lock).toHaveBeenCalledWith('update');
    expect(fixture.predicate.mock.calls[0][0]).toContainEqual(['null', 'approval']);
    expect(fixture.predicate.mock.calls[0][0]).toContainEqual(['not-null', 'out']);
    expect(fixture.predicate.mock.calls[0][0]).toContainEqual(['in', 'id', ['one']]);
    expect(fixture.audit).toHaveBeenCalledWith(expect.objectContaining({
      entityType: 'timesheet',
      entityId: 'one',
      action: 'timesheet_approved',
    }));
  });
  it('deduplicates ids and safely skips previously approved or active shifts', async () => {
    fixture.approved = [];
    expect(await approveTimesheetBatch(['one', 'one'], 'director', false)).toEqual({ approvedCount: 0, skippedCount: 1 });
    expect(fixture.ids).toHaveBeenCalledWith(['in', 'id', ['one']]);
    expect(fixture.audit).not.toHaveBeenCalled();
  });
  it('rejects a mixed self-only request before approving anyone', async () => {
    fixture.rows = [{ id: 'one', userId: 'staff-a' }, { id: 'two', userId: 'staff-b' }];
    await expect(approveTimesheetBatch(['one', 'two'], 'staff-a', true)).rejects.toMatchObject({ status: 403 });
    expect(fixture.set).not.toHaveBeenCalled();
  });
  it('preserves self-only manager scope on the actual update', async () => {
    await approveTimesheetBatch(['one'], 'staff-a', true);
    expect(fixture.predicate.mock.calls[0][0]).toContainEqual(['eq', 'user', 'staff-a']);
  });
  it('rejects missing records without a partial approval', async () => {
    await expect(approveTimesheetBatch(['one', 'missing'], 'director', false)).rejects.toMatchObject({ status: 404 });
    expect(fixture.set).not.toHaveBeenCalled();
  });
  it('validates the public request contract', () => {
    expect(ApproveDirectorTimesheetsBody.safeParse({ ids: [] }).success).toBe(false);
    expect(ApproveDirectorTimesheetsBody.safeParse({ ids: [''] }).success).toBe(false);
    expect(ApproveDirectorTimesheetsBody.safeParse({ ids: [1] }).success).toBe(false);
    expect(ApproveDirectorTimesheetsBody.safeParse({ ids: ['one', 'two'] }).success).toBe(true);
  });
});
