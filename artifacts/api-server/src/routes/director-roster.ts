import { Router } from 'express';
import { randomUUID } from 'crypto';
import {
  db,
  staffRosterTable,
  usersTable,
  staffProfilesTable,
  storesTable,
  staffShiftsTable,
} from '@workspace/db';
import { eq, and, gte, lte, desc, inArray } from 'drizzle-orm';
import { requireRole } from '../middlewares/auth.js';
import { requireManagerPermission } from '../middlewares/managerPermission.js';
import { notifyUser } from '../lib/notificationService.js';
import { recordAuditLog } from '../lib/auditLog.js';
import { ensureWorkforceSchemaReady } from '../lib/ensureWorkforceSchemaReady.js';
import {
  getActivePayrollItemsByShiftIds,
  getPrimaryStoreIdForStaff,
} from '../lib/workforceReconciliation.js';

const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

function formatShiftDate(dateStr: string): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(Date.UTC(y!, m! - 1, d!));
  return `${DAYS[dt.getUTCDay()]}, ${dt.getUTCDate()} ${MONTHS[dt.getUTCMonth()]}`;
}

function formatTime12h(time: string): string {
  const [hStr, mStr] = time.split(':');
  const h = parseInt(hStr!, 10);
  const suffix = h >= 12 ? 'PM' : 'AM';
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}:${mStr} ${suffix}`;
}

const router = Router();
router.use(requireRole('director', 'manager', 'master'));

const requireTimesheets = requireManagerPermission('timesheets');

// GET /director/roster?weekStart=YYYY-MM-DD
router.get('/roster', requireTimesheets, async (req, res) => {
  await ensureWorkforceSchemaReady();
  const { weekStart } = req.query as Record<string, string>;

  let shifts;
  if (weekStart && /^\d{4}-\d{2}-\d{2}$/.test(weekStart)) {
    const d = new Date(weekStart);
    const weekEnd = new Date(d);
    weekEnd.setDate(weekEnd.getDate() + 6);
    const endStr = weekEnd.toISOString().slice(0, 10);
    shifts = await db.select({
      id: staffRosterTable.id,
      userId: staffRosterTable.userId,
      storeId: staffRosterTable.storeId,
      date: staffRosterTable.date,
      startTime: staffRosterTable.startTime,
      endTime: staffRosterTable.endTime,
      role: staffRosterTable.role,
      notes: staffRosterTable.notes,
      isConfirmed: staffRosterTable.isConfirmed,
      confirmedAt: staffRosterTable.confirmedAt,
      createdBy: staffRosterTable.createdBy,
      createdAt: staffRosterTable.createdAt,
      updatedAt: staffRosterTable.updatedAt,
    }).from(staffRosterTable)
      .where(and(gte(staffRosterTable.date, weekStart), lte(staffRosterTable.date, endStr)))
      .orderBy(staffRosterTable.date, staffRosterTable.startTime);
  } else {
    shifts = await db.select().from(staffRosterTable)
      .orderBy(desc(staffRosterTable.date), staffRosterTable.startTime)
      .limit(200);
  }

  const userIds = [...new Set(shifts.map(s => s.userId))];
  const storeIds = [...new Set(shifts.map(s => s.storeId).filter((x): x is string => Boolean(x)))];
  const rosterIds = shifts.map(s => s.id);

  const [users, stores, linkedShifts] = await Promise.all([
    userIds.length > 0
      ? db.select({ id: usersTable.id, name: usersTable.name }).from(usersTable).where(inArray(usersTable.id, userIds))
      : Promise.resolve([]),
    storeIds.length > 0
      ? db.select({ id: storesTable.id, name: storesTable.name }).from(storesTable).where(inArray(storesTable.id, storeIds))
      : Promise.resolve([]),
    rosterIds.length > 0
      ? db.select({ id: staffShiftsTable.id, rosterId: staffShiftsTable.rosterId, clockOut: staffShiftsTable.clockOut })
          .from(staffShiftsTable).where(inArray(staffShiftsTable.rosterId, rosterIds))
      : Promise.resolve([]),
  ]);

  const nameMap = Object.fromEntries(users.map(u => [u.id, u.name ?? '']));
  const storeMap = Object.fromEntries(stores.map(st => [st.id, st.name]));
  const linkedMap = new Map(linkedShifts.map(ls => [ls.rosterId!, ls]));

  return res.json({
    data: shifts.map(s => {
      const linked = linkedMap.get(s.id);
      return {
        ...s,
        userName: nameMap[s.userId] ?? null,
        storeName: s.storeId ? (storeMap[s.storeId] ?? null) : null,
        linkedShiftId: linked?.id ?? null,
        linkedShiftActive: linked ? !linked.clockOut : false,
      };
    }),
  });
});

// POST /director/roster
router.post('/roster', requireTimesheets, async (req, res) => {
  await ensureWorkforceSchemaReady();
  const { userId, date, startTime, endTime, role, notes, storeId } = req.body;
  if (!userId || !date || !startTime || !endTime) {
    return res.status(400).json({ error: 'userId, date, startTime, endTime are required.' });
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date))            return res.status(400).json({ error: 'date must be YYYY-MM-DD.' });
  if (!/^\d{2}:\d{2}$/.test(startTime))               return res.status(400).json({ error: 'startTime must be HH:MM.' });
  if (!/^\d{2}:\d{2}$/.test(endTime))                 return res.status(400).json({ error: 'endTime must be HH:MM.' });

  const resolvedStoreId = storeId !== undefined
    ? (storeId || null)
    : await getPrimaryStoreIdForStaff(userId);

  const [shift] = await db.insert(staffRosterTable).values({
    id: randomUUID(),
    userId,
    storeId: resolvedStoreId,
    date,
    startTime,
    endTime,
    role: role ?? 'crew',
    notes: notes ?? null,
    isConfirmed: false,
    createdBy: req.user!.id,
    createdAt: new Date(),
    updatedAt: new Date(),
  }).returning();

  const [user] = await db.select({ name: usersTable.name }).from(usersTable).where(eq(usersTable.id, userId));

  await recordAuditLog({
    actor: req.user,
    entityType: 'roster',
    entityId: shift!.id,
    action: 'roster_created',
    after: { userId, date, startTime, endTime, role: shift!.role, storeId: shift!.storeId },
  }).catch(() => {});

  notifyUser(
    userId,
    'roster_assigned',
    'New Shift Rostered',
    `You've been rostered on ${formatShiftDate(shift!.date)}, from ${formatTime12h(shift!.startTime)} to ${formatTime12h(shift!.endTime)}`,
    { screen: '/(director)/schedule' },
  ).catch(() => {});

  return res.status(201).json({ data: { ...shift, userName: user?.name ?? null } });
});

