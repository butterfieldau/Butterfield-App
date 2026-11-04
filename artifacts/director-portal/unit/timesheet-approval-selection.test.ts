import { expect, it } from 'vitest';
import { pendingApprovalPeople, pendingApprovalShifts } from '../../butterfield/lib/timesheetApprovalSelection';

const shifts = [
  { id: 'a', userId: 'alice', name: 'Alice', clockOut: '2026-11-05T06:00:00Z', approvedAt: null },
  { id: 'b', userId: 'alice', name: 'Alice', clockOut: '2026-11-05T07:00:00Z', approvedAt: null },
  { id: 'c', userId: 'bob', name: 'Bob', clockOut: '2026-11-05T08:00:00Z', approvedAt: null },
  { id: 'approved', userId: 'alice', name: 'Alice', clockOut: '2026-11-05T04:00:00Z', approvedAt: '2026-11-05T04:05:00Z' },
  { id: 'active', userId: 'bob', name: 'Bob', clockOut: null, approvedAt: null },
];
it('includes only pending completed shifts in all-person approval', () => {
  expect(pendingApprovalShifts(shifts).map(s => s.id)).toEqual(['a', 'b', 'c']);
});
it('limits a selected-person approval to that person', () => {
  expect(pendingApprovalShifts(shifts, 'alice').map(s => s.id)).toEqual(['a', 'b']);
});
it('builds one bulk action per person without active or approved shifts', () => {
  expect(pendingApprovalPeople(shifts)).toEqual([
    { id: 'alice', name: 'Alice', ids: ['a', 'b'] },
    { id: 'bob', name: 'Bob', ids: ['c'] },
  ]);
});
it('does not invent approvals for an empty period or a missing selected person', () => {
  expect(pendingApprovalPeople([])).toEqual([]);
  expect(pendingApprovalShifts(shifts, 'missing')).toEqual([]);
});
