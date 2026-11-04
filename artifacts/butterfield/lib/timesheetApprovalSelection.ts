type ApprovalShift = {
  id: string; userId?: string | null; name?: string | null;
  clockOut?: string | null; approvedAt?: string | null;
};

export function pendingApprovalShifts<T extends ApprovalShift>(shifts: T[], personId = 'all'): T[] {
  return shifts.filter(shift => !!shift.clockOut && !shift.approvedAt &&
    (personId === 'all' || shift.userId === personId));
}

export function pendingApprovalPeople(shifts: ApprovalShift[]) {
  const people = new Map<string, { id: string; name: string; ids: string[] }>();
  for (const shift of pendingApprovalShifts(shifts)) {
    const id = shift.userId ?? '';
    const person = people.get(id) ?? { id, name: shift.name || 'Unknown staff member', ids: [] };
    person.ids.push(shift.id);
    people.set(id, person);
  }
  return [...people.values()].sort((a, b) => a.name.localeCompare(b.name));
}