// POST /director/roster/bulk
router.post('/roster/bulk', requireTimesheets, async (req, res) => {
  await ensureWorkforceSchemaReady();
  const { entries } = req.body as {
    entries?: Array<{ userId: string; date: string; startTime: string; endTime: string; role?: string; notes?: string; storeId?: string | null }>;
  };
  if (!Array.isArray(entries) || entries.length === 0) {
    return res.status(400).json({ error: 'At least one shift entry is required.' });
  }
  if (entries.length > 200) {
    return res.status(400).json({ error: 'A maximum of 200 shifts can be added at once.' });
  }

  for (const entry of entries) {
    if (!entry.userId || !entry.date || !entry.startTime || !entry.endTime) {
      return res.status(400).json({ error: 'Each entry requires userId, date, startTime, and endTime.' });
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(entry.date)) return res.status(400).json({ error: 'date must be YYYY-MM-DD.' });
    if (!/^\d{2}:\d{2}$/.test(entry.startTime))   return res.status(400).json({ error: 'startTime must be HH:MM.' });
    if (!/^\d{2}:\d{2}$/.test(entry.endTime))     return res.status(400).json({ error: 'endTime must be HH:MM.' });
    if (entry.endTime <= entry.startTime)         return res.status(400).json({ error: 'endTime must be after startTime.' });
  }

  const primaryStoreCache = new Map<string, string | null>();
  const now = new Date();
  const rows = [];
  for (const entry of entries) {
    let resolvedStoreId: string | null;
    if (entry.storeId !== undefined) {
      resolvedStoreId = entry.storeId || null;
    } else {
      if (!primaryStoreCache.has(entry.userId)) {
        primaryStoreCache.set(entry.userId, await getPrimaryStoreIdForStaff(entry.userId));
      }
      resolvedStoreId = primaryStoreCache.get(entry.userId) ?? null;
    }
    rows.push({
      id: randomUUID(),
      userId: entry.userId,
      storeId: resolvedStoreId,
      date: entry.date,
      startTime: entry.startTime,
      endTime: entry.endTime,
      role: entry.role ?? 'crew',
      notes: entry.notes ?? null,
      isConfirmed: false,
      createdBy: req.user!.id,
      createdAt: now,
      updatedAt: now,
    });
  }

  const inserted = await db.insert(staffRosterTable).values(rows).returning();

  // Send one summary notification per staff member instead of one per shift.
  const byUser = new Map<string, typeof inserted>();
  for (const s of inserted) {
    const list = byUser.get(s.userId) ?? [];
    list.push(s);
    byUser.set(s.userId, list);
  }
  for (const [uid, userShifts] of byUser.entries()) {
    const sorted = [...userShifts].sort((a, b) => a.date.localeCompare(b.date));
    const body = sorted.length === 1
      ? `You've been rostered on ${formatShiftDate(sorted[0]!.date)}, from ${formatTime12h(sorted[0]!.startTime)} to ${formatTime12h(sorted[0]!.endTime)}`
      : `You've been rostered for ${sorted.length} shifts (${formatShiftDate(sorted[0]!.date)} – ${formatShiftDate(sorted[sorted.length - 1]!.date)})`;
    notifyUser(uid, 'roster_assigned', 'New Shifts Rostered', body, { screen: '/(director)/schedule' }).catch(() => {});
  }

  return res.status(201).json({ data: inserted, count: inserted.length });
});

// PATCH /director/roster/:id
router.patch('/roster/:id', requireTimesheets, async (req, res) => {
  await ensureWorkforceSchemaReady();
  const rosterId = String(req.params.id);
  const { userId, date, startTime, endTime, role, notes, isConfirmed, storeId } = req.body;

  const [before] = await db.select().from(staffRosterTable).where(eq(staffRosterTable.id, rosterId));
  if (!before) return res.status(404).json({ error: 'Shift not found.' });

  const updates: Record<string, any> = { updatedAt: new Date() };
  if (userId    !== undefined) updates.userId    = userId;
  if (storeId   !== undefined) updates.storeId   = storeId || null;
  if (date      !== undefined) updates.date      = date;
  if (startTime !== undefined) updates.startTime = startTime;
  if (endTime   !== undefined) updates.endTime   = endTime;
  if (role      !== undefined) updates.role      = role;
  if (notes     !== undefined) updates.notes     = notes;
  if (isConfirmed !== undefined) {
    updates.isConfirmed = isConfirmed;
    if (isConfirmed) updates.confirmedAt = new Date();
  }

  const [shift] = await db.update(staffRosterTable).set(updates).where(eq(staffRosterTable.id, rosterId)).returning();
  if (!shift) return res.status(404).json({ error: 'Shift not found.' });

  await recordAuditLog({
    actor: req.user,
    entityType: 'roster',
    entityId: rosterId,
    action: 'roster_updated',
    before: { date: before.date, startTime: before.startTime, endTime: before.endTime, role: before.role, storeId: before.storeId, isConfirmed: before.isConfirmed },
    after: { date: shift.date, startTime: shift.startTime, endTime: shift.endTime, role: shift.role, storeId: shift.storeId, isConfirmed: shift.isConfirmed },
  }).catch(() => {});

  const uid = userId ?? shift.userId;
  const [user] = await db.select({ name: usersTable.name }).from(usersTable).where(eq(usersTable.id, uid));

  notifyUser(
    uid,
    'roster_updated',
    'Shift Updated',
    `You've been rostered on ${formatShiftDate(shift.date)}, from ${formatTime12h(shift.startTime)} to ${formatTime12h(shift.endTime)}`,
    { screen: '/(director)/schedule' },
  ).catch(() => {});

  return res.json({ data: { ...shift, userName: user?.name ?? null } });
});

// DELETE /director/roster/:id
router.delete('/roster/:id', requireTimesheets, async (req, res) => {
  await ensureWorkforceSchemaReady();
  const rosterId = String(req.params.id);
  const [existing] = await db.select().from(staffRosterTable).where(eq(staffRosterTable.id, rosterId));
  if (!existing) return res.status(404).json({ error: 'Shift not found.' });

  // Protect historical shifts: if a shift is linked to this roster entry, check if it's in finalised payroll
  const linkedShifts = await db
    .select({ id: staffShiftsTable.id })
    .from(staffShiftsTable)
    .where(eq(staffShiftsTable.rosterId, rosterId));

  if (linkedShifts.length > 0) {
    const payrollMap = await getActivePayrollItemsByShiftIds(linkedShifts.map(s => s.id));
    for (const s of linkedShifts) {
      const p = payrollMap.get(s.id);
      if (p?.status === 'finalised') {
        return res.status(409).json({
          error: 'Cannot delete a rostered shift linked to a finalised payroll run.',
        });
      }
    }
    // Unlink historical clock record cleanly so the shift itself is preserved intact
    await db
      .update(staffShiftsTable)
      .set({ rosterId: null, updatedAt: new Date() })
      .where(eq(staffShiftsTable.rosterId, rosterId));
  }

  await db.delete(staffRosterTable).where(eq(staffRosterTable.id, rosterId));

  await recordAuditLog({
    actor: req.user,
    entityType: 'roster',
    entityId: rosterId,
    action: 'roster_deleted',
    before: { userId: existing.userId, date: existing.date, startTime: existing.startTime, endTime: existing.endTime, storeId: existing.storeId },
  }).catch(() => {});

  return res.json({ success: true });
});

// GET /director/roster/staff — list staff available to roster
router.get('/roster/staff', requireTimesheets, async (req, res) => {
  const staffRows = await db.select({
    id: usersTable.id,
    name: usersTable.name,
    email: usersTable.email,
    position: staffProfilesTable.position,
  }).from(staffProfilesTable)
    .leftJoin(usersTable, eq(staffProfilesTable.userId, usersTable.id));

  return res.json({
    data: staffRows.map(s => ({
      id: s.id,
      name: s.name,
      email: s.email,
      position: s.position,
    })),
  });
});

export default router;
