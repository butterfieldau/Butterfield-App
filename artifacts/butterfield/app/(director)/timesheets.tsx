import { Feather } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import React, { useMemo, useState, type ComponentProps } from 'react';
import { router, useLocalSearchParams } from 'expo-router';
import {
  ActivityIndicator, Alert, FlatList, KeyboardAvoidingView,
  Modal, Platform, Pressable, RefreshControl, ScrollView,
  StyleSheet, Text, useWindowDimensions, View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRefreshControl } from '@/hooks/useRefreshControl';
import { useQuery, useQueryClient, useMutation } from '@tanstack/react-query';
import { api, type DirectorShift, type RosterShift } from '@/lib/api';
import { DirectorStandaloneScreen } from '@/components/DirectorStandaloneScreen';
import { useAuth } from '@/context/AuthContext';
import BulkTimesheetApprovalActions from '@/components/director/BulkTimesheetApprovalActions';
import InlineCalendarPicker from '@/components/InlineCalendarPicker';
import TimeWheelPicker from '@/components/TimeWheelPicker';
import { BG, CARD, BLUE, NAVY, TEXT, MUTED, BORDER, GREEN, AMBER, RED, PURPLE, PINK, TEAL, ROSE, GOLD, GLASS_BG, GLASS_BORDER } from '@/components/director/directorColors';

// ── Palette ───────────────────────────────────────────────────────────────────
const INDIGO     = '#4F46E5';
const GLASS_BDR  = 'rgba(255,255,255,0.9)';
type FeatherName = ComponentProps<typeof Feather>['name'];

// ── Helpers ───────────────────────────────────────────────────────────────────
const MONTH_NAMES   = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
const MONTH_FULL    = ['January','February','March','April','May','June','July','August','September','October','November','December'];
const DAY_FULL      = ['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'];

function toDateKey(iso: string) {
  return new Date(iso).toLocaleDateString('en-CA', { timeZone: 'Australia/Sydney' });
}
function fmtSectionHeader(iso: string) {
  return new Date(iso).toLocaleDateString('en-AU', { timeZone: 'Australia/Sydney', day: 'numeric', month: 'long', year: 'numeric' });
}
function fmtDateRow(d: Date): string {
  return d.toLocaleDateString('en-AU', {
    timeZone: 'Australia/Sydney',
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  });
}
function fmtTimeShort(iso: string): string {
  return new Date(iso).toLocaleTimeString('en-AU', {
    timeZone: 'Australia/Sydney',
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  });
}
function fmtTime(iso: string) {
  return new Date(iso).toLocaleTimeString('en-AU', {
    timeZone: 'Australia/Sydney',
    hour: 'numeric',
    minute: '2-digit',
    second: '2-digit',
    hour12: true,
  });
}
function parseHoursWorked(raw: string | null | undefined): number {
  if (!raw) return 0;
  const legacyMatch = raw.match(/^(\d+)h\s*(\d+)m$/);
  if (legacyMatch) return parseInt(legacyMatch[1]) + parseInt(legacyMatch[2]) / 60;
  const hOnly = raw.match(/^(\d+)h$/);
  if (hOnly) return parseInt(hOnly[1]);
  const mOnly = raw.match(/^(\d+)m$/);
  if (mOnly) return parseInt(mOnly[1]) / 60;
  const decimal = parseFloat(raw);
  return isNaN(decimal) ? 0 : decimal;
}
function formatHours(hrs: number): string {
  const h = Math.floor(hrs);
  const m = Math.round((hrs - h) * 60);
  if (h === 0 && m === 0) return '0m';
  if (h === 0) return `${m}m`;
  if (m === 0) return `${h}h`;
  return `${h}h ${m}m`;
}
function formatDate(d: Date): string {
  return d.toLocaleDateString('en-AU', { timeZone: 'Australia/Sydney', day: 'numeric', month: 'short' });
}
function initials(name: string) {
  return name.split(' ').map(n => n[0]).join('').toUpperCase().slice(0, 2);
}
function capitalize(s: string) {
  return s ? s.charAt(0).toUpperCase() + s.slice(1) : '';
}
function fmtAUD(cents: number) {
  return `$${(cents / 100).toLocaleString('en-AU', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}
function calcPay(s: DirectorShift): number | null {
  if (!s.clockOut || !s.hourlyRateCents) return null;
  return Math.round(parseHoursWorked(s.hoursWorked) * s.hourlyRateCents);
}
function isoToHHMM(iso: string): string {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Australia/Sydney',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(new Date(iso));
  const hour = parts.find(part => part.type === 'hour')?.value ?? '00';
  const minute = parts.find(part => part.type === 'minute')?.value ?? '00';
  return `${hour}:${minute}`;
}
function getErrorMessage(error: unknown, fallback: string): string {
  if (error instanceof Error && error.message) return error.message;
  if (typeof error === 'object' && error && 'message' in error &&
      typeof (error as { message?: unknown }).message === 'string') {
    return (error as { message: string }).message;
  }
  return fallback;
}

// ── Date range helpers ────────────────────────────────────────────────────────
type WeekRangeKey = 'w0' | 'w1' | 'w2' | 'w3' | 'custom';

function getMondayOfWeek(weeksAgo: number): Date {
  const today = new Date().toLocaleDateString('en-CA', { timeZone: 'Australia/Sydney' });
  const d = new Date(`${today}T00:00:00.000Z`);
  const day = (d.getUTCDay() + 6) % 7; // Mon=0 … Sun=6
  d.setUTCDate(d.getUTCDate() - day - weeksAgo * 7);
  return d;
}
function getMondayAtOffset(weekOffset: number): Date {
  const d = getMondayOfWeek(0);
  d.setUTCDate(d.getUTCDate() + weekOffset * 7);
  return d;
}
function getWeekOffsetFromStart(weekStart: string): number | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(weekStart)) return null;
  const target = new Date(`${weekStart}T00:00:00.000Z`);
  const base = getMondayOfWeek(0);
  const dow = target.getUTCDay();
  target.setUTCDate(target.getUTCDate() - (dow === 0 ? 6 : dow - 1));
  return Math.round((target.getTime() - base.getTime()) / (7 * 24 * 60 * 60 * 1000));
}
function getWeekOffsetForDate(date: Date): number {
  const dateKey = date.toLocaleDateString('en-CA', { timeZone: 'Australia/Sydney' });
  const start = new Date(`${dateKey}T00:00:00.000Z`);
  const day = start.getUTCDay();
  start.setUTCDate(start.getUTCDate() - (day === 0 ? 6 : day - 1));
  return getWeekOffsetFromStart(start.toISOString().slice(0, 10)) ?? 0;
}
function getSundayOfWeek(weeksAgo: number): Date {
  const mon = getMondayOfWeek(weeksAgo);
  const sun = new Date(mon);
  sun.setUTCDate(mon.getUTCDate() + 6);
  sun.setUTCHours(23, 59, 59, 999);
  return sun;
}
function fmtShortDate(d: Date): string {
  return d.toLocaleDateString('en-AU', { timeZone: 'Australia/Sydney', day: 'numeric', month: 'short' });
}
function fmtWeekRange(weeksAgo: number): string {
  const mon = getMondayOfWeek(weeksAgo);
  const sun = new Date(getMondayOfWeek(weeksAgo));
  sun.setUTCDate(sun.getUTCDate() + 6);
  return `${fmtShortDate(mon)} – ${fmtShortDate(sun)}`;
}

// ── Payroll summary ───────────────────────────────────────────────────────────
type StaffPaySummary = {
  userId: string; name: string; position: string;
  approvedShifts: number; pendingShifts: number;
  totalHours: number; totalPayCents: number; hasRate: boolean;
};
function buildPayrollSummary(shifts: DirectorShift[]): StaffPaySummary[] {
  const map = new Map<string, StaffPaySummary>();
  for (const s of shifts) {
    if (!s.clockOut || !s.userId) continue;
    if (!map.has(s.userId)) {
      map.set(s.userId, { userId: s.userId, name: s.name ?? 'Unknown',
        position: s.position ?? 'Staff', approvedShifts: 0, pendingShifts: 0,
        totalHours: 0, totalPayCents: 0, hasRate: false });
    }
    const entry = map.get(s.userId)!;
    entry.totalHours += parseHoursWorked(s.hoursWorked);
    const pay = calcPay(s);
    if (s.hourlyRateCents) entry.hasRate = true;
    if (pay != null) entry.totalPayCents += pay;
    if (s.approvedAt) entry.approvedShifts++; else entry.pendingShifts++;
  }
  return Array.from(map.values()).sort((a, b) => a.name.localeCompare(b.name));
}

// ── PDF export ────────────────────────────────────────────────────────────────
function buildTimesheetHtml(shifts: DirectorShift[], from: Date, to: Date): string {
  const rows = shifts.map(s => {
    const hrs = parseHoursWorked(s.hoursWorked);
    const pay = calcPay(s);
    const dateStr = new Date(s.clockIn).toLocaleDateString('en-AU', { timeZone: 'Australia/Sydney', weekday:'short', day:'numeric', month:'short' });
    return `<tr>
      <td>${s.name ?? ''}</td><td>${dateStr}</td>
      <td>${fmtTime(s.clockIn)}</td>
      <td>${s.clockOut ? fmtTime(s.clockOut) : '—'}</td>
      <td>${s.unpaidBreakMins ? `${s.unpaidBreakMins}m` : '—'}</td>
      <td>${formatHours(hrs)}</td>
      <td>${pay != null ? fmtAUD(pay) : '—'}</td>
    </tr>`;
  }).join('');
  const totalHrs = shifts.reduce((a, s) => a + parseHoursWorked(s.hoursWorked), 0);
  const totalPay = shifts.reduce((a, s) => { const p = calcPay(s); return a + (p ?? 0); }, 0);
  return `<!DOCTYPE html><html><head><meta charset="utf-8">
  <style>
    body { font-family: -apple-system, sans-serif; margin: 40px; color: #1C1C1E; }
    h1 { color: #1A2B4A; font-size: 24px; margin-bottom: 4px; }
    .sub { color: #8E8E93; font-size: 14px; margin-bottom: 24px; }
    table { width: 100%; border-collapse: collapse; font-size: 13px; }
    th { background: #1A2B4A; color: white; padding: 10px 12px; text-align: left; font-size: 11px; letter-spacing: 0.5px; }
    td { padding: 10px 12px; border-bottom: 1px solid #E5E7EB; }
    tr:nth-child(even) { background: #F9FAFB; }
    .total { background: #1C1C1E; color: white; font-weight: bold; }
    .total td { color: white; }
    .footer { margin-top: 32px; color: #8E8E93; font-size: 12px; }
  </style></head><body>
  <h1>Butterfield Cookies</h1>
  <div class="sub">Timesheet: ${formatDate(from)} – ${formatDate(to)}</div>
  <table><thead><tr>
    <th>STAFF</th><th>DATE</th><th>CLOCK IN</th><th>CLOCK OUT</th>
    <th>BREAK</th><th>HOURS WORKED</th><th>OWING</th>
  </tr></thead><tbody>
    ${rows}
    <tr class="total"><td colspan="5">TOTAL</td><td>${formatHours(totalHrs)}</td><td>${fmtAUD(totalPay)}</td></tr>
  </tbody></table>
  <div class="footer">Generated ${new Date().toLocaleDateString('en-AU', { day:'numeric', month:'long', year:'numeric' })} · Butterfield Cookies Pty Ltd</div>
  </body></html>`;
}

// ── Individual Pay Slip PDF ───────────────────────────────────────────────────
function buildPaySlipHtml(summary: StaffPaySummary, shifts: DirectorShift[], from: Date, to: Date): string {
  const staffShifts = shifts.filter(s => s.userId === summary.userId && s.clockOut);
  const rows = staffShifts.map(s => {
    const hrs = parseHoursWorked(s.hoursWorked);
    const pay = calcPay(s);
    const dateStr = new Date(s.clockIn).toLocaleDateString('en-AU', { timeZone: 'Australia/Sydney', weekday: 'short', day: 'numeric', month: 'short' });
    return `<tr>
      <td>${dateStr}</td>
      <td>${fmtTime(s.clockIn)}</td>
      <td>${s.clockOut ? fmtTime(s.clockOut) : '—'}</td>
      <td>${s.unpaidBreakMins ? `${s.unpaidBreakMins}m` : '—'}</td>
      <td>${formatHours(hrs)}</td>
      <td>${pay != null ? fmtAUD(pay) : '—'}</td>
      <td style="color:${s.approvedAt ? '#16a34a' : '#d97706'}">${s.approvedAt ? 'Approved' : 'Pending'}</td>
    </tr>`;
  }).join('');
  const rateCents = staffShifts[0]?.hourlyRateCents;
  const rateStr = rateCents ? `$${(rateCents / 100).toFixed(2)}/hr` : 'Rate not set';
  const taxEst = Math.round(summary.totalPayCents * 0.2);
  const net = summary.totalPayCents - taxEst;
  const superAmt = Math.round(summary.totalPayCents * 0.11);
  return `<!DOCTYPE html><html><head><meta charset="utf-8">
  <style>
    *{box-sizing:border-box}body{font-family:-apple-system,Helvetica,sans-serif;margin:0;padding:40px;color:#1C1C1E;background:#fff}
    .hdr{background:#1A2B4A;color:#fff;padding:28px 32px;border-radius:12px;margin-bottom:24px}
    .hdr h1{font-size:22px;margin:0 0 4px}.hdr .sub{font-size:14px;opacity:.7}.hdr .period{font-size:13px;opacity:.6;margin-top:10px}
    .emp{display:flex;gap:28px;background:#F9FAFB;border-radius:10px;padding:16px 20px;margin-bottom:20px;border:1px solid #E5E7EB}
    .emp-field label{font-size:10px;font-weight:700;color:#8E8E93;letter-spacing:.6px;text-transform:uppercase}
    .emp-field .val{font-size:15px;font-weight:600;margin-top:2px}
    h3{font-size:12px;font-weight:700;letter-spacing:.6px;color:#8E8E93;text-transform:uppercase;margin:18px 0 8px}
    table{width:100%;border-collapse:collapse;font-size:13px}
    th{background:#1A2B4A;color:#fff;padding:9px 12px;text-align:left;font-size:11px;letter-spacing:.5px}
    td{padding:9px 12px;border-bottom:1px solid #F3F4F6}tr:nth-child(even) td{background:#F9FAFB}
    .totals{display:grid;grid-template-columns:1fr 1fr;gap:10px;margin-top:20px}
    .tc{background:#F9FAFB;border:1px solid #E5E7EB;border-radius:10px;padding:14px 18px}
    .tc label{font-size:10px;font-weight:700;letter-spacing:.6px;color:#8E8E93;text-transform:uppercase}
    .tc .amt{font-size:20px;font-weight:800;margin-top:4px}
    .net{background:#1A2B4A;color:#fff}.net label{opacity:.6}
    .note{background:#EFF6FF;border:1px solid #BFDBFE;border-radius:8px;padding:10px 14px;margin-top:16px;font-size:12px;color:#1e40af}
    .footer{margin-top:28px;padding-top:16px;border-top:1px solid #E5E7EB;color:#8E8E93;font-size:11px;line-height:1.6}
  </style></head><body>
  <div class="hdr">
    <h1>Pay Slip — ${summary.name}</h1>
    <div class="sub">Butterfield Cookies Pty Ltd · ABN 24 680 761 166</div>
    <div class="period">Pay Period: ${formatDate(from)} – ${formatDate(to)}</div>
  </div>
  <div class="emp">
    <div class="emp-field"><label>Position</label><div class="val">${capitalize(summary.position)}</div></div>
    <div class="emp-field"><label>Pay Rate</label><div class="val">${rateStr}</div></div>
    <div class="emp-field"><label>Total Shifts</label><div class="val">${summary.approvedShifts + summary.pendingShifts}</div></div>
    <div class="emp-field"><label>Total Hours</label><div class="val">${summary.totalHours.toFixed(1)}h</div></div>
  </div>
  <h3>Shift Breakdown</h3>
  <table><thead><tr>
    <th>DATE</th><th>CLOCK IN</th><th>CLOCK OUT</th><th>BREAK</th><th>HOURS</th><th>AMOUNT</th><th>STATUS</th>
  </tr></thead><tbody>${rows.length ? rows : '<tr><td colspan="7" style="color:#8E8E93;text-align:center;padding:20px">No completed shifts in this period</td></tr>'}</tbody></table>
  <div class="totals">
    <div class="tc"><label>Gross Pay</label><div class="amt" style="color:#1C1C1E">${summary.hasRate ? fmtAUD(summary.totalPayCents) : '—'}</div></div>
    <div class="tc"><label>Est. Tax (20%)</label><div class="amt" style="color:#ef4444">${summary.hasRate ? fmtAUD(taxEst) : '—'}</div></div>
    <div class="tc"><label>Superannuation (11%)</label><div class="amt" style="color:#3b82f6">${summary.hasRate ? fmtAUD(superAmt) : '—'}</div></div>
    <div class="tc net"><label>Net Pay (Est.)</label><div class="amt" style="color:#34c759">${summary.hasRate ? fmtAUD(net) : '—'}</div></div>
  </div>
  <div class="note">Tax deductions are estimates only. Actual withholding depends on individual tax declarations and ATO rates. Verify against your payroll system before payment.</div>
  <div class="footer">
    <strong>Butterfield Cookies Pty Ltd</strong><br>
    BSB: 067 873 · Account: 1465 8181 · ABN: 24 680 761 166<br>
    Generated ${new Date().toLocaleDateString('en-AU', { day:'numeric', month:'long', year:'numeric' })} — Computer-generated document.
  </div>
  </body></html>`;
}

// ── Tab Bar ───────────────────────────────────────────────────────────────────
type TimesheetTab = 'roster' | 'timesheets' | 'payrun';

function TimesheetTabBar({ active, onChange }: { active: TimesheetTab; onChange: (t: TimesheetTab) => void }) {
  const tabs: Array<{ key: TimesheetTab; label: string; icon: string }> = [
    { key: 'roster',     label: 'Rosters',    icon: 'calendar' },
    { key: 'timesheets', label: 'Timesheets', icon: 'check-square' },
    { key: 'payrun',     label: 'Payroll',    icon: 'dollar-sign' },
  ];
  return (
    <View style={tb.bar}>
      {tabs.map(t => {
        const isActive = active === t.key;
        return (
          <Pressable key={t.key} onPress={() => { onChange(t.key); Haptics.selectionAsync(); }}
            style={[tb.tab, isActive && tb.tabActive]}>
            <Feather name={t.icon as ComponentProps<typeof Feather>['name']} size={14}
              color={isActive ? '#fff' : MUTED} />
            <Text style={[tb.tabText, { color: isActive ? '#fff' : MUTED }]}>{t.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}
const tb = StyleSheet.create({
  bar:      { flexDirection: 'row', gap: 7, paddingHorizontal: 16, paddingVertical: 10, backgroundColor: CARD, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: BORDER },
  tab:      { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 5, paddingVertical: 8, borderRadius: 12, borderWidth: 1, borderColor: BORDER, backgroundColor: CARD },
  tabActive:{ backgroundColor: TEXT, borderColor: TEXT },
  tabText:  { fontSize: 11, fontWeight: '600' },
});

// ── Roster Tab ────────────────────────────────────────────────────────────────
function RosterTab({ onAddShift, onEditShift, focusDate, weekOffset, onWeekOffsetChange, focusStaffId, profileRates, rosterEstimatesByUser }: {
  onAddShift: () => void;
  onEditShift: (shift: RosterShift) => void;
  focusDate?: Date | null;
  weekOffset: number;
  onWeekOffsetChange: (weekOffset: number) => void;
  focusStaffId?: string | null;
  profileRates: Map<string, number>;
  rosterEstimatesByUser?: Record<string, number | null>;
}) {
  const qc = useQueryClient();
  const [selectedDayIdx, setSelectedDayIdx] = useState(() => {
    const today = new Date().toLocaleDateString('en-CA', { timeZone: 'Australia/Sydney' });
    const day = new Date(`${today}T00:00:00.000Z`).getUTCDay(); // 0=Sun
    return (day + 6) % 7; // Mon=0 … Sun=6
  });
  const [confirmRemoveId, setConfirmRemoveId] = useState<string | null>(null);
  const [removeError, setRemoveError] = useState<string | null>(null);

  const deleteRosterMutation = useMutation({
    mutationFn: (id: string) => api.director.rosterDelete(id),
    onSuccess: async () => {
      setConfirmRemoveId(null);
      setRemoveError(null);
      await qc.invalidateQueries({ queryKey: ['director-roster'] });
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    },
    onError: (e: unknown) => {
      setRemoveError(getErrorMessage(e, 'Could not remove shift.'));
    },
  });

  // When a new roster shift is added for a specific date, jump straight to that week and day.
  React.useEffect(() => {
    if (!focusDate) return;
    const baseMon = getMondayOfWeek(0);
    const focusDateKey = focusDate.toLocaleDateString('en-CA', { timeZone: 'Australia/Sydney' });
    const targetMon = new Date(`${focusDateKey}T00:00:00.000Z`);
    const dow = targetMon.getUTCDay();
    targetMon.setUTCDate(targetMon.getUTCDate() - (dow === 0 ? 6 : dow - 1));
    const diffWeeks = Math.round((targetMon.getTime() - baseMon.getTime()) / (7 * 24 * 60 * 60 * 1000));
    onWeekOffsetChange(diffWeeks);
    setSelectedDayIdx((new Date(`${focusDateKey}T00:00:00.000Z`).getUTCDay() + 6) % 7);
  }, [focusDate, onWeekOffsetChange]);

  const weekStart = useMemo(() => {
    return getMondayAtOffset(weekOffset);
  }, [weekOffset]);

  const weekStartStr = useMemo(() => weekStart.toISOString().slice(0, 10), [weekStart]);

  const weekEnd = useMemo(() => { const d = new Date(weekStart); d.setUTCDate(d.getUTCDate() + 6); return d; }, [weekStart]);

  const { data: rosterData, isLoading: rosterLoading, refetch: refetchRoster } = useQuery({
    queryKey: ['director-roster', weekStartStr],
    queryFn: () => api.director.roster(weekStartStr),
    staleTime: 30_000,
  });
  const { data: staffData } = useQuery({
    queryKey: ['director-roster-staff'],
    queryFn: () => api.director.rosterStaff(),
    staleTime: 60_000,
  });
  const { data: liveData } = useQuery({
    queryKey: ['director-clock-events'],
    queryFn: () => api.director.clockEvents(),
    staleTime: 30_000,
  });
  const { refreshing, onRefresh } = useRefreshControl(refetchRoster);

  const rosterShifts: RosterShift[] = rosterData?.data ?? [];
  const allStaff = staffData?.data ?? [];
  const liveShifts = (liveData?.data ?? []).filter(s => !s.clockOut);

  const days = useMemo(() => Array.from({ length: 7 }, (_, i) => {
    const d = new Date(weekStart); d.setUTCDate(d.getUTCDate() + i); return d;
  }), [weekStart]);

  const todayStr = new Date().toLocaleDateString('en-CA', { timeZone: 'Australia/Sydney' });
  const todayDayIdx = useMemo(() =>
    days.findIndex(d => d.toLocaleDateString('en-CA', { timeZone: 'Australia/Sydney' }) === todayStr),
    [days, todayStr],
  );

  // Selected day's date string
  const selectedDayDateStr = useMemo(() => {
    const d = days[selectedDayIdx];
    return d ? d.toLocaleDateString('en-CA', { timeZone: 'Australia/Sydney' }) : '';
  }, [days, selectedDayIdx]);

  // Shifts for selected day, sorted by start time
  const selectedDayShifts = useMemo(() =>
    rosterShifts
      .filter(s => s.date === selectedDayDateStr && (!focusStaffId || s.userId === focusStaffId))
      .sort((a, b) => a.startTime.localeCompare(b.startTime)),
    [rosterShifts, selectedDayDateStr, focusStaffId],
  );

  // Which day indices have at least one shift (for dot indicator)
  const daysWithShifts = useMemo(() => {
    const set = new Set<number>();
    for (const shift of rosterShifts) {
      if (focusStaffId && shift.userId !== focusStaffId) continue;
      const idx = days.findIndex(d =>
        d.toLocaleDateString('en-CA', { timeZone: 'Australia/Sydney' }) === shift.date,
      );
      if (idx >= 0) set.add(idx);
    }
    return set;
  }, [rosterShifts, days, focusStaffId]);

  const staffRows = useMemo(() => {
    const seen = new Set<string>();
    const rows: Array<{ id: string; name: string; position: string | null }> = [];
    for (const s of rosterShifts) {
      if (!seen.has(s.userId)) {
        seen.add(s.userId);
        const found = allStaff.find(x => x.id === s.userId);
        rows.push({ id: s.userId, name: s.userName ?? found?.name ?? 'Unknown', position: found?.position ?? null });
      }
    }
    for (const s of allStaff) {
      if (!seen.has(s.id)) {
        seen.add(s.id);
        rows.push({ id: s.id, name: s.name ?? 'Unknown', position: s.position ?? null });
      }
    }
    return rows;
  }, [rosterShifts, allStaff]);

  const weekSummary = useMemo(() => staffRows.filter(staff => !focusStaffId || staff.id === focusStaffId).map(staff => {
    const shifts = rosterShifts.filter(s => s.userId === staff.id);
    const totalMins = shifts.reduce((acc, s) => acc + rosterShiftMinutes(s.startTime, s.endTime), 0);
    const hours = totalMins / 60;
    const rateCents = profileRates.get(staff.id) ?? 0;
    const hasServerEstimate = Object.prototype.hasOwnProperty.call(rosterEstimatesByUser ?? {}, staff.id);
    const payCents = hasServerEstimate
      ? rosterEstimatesByUser?.[staff.id] ?? null
      : rateCents > 0 ? Math.round(hours * rateCents) : null;
    return { ...staff, shiftCount: shifts.length, hours, payCents };
  }).filter(s => s.shiftCount > 0), [staffRows, rosterShifts, profileRates, rosterEstimatesByUser, focusStaffId]);

  const STAFF_COLORS = [BLUE, PURPLE, '#EC4899', AMBER, '#06B6D4', GREEN, '#F97316', '#8B5CF6', RED, '#0EA5E9'];
  const staffColor = (idx: number) => STAFF_COLORS[idx % STAFF_COLORS.length]!;
  const weekLabel = `${formatDate(weekStart)} – ${formatDate(weekEnd)}`;
  const DAY_NAMES = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
  const anyPay = weekSummary.some(s => s.payCents != null);

  return (
    <ScrollView
      contentContainerStyle={{ paddingBottom: 32 }}
      showsVerticalScrollIndicator={false}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={BLUE} />}
    >
      {/* ── Day strip */}
      <View style={rs.dayStrip}>
        {DAY_NAMES.map((dayName, i) => {
          const isToday    = i === todayDayIdx;
          const isSelected = i === selectedDayIdx;
          const hasShifts  = daysWithShifts.has(i);
          return (
            <Pressable
              key={i}
              onPress={() => { setSelectedDayIdx(i); Haptics.selectionAsync(); }}
              style={[rs.dayPill, isSelected && rs.dayPillSelected, !isSelected && isToday && rs.dayPillToday]}
            >
              <Text style={[rs.dayPillLabel, {
                color: isSelected ? 'rgba(255,255,255,0.7)' : isToday ? BLUE : MUTED,
              }]}>{dayName}</Text>
              <Text style={[rs.dayPillNum, {
                color: isSelected ? '#fff' : isToday ? BLUE : TEXT,
              }]}>{days[i]?.getDate()}</Text>
              <View style={[rs.dayPillDot, {
                backgroundColor: hasShifts
                  ? (isSelected ? 'rgba(255,255,255,0.6)' : isToday ? BLUE : `${TEXT}40`)
                  : 'transparent',
              }]} />
            </Pressable>
          );
        })}
      </View>

      {/* ── Live banner (only when viewing today) */}
      {liveShifts.length > 0 && selectedDayIdx === todayDayIdx && (
        <View style={[rs.liveBanner, { margin: 12, marginBottom: 4 }]}>
          <View style={rs.liveDot} />
          <Text style={rs.liveText}>{liveShifts.length} staff clocked in now</Text>
          <Text style={{ fontSize: 12, color: MUTED, marginLeft: 'auto', flexShrink: 1 }} numberOfLines={1}>
            {liveShifts.map(s => s.name?.split(' ')[0] ?? '').join(' · ')}
          </Text>
        </View>
      )}

      {/* ── Day label */}
      <View style={rs.dayLabel}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <Text style={rs.dayLabelText}>
            {DAY_NAMES[selectedDayIdx]}, {days[selectedDayIdx]?.getDate()} {MONTH_NAMES[days[selectedDayIdx]?.getMonth() ?? 0]}
          </Text>
          {selectedDayIdx === todayDayIdx && (
            <View style={rs.todayBadge}>
              <Text style={rs.todayBadgeText}>Today</Text>
            </View>
          )}
        </View>
        <Text style={{ fontSize: 12, color: MUTED }}>
          {selectedDayShifts.length} {selectedDayShifts.length === 1 ? 'shift' : 'shifts'}
        </Text>
      </View>

      {/* ── Shift cards */}
      {removeError && (
        <View style={{ marginHorizontal: 16, marginBottom: 10, flexDirection: 'row', alignItems: 'center', gap: 8, padding: 12, borderRadius: 12, backgroundColor: '#FEF2F2', borderWidth: 1, borderColor: '#FCA5A5' }}>
          <Feather name="alert-circle" size={15} color="#DC2626" />
          <Text style={{ fontSize: 13, fontWeight: '600', color: '#DC2626', flex: 1 }}>{removeError}</Text>
        </View>
      )}
      {rosterLoading ? (
        <View style={{ alignItems: 'center', paddingVertical: 32 }}>
          <ActivityIndicator color={BLUE} />
        </View>
      ) : selectedDayShifts.length === 0 ? (
        <View style={rs.emptyDay}>
          <Feather name="calendar" size={28} color={BORDER} />
          <Text style={{ fontSize: 14, fontWeight: '600', color: TEXT, marginTop: 8 }}>No shifts rostered</Text>
          <Text style={{ fontSize: 13, color: MUTED }}>Tap + to add shifts</Text>
        </View>
      ) : (
        <View style={{ paddingHorizontal: 16, gap: 10 }}>
          {selectedDayShifts.map((shift) => {
            const staffIdx = staffRows.findIndex(s => s.id === shift.userId);
            const staff    = staffRows[staffIdx];
            const color    = staffColor(staffIdx < 0 ? 0 : staffIdx);
            const isLive   = selectedDayIdx === todayDayIdx && liveShifts.some(ls => ls.userId === shift.userId);
            const name     = shift.userName ?? staff?.name ?? 'Unknown';
            const position = staff?.position ?? shift.role ?? null;
            const isConfirming = confirmRemoveId === shift.id;
            const isDeletingThis = deleteRosterMutation.isPending && deleteRosterMutation.variables === shift.id;
            return (
              <View key={shift.id} style={rs.shiftCard}>
                {/* Avatar + Name + position (tap to edit) */}
                <Pressable
                  onPress={() => onEditShift(shift)}
                  style={{ flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: 12 }}
                >
                  <View style={{ position: 'relative', flexShrink: 0 }}>
                    <View style={[rs.shiftAvatar, { backgroundColor: color }]}>
                      <Text style={rs.shiftAvatarText}>{initials(name)}</Text>
                    </View>
                    {isLive && <View style={rs.shiftLiveDot} />}
                  </View>
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 2 }}>
                      <Text style={{ fontSize: 15, fontWeight: '600', color: TEXT }} numberOfLines={1}>{name}</Text>
                      {isLive && (
                        <View style={rs.liveBadge}>
                          <Text style={rs.liveBadgeText}>LIVE</Text>
                        </View>
                      )}
                    </View>
                    {position && <Text style={{ fontSize: 12, color: MUTED }}>{capitalize(position)}</Text>}
                  </View>
                </Pressable>
                {/* Time + status OR remove confirmation */}
                {isConfirming ? (
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flexShrink: 0 }}>
                    <Pressable
                      onPress={() => setConfirmRemoveId(null)}
                      disabled={isDeletingThis}
                      style={{ paddingHorizontal: 10, paddingVertical: 7, borderRadius: 8, backgroundColor: BG, borderWidth: 1, borderColor: BORDER }}
                    >
                      <Text style={{ fontSize: 12, fontWeight: '600', color: TEXT }}>Cancel</Text>
                    </Pressable>
                    <Pressable
                      onPress={() => deleteRosterMutation.mutate(shift.id)}
                      disabled={isDeletingThis}
                      style={{ paddingHorizontal: 11, paddingVertical: 7, borderRadius: 8, backgroundColor: '#DC2626', minWidth: 68, alignItems: 'center', opacity: isDeletingThis ? 0.6 : 1 }}
                    >
                      {isDeletingThis
                        ? <ActivityIndicator size="small" color="#fff" />
                        : <Text style={{ fontSize: 12, fontWeight: '700', color: '#fff' }}>Remove</Text>}
                    </Pressable>
                  </View>
                ) : (
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flexShrink: 0 }}>
                    <Pressable onPress={() => onEditShift(shift)} style={{ alignItems: 'flex-end', gap: 4 }}>
                      <Text style={{ fontSize: 14, fontWeight: '700', color: TEXT }}>
                        {formatTime12h(shift.startTime)}–{formatTime12h(shift.endTime)}
                      </Text>
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                        <Text style={{ fontSize: 11, color: MUTED }}>{rosterShiftHours(shift.startTime, shift.endTime)}</Text>
                        <View style={[rs.statusPill, { backgroundColor: shift.isConfirmed ? GREEN + '18' : BLUE + '18' }]}>
                          <Text style={[rs.statusPillText, { color: shift.isConfirmed ? GREEN : BLUE }]}>
                            {shift.isConfirmed ? 'Confirmed' : 'Rostered'}
                          </Text>
                        </View>
                      </View>
                    </Pressable>
                    <Pressable
                      onPress={() => onEditShift(shift)}
                      hitSlop={8}
                      accessibilityLabel={`Edit ${name}'s shift`}
                      style={{ width: 32, height: 32, borderRadius: 8, backgroundColor: '#EFF6FF', borderWidth: 1, borderColor: '#BFDBFE', alignItems: 'center', justifyContent: 'center' }}
                    >
                      <Feather name="edit-2" size={14} color={BLUE} />
                    </Pressable>
                    <Pressable
                      onPress={() => {
                        setRemoveError(null);
                        setConfirmRemoveId(shift.id);
                        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                      }}
                      hitSlop={8}
                      accessibilityLabel={`Remove ${name} from shift`}
                      style={{ width: 32, height: 32, borderRadius: 8, backgroundColor: '#FEF2F2', borderWidth: 1, borderColor: '#FECACA', alignItems: 'center', justifyContent: 'center' }}
                    >
                      <Feather name="trash-2" size={14} color="#DC2626" />
                    </Pressable>
                  </View>
                )}
              </View>
            );
          })}
        </View>
      )}

      {/* ── Week Summary */}
      {weekSummary.length > 0 && (
        <View style={[rs.summaryCard, { margin: 16 }]}>
          <View style={rs.summaryHeader}>
            <Text style={rs.summaryTitle}>Week Summary</Text>
            <Text style={{ fontSize: 11, color: MUTED }}>{weekLabel}</Text>
          </View>
          {/* Stats grid */}
          <View style={{ flexDirection: 'row', borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: BORDER }}>
            {[
              { label: 'Shifts', value: String(weekSummary.reduce((a, s) => a + s.shiftCount, 0)) },
              { label: 'Hours',  value: `${Math.round(weekSummary.reduce((a, s) => a + s.hours, 0))}h` },
              { label: 'Staff',  value: String(weekSummary.length) },
            ].map(({ label, value }, i) => (
              <View key={label} style={[rs.statCell, i < 2 && { borderRightWidth: StyleSheet.hairlineWidth, borderRightColor: BORDER }]}>
                <Text style={rs.statValue}>{value}</Text>
                <Text style={rs.statLabel}>{label}</Text>
              </View>
            ))}
          </View>
          {/* Per-staff rows */}
          {weekSummary.map((s, i) => {
            const color = staffColor(staffRows.findIndex(r => r.id === s.id));
            return (
              <View key={s.id} style={[rs.summaryRow, i > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: BORDER }]}>
                <View style={[rs.summaryAvatar, { backgroundColor: color }]}>
                  <Text style={{ fontSize: 8, fontWeight: '700', color: '#fff' }}>{initials(s.name)}</Text>
                </View>
                <Text style={{ fontSize: 13, fontWeight: '500', color: TEXT, flex: 1 }} numberOfLines={1}>{s.name}</Text>
                <Text style={{ fontSize: 12, color: MUTED }}>{s.shiftCount} shift{s.shiftCount !== 1 ? 's' : ''}</Text>
                <Text style={{ fontSize: 13, fontWeight: '700', color: NAVY, minWidth: 30, textAlign: 'right' }}>
                  {Math.round(s.hours)}h
                </Text>
                {s.payCents != null && (
                  <Text style={{ fontSize: 13, fontWeight: '700', color: GREEN, minWidth: 62, textAlign: 'right' }}>
                    ${(s.payCents / 100).toFixed(2)}
                  </Text>
                )}
              </View>
            );
          })}
          {/* Total row */}
          <View style={[rs.summaryRow, { borderTopWidth: 1, borderTopColor: BORDER, backgroundColor: NAVY + '08' }]}>
            <Text style={{ fontSize: 13, fontWeight: '700', color: NAVY, flex: 1 }}>TOTAL</Text>
            <Text style={{ fontSize: 11, color: MUTED }}>{weekSummary.reduce((a, s) => a + s.shiftCount, 0)} shifts</Text>
            <Text style={{ fontSize: 14, fontWeight: '800', color: NAVY, minWidth: 30, textAlign: 'right' }}>
              {Math.round(weekSummary.reduce((a, s) => a + s.hours, 0))}h
            </Text>
            {anyPay && (
              <Text style={{ fontSize: 13, fontWeight: '800', color: GREEN, minWidth: 62, textAlign: 'right' }}>
                {fmtAUD(weekSummary.reduce((a, s) => a + (s.payCents ?? 0), 0))}
              </Text>
            )}
          </View>
        </View>
      )}
    </ScrollView>
  );
}

function formatTime12h(time: string): string {
  const [hStr, mStr] = time.split(':');
  const h = parseInt(hStr!, 10);
  const m = parseInt(mStr!, 10);
  const suffix = h >= 12 ? 'pm' : 'am';
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return m === 0 ? `${h12}${suffix}` : `${h12}:${String(m).padStart(2, '0')}${suffix}`;
}

function SharedWeekNavigator({
  weekOffset,
  weekStart,
  weekEnd,
  onChange,
}: {
  weekOffset: number;
  weekStart: Date;
  weekEnd: Date;
  onChange: (offset: number) => void;
}) {
  const label = `${fmtShortDate(weekStart)} – ${fmtShortDate(weekEnd)}`;
  const context = weekOffset === 0 ? 'Current week' : weekOffset > 0 ? `${weekOffset} week${weekOffset === 1 ? '' : 's'} ahead` : `${Math.abs(weekOffset)} week${weekOffset === -1 ? '' : 's'} ago`;
  return (
    <View style={rs.weekNav}>
      <Pressable accessibilityRole="button" accessibilityLabel="Previous week" onPress={() => { onChange(weekOffset - 1); Haptics.selectionAsync(); }} style={rs.navBtn}>
        <Feather name="chevron-left" size={18} color={TEXT} />
      </Pressable>
      <View style={{ alignItems: 'center', flex: 1 }}>
        <Text style={{ fontSize: 14, fontWeight: '700', color: TEXT }}>{label}</Text>
        <Text style={{ fontSize: 11, color: weekOffset === 0 ? BLUE : MUTED, marginTop: 1 }}>{context}</Text>
      </View>
      <Pressable accessibilityRole="button" accessibilityLabel="Next week" onPress={() => { onChange(weekOffset + 1); Haptics.selectionAsync(); }} style={rs.navBtn}>
        <Feather name="chevron-right" size={18} color={TEXT} />
      </Pressable>
    </View>
  );
}

type WorkforceDailyComparison = {
  date: string;
  roster: RosterShift[];
  matched: Array<{ roster: RosterShift; attendance: DirectorShift }>;
  unmatchedAttendance: DirectorShift[];
  exceptions: string[];
};

type WorkforceEmployeeComparison = {
  id: string;
  name: string;
  position: string;
  scheduledMinutes: number;
  actualMinutes: number;
  breakMinutes: number;
  payableMinutes: number;
  hourlyRateCents: number | null;
  rosterEstimateCents: number | null;
  wageCents: number | null;
  daily: WorkforceDailyComparison[];
  exceptions: string[];
};

function sydneyDateKey(iso: string): string {
  return new Date(iso).toLocaleDateString('en-CA', { timeZone: 'Australia/Sydney' });
}

function rosterStartMinutes(time: string): number {
  const [hours, minutes] = time.split(':').map(Number);
  return hours! * 60 + minutes!;
}

function rosterShiftMinutes(startTime: string, endTime: string): number {
  const start = rosterStartMinutes(startTime);
  let end = rosterStartMinutes(endTime);
  if (end <= start) end += 24 * 60;
  return end - start;
}

function addDateKeyDays(dateKey: string, days: number): string {
  const date = new Date(`${dateKey}T00:00:00.000Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

function attendanceMinutes(shift: DirectorShift): number {
  if (!shift.clockOut) return 0;
  return Math.max(0, Math.round((new Date(shift.clockOut).getTime() - new Date(shift.clockIn).getTime()) / 60_000));
}

function sydneyClockMinutes(iso: string): number {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Australia/Sydney',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(new Date(iso));
  return Number(parts.find(part => part.type === 'hour')?.value ?? 0) * 60 +
    Number(parts.find(part => part.type === 'minute')?.value ?? 0);
}

function buildWorkforceComparisons(
  staff: Array<{ id: string; name?: string | null; position?: string | null }>,
  rosters: RosterShift[],
  shifts: DirectorShift[],
  weekStart: Date,
  profileRates: Map<string, number>,
  laborCostsByUser?: Record<string, number | null>,
  rosterEstimatesByUser?: Record<string, number | null>,
): WorkforceEmployeeComparison[] {
  const now = new Date().toISOString();
  const today = sydneyDateKey(now);
  const nowMinutes = sydneyClockMinutes(now);
  const employees = new Map<string, WorkforceEmployeeComparison>();
  const ensureEmployee = (id: string, name?: string | null, position?: string | null) => {
    let row = employees.get(id);
    if (!row) {
      row = {
        id,
        name: name ?? 'Unknown',
        position: position ?? 'Staff',
        scheduledMinutes: 0,
        actualMinutes: 0,
        breakMinutes: 0,
        payableMinutes: 0,
        hourlyRateCents: profileRates.get(id) ?? null,
        rosterEstimateCents: null,
        wageCents: profileRates.has(id) ? 0 : null,
        daily: [],
        exceptions: [],
      };
      employees.set(id, row);
    }
    return row;
  };

  for (const person of staff) ensureEmployee(person.id, person.name, person.position);
  for (const shift of rosters) ensureEmployee(shift.userId, shift.userName, shift.role);
  for (const shift of shifts) {
    const employee = ensureEmployee(shift.userId, shift.name, shift.position);
    if (shift.hourlyRateCents && shift.hourlyRateCents > 0) employee.hourlyRateCents = shift.hourlyRateCents;
  }

  const days = Array.from({ length: 7 }, (_, index) => {
    const date = new Date(weekStart);
    date.setUTCDate(date.getUTCDate() + index);
    return date.toLocaleDateString('en-CA', { timeZone: 'Australia/Sydney' });
  });

  for (const employee of employees.values()) {
    for (const date of days) {
      const dayRoster = rosters.filter(shift => shift.userId === employee.id && shift.date === date)
        .sort((a, b) => a.startTime.localeCompare(b.startTime));
      const dayAttendance = shifts.filter(shift => shift.userId === employee.id && sydneyDateKey(shift.clockIn) === date)
        .sort((a, b) => a.clockIn.localeCompare(b.clockIn));
      const usedAttendance = new Set<string>();
      const matched: WorkforceDailyComparison['matched'] = [];
      const exceptions: string[] = [];

      for (const roster of dayRoster) {
        const rosterStart = rosterStartMinutes(roster.startTime);
        const candidate = dayAttendance
          .filter(attendance => !usedAttendance.has(attendance.id))
          .map(attendance => {
            const actualStart = sydneyClockMinutes(attendance.clockIn);
            return { attendance, distance: Math.abs(actualStart - rosterStart) };
          })
          .sort((a, b) => a.distance - b.distance)[0];
        if (candidate && candidate.distance <= 8 * 60) {
          usedAttendance.add(candidate.attendance.id);
          matched.push({ roster, attendance: candidate.attendance });
          const actualStartMinutes = sydneyClockMinutes(candidate.attendance.clockIn);
          if (actualStartMinutes - rosterStart > 10) exceptions.push('Late arrival');
          if (!candidate.attendance.clockOut) exceptions.push('Missed clock-out');
          else if (Math.abs(attendanceMinutes(candidate.attendance) - rosterShiftMinutes(roster.startTime, roster.endTime)) > 30) {
            exceptions.push('Material time difference');
          }
        } else {
          const rosterEndMinutes = rosterStartMinutes(roster.endTime);
          const endDate = rosterEndMinutes <= rosterStart ? addDateKeyDays(date, 1) : date;
          const endMinuteOfDay = rosterEndMinutes % (24 * 60);
          if (endDate < today || (endDate === today && endMinuteOfDay <= nowMinutes)) {
            exceptions.push('No matching attendance');
          }
        }
        employee.scheduledMinutes += rosterShiftMinutes(roster.startTime, roster.endTime);
      }

      const unmatchedAttendance = dayAttendance.filter(attendance => !usedAttendance.has(attendance.id));
      for (const attendance of unmatchedAttendance) {
        exceptions.push(attendance.clockOut ? 'Unscheduled shift' : 'Unscheduled shift · missed clock-out');
      }

      for (const attendance of dayAttendance) {
        if (attendance.clockOut) employee.actualMinutes += attendanceMinutes(attendance);
        const breakMinutes = Math.max(0, attendance.unpaidBreakMins ?? 0);
        employee.breakMinutes += breakMinutes;
        const payable = Math.max(0, attendanceMinutes(attendance) - breakMinutes);
        if (attendance.clockOut) employee.payableMinutes += payable;
        if (attendance.hourlyRateCents && attendance.hourlyRateCents > 0 && employee.hourlyRateCents == null) {
          employee.hourlyRateCents = attendance.hourlyRateCents;
        }
        if (attendance.clockOut && attendance.hourlyRateCents && attendance.hourlyRateCents > 0 && employee.wageCents !== null) {
          employee.wageCents += Math.round(payable * attendance.hourlyRateCents / 60);
        } else if (attendance.clockOut) {
          employee.wageCents = null;
        }
      }

      employee.exceptions.push(...exceptions);
      employee.daily.push({ date, roster: dayRoster, matched, unmatchedAttendance, exceptions: [...new Set(exceptions)] });
    }
    const employeeRosters = rosters.filter(roster => roster.userId === employee.id);
    const hasServerRosterEstimate = Object.prototype.hasOwnProperty.call(rosterEstimatesByUser ?? {}, employee.id);
    employee.rosterEstimateCents = hasServerRosterEstimate
      ? rosterEstimatesByUser?.[employee.id] ?? null
      : employee.hourlyRateCents != null
        ? Math.round(employee.scheduledMinutes * employee.hourlyRateCents / 60)
        : null;
    if (Object.prototype.hasOwnProperty.call(laborCostsByUser ?? {}, employee.id)) {
      employee.wageCents = laborCostsByUser?.[employee.id] ?? null;
    }
  }

  return [...employees.values()]
    .filter(employee => employee.scheduledMinutes > 0 || employee.actualMinutes > 0 || employee.daily.some(day => day.exceptions.length > 0))
    .map(employee => ({ ...employee, exceptions: [...new Set(employee.exceptions)] }))
    .sort((a, b) => a.name.localeCompare(b.name));
}

function WorkforceReconciliationPanel({
  staff,
  rosters,
  shifts,
  weekStart,
  profileRates,
  isManager,
  focusedStaffId,
  laborCostsByUser,
  rosterEstimatesByUser,
}: {
  staff: Array<{ id: string; name?: string | null; position?: string | null }>;
  rosters: RosterShift[];
  shifts: DirectorShift[];
  weekStart: Date;
  profileRates: Map<string, number>;
  isManager: boolean;
  focusedStaffId?: string | null;
  laborCostsByUser?: Record<string, number | null>;
  rosterEstimatesByUser?: Record<string, number | null>;
}) {
  const [expanded, setExpanded] = useState<string | null>(null);
  const employees = useMemo(() => {
    const all = buildWorkforceComparisons(staff, rosters, shifts, weekStart, profileRates, laborCostsByUser, rosterEstimatesByUser);
    return focusedStaffId ? all.filter(employee => employee.id === focusedStaffId) : all;
  }, [staff, rosters, shifts, weekStart, profileRates, laborCostsByUser, rosterEstimatesByUser, focusedStaffId]);
  return (
    <View style={{ gap: 8 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <Text style={{ color: TEXT, fontSize: 14, fontWeight: '700' }}>Weekly workforce comparison</Text>
        <Text style={{ color: MUTED, fontSize: 11 }}>{employees.length} employees</Text>
      </View>
      {employees.length === 0 ? (
        <View style={[sc.empty, { padding: 20 }]}>
          <Text style={sc.emptyTitle}>No roster or attendance this week</Text>
          <Text style={sc.emptySub}>Rostered shifts appear here as schedule only, not as worked hours.</Text>
        </View>
      ) : employees.map(employee => {
        const isExpanded = expanded === employee.id;
        return (
          <View key={employee.id} style={{ backgroundColor: CARD, borderRadius: 13, borderWidth: 1, borderColor: employee.exceptions.length ? '#FCD34D' : BORDER, overflow: 'hidden' }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, padding: 11 }}>
              <Pressable accessibilityRole="button" onPress={() => setExpanded(isExpanded ? null : employee.id)} style={{ flex: 1, minWidth: 0 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                  <Text style={{ color: TEXT, fontSize: 13, fontWeight: '700', flexShrink: 1 }} numberOfLines={1}>{employee.name}</Text>
                  <Text style={{ color: MUTED, fontSize: 10 }}>{capitalize(employee.position)}</Text>
                </View>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 5, marginTop: 7 }}>
                  {[
                    ['Scheduled', formatHours(employee.scheduledMinutes / 60)],
                    ['Actual', formatHours(employee.actualMinutes / 60)],
                    ['Break', formatHours(employee.breakMinutes / 60)],
                    ['Payable', formatHours(employee.payableMinutes / 60)],
                    ['Roster est.', employee.rosterEstimateCents == null ? '—' : fmtAUD(employee.rosterEstimateCents)],
                    ['Actual wages', employee.wageCents == null ? '—' : fmtAUD(employee.wageCents)],
                  ].map(([label, value]) => (
                    <View key={label} style={{ paddingHorizontal: 7, paddingVertical: 4, borderRadius: 7, backgroundColor: BG }}>
                      <Text style={{ color: MUTED, fontSize: 9 }}>{label}</Text>
                      <Text style={{ color: TEXT, fontSize: 10, fontWeight: '700' }}>{value}</Text>
                    </View>
                  ))}
                </View>
                {employee.exceptions.length > 0 && (
                  <Text style={{ color: '#92400E', fontSize: 10, fontWeight: '600', marginTop: 6 }}>
                    {employee.exceptions.join(' · ')}
                  </Text>
                )}
              </Pressable>
              {!isManager && (
                <Pressable accessibilityRole="button" accessibilityLabel={`Open ${employee.name}'s staff profile`}
                  onPress={() => router.push({ pathname: '/(director)/users', params: { mode: 'staff', staffId: employee.id } } as any)}
                  style={{ paddingHorizontal: 8, paddingVertical: 7, borderRadius: 8, backgroundColor: BLUE + '12' }}>
                  <Text style={{ color: BLUE, fontSize: 10, fontWeight: '700' }}>Profile</Text>
                </Pressable>
              )}
              <Feather name={isExpanded ? 'chevron-up' : 'chevron-down'} size={15} color={MUTED} />
            </View>
            {isExpanded && (
              <View style={{ borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: BORDER, paddingHorizontal: 11, paddingVertical: 5 }}>
                {employee.daily.map(day => (
                  <View key={day.date} style={{ paddingVertical: 8, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: BORDER }}>
                    <Text style={{ color: TEXT, fontSize: 11, fontWeight: '700' }}>
                      {new Date(`${day.date}T12:00:00`).toLocaleDateString('en-AU', { weekday: 'short', day: 'numeric', month: 'short' })}
                    </Text>
                    {day.roster.length === 0 && day.unmatchedAttendance.length === 0 ? (
                      <Text style={{ color: MUTED, fontSize: 10, marginTop: 3 }}>No roster or attendance</Text>
                    ) : null}
                    {day.matched.map(({ roster, attendance }) => (
                      <Text key={roster.id} style={{ color: TEXT, fontSize: 10, marginTop: 3 }}>
                        Roster {roster.startTime}–{roster.endTime} · Clock {fmtTimeShort(attendance.clockIn)}–{attendance.clockOut ? fmtTimeShort(attendance.clockOut) : 'Open'} · {attendance.unpaidBreakMins ?? 0}m break · {attendance.clockOut ? formatHours(Math.max(0, attendanceMinutes(attendance) - (attendance.unpaidBreakMins ?? 0)) / 60) : '—'} payable
                      </Text>
                    ))}
                    {day.roster.filter(roster => !day.matched.some(matched => matched.roster.id === roster.id)).map(roster => (
                      <Text key={roster.id} style={{ color: MUTED, fontSize: 10, marginTop: 3 }}>
                        Roster {roster.startTime}–{roster.endTime} · No clock record
                      </Text>
                    ))}
                    {day.unmatchedAttendance.map(attendance => (
                      <Text key={attendance.id} style={{ color: '#92400E', fontSize: 10, marginTop: 3 }}>
                        Unscheduled clock {fmtTimeShort(attendance.clockIn)}–{attendance.clockOut ? fmtTimeShort(attendance.clockOut) : 'Open'}
                      </Text>
                    ))}
                    {day.exceptions.length > 0 && (
                      <Text style={{ color: RED, fontSize: 10, fontWeight: '600', marginTop: 4 }}>{day.exceptions.join(' · ')}</Text>
                    )}
                  </View>
                ))}
              </View>
            )}
          </View>
        );
      })}
    </View>
  );
}

function rosterShiftHours(startTime: string, endTime: string): string {
  const [sh, sm] = startTime.split(':').map(Number);
  const [eh, em] = endTime.split(':').map(Number);
  const mins = (eh! * 60 + em!) - (sh! * 60 + sm!);
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return m === 0 ? `${h}h` : `${h}h ${m}m`;
}

const rs = StyleSheet.create({
  // Navigation
  navBtn:          { width: 34, height: 34, borderRadius: 9, backgroundColor: CARD, borderWidth: 1, borderColor: BORDER, alignItems: 'center', justifyContent: 'center' },
  weekNav:         { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 16, paddingVertical: 10, backgroundColor: CARD, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: BORDER },
  // Day strip
  dayStrip:        { flexDirection: 'row', gap: 4, paddingHorizontal: 12, paddingVertical: 10, backgroundColor: CARD, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: BORDER },
  dayPill:         { flex: 1, alignItems: 'center', paddingTop: 6, paddingBottom: 7, borderRadius: 10 },
  dayPillSelected: { backgroundColor: TEXT },
  dayPillToday:    { backgroundColor: BLUE + '12' },
  dayPillLabel:    { fontSize: 9, fontWeight: '600', letterSpacing: 0.2, marginBottom: 2 },
  dayPillNum:      { fontSize: 16, fontWeight: '700', lineHeight: 18 },
  dayPillDot:      { marginTop: 4, width: 4, height: 4, borderRadius: 2 },
  // Live
  liveBanner:      { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: GREEN + '12', borderRadius: 10, padding: 9, borderWidth: 1, borderColor: GREEN + '30' },
  liveDot:         { width: 7, height: 7, borderRadius: 4, backgroundColor: GREEN },
  liveText:        { fontSize: 12, color: GREEN, fontWeight: '600' },
  liveBadge:       { backgroundColor: GREEN + '18', borderRadius: 99, paddingHorizontal: 5, paddingVertical: 1 },
  liveBadgeText:   { fontSize: 9, fontWeight: '700', color: GREEN },
  // Day label
  dayLabel:        { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', paddingHorizontal: 16, paddingTop: 14, paddingBottom: 6 },
  dayLabelText:    { fontSize: 17, fontWeight: '700', color: TEXT },
  todayBadge:      { backgroundColor: BLUE + '18', borderRadius: 99, paddingHorizontal: 8, paddingVertical: 2 },
  todayBadgeText:  { fontSize: 11, fontWeight: '600', color: BLUE },
  // Shift cards
  shiftCard:       { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12, paddingHorizontal: 14, backgroundColor: CARD, borderRadius: 16, borderWidth: 1, borderColor: BORDER },
  shiftAvatar:     { width: 42, height: 42, borderRadius: 21, alignItems: 'center', justifyContent: 'center' },
  shiftAvatarText: { fontSize: 13, fontWeight: '700', color: '#fff' },
  shiftLiveDot:    { position: 'absolute', bottom: 0, right: 0, width: 12, height: 12, borderRadius: 6, backgroundColor: GREEN, borderWidth: 2, borderColor: CARD },
  statusPill:      { borderRadius: 99, paddingHorizontal: 7, paddingVertical: 2 },
  statusPillText:  { fontSize: 10, fontWeight: '600' },
  // Empty
  emptyDay:        { marginHorizontal: 16, padding: 32, alignItems: 'center', backgroundColor: CARD, borderRadius: 16, borderWidth: 1, borderColor: BORDER },
  // Summary
  summaryCard:     { backgroundColor: CARD, borderRadius: 14, borderWidth: 1, borderColor: BORDER, overflow: 'hidden' },
  summaryHeader:   { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', padding: 12, paddingHorizontal: 14, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: BORDER },
  summaryTitle:    { fontSize: 13, fontWeight: '700', color: TEXT },
  summaryRow:      { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 9, paddingHorizontal: 14 },
  summaryAvatar:   { width: 24, height: 24, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  statCell:        { flex: 1, paddingVertical: 10, alignItems: 'center' },
  statValue:       { fontSize: 18, fontWeight: '700', color: TEXT },
  statLabel:       { fontSize: 11, color: MUTED, marginTop: 1 },
});

// ── Payroll Tab ───────────────────────────────────────────────────────────────
function PayRunTab({
  payrollSummary: incomingPayrollSummary, rangeShifts: incomingRangeShifts, rangeStart, rangeEnd, weekStart, isManager, focusedStaffId,
}: {
  payrollSummary: StaffPaySummary[];
  rangeShifts: DirectorShift[];
  rangeStart: Date;
  rangeEnd: Date;
  weekStart: string;
  isManager: boolean;
  focusedStaffId?: string | null;
}) {
  const qc = useQueryClient();
  const [exporting,   setExporting]   = useState(false);
  const [exportingId, setExportingId] = useState<string | null>(null);
  const [confirmFinalize, setConfirmFinalize] = useState(false);
  const runQuery = useQuery({
    queryKey: ['director-payroll-run', weekStart],
    queryFn: () => api.director.payrollRun(weekStart),
    enabled: !isManager,
    staleTime: 20_000,
  });
  const run = runQuery.data?.data ?? null;
  const fullPayrollSummary: StaffPaySummary[] = run
    ? run.employeeSnapshot.filter(employee => employee.shiftCount > 0).map(employee => ({
      userId: employee.userId,
      name: employee.employeeName,
      position: employee.position,
      approvedShifts: employee.shiftCount,
      pendingShifts: 0,
      totalHours: employee.payableMinutes / 60,
      totalPayCents: employee.actualPayCents,
      hasRate: employee.hourlyRateCents != null,
    }))
    : incomingPayrollSummary;
  const payrollSummary = focusedStaffId
    ? fullPayrollSummary.filter(employee => employee.userId === focusedStaffId)
    : fullPayrollSummary;
  const allSnapshotShifts: DirectorShift[] = run
    ? run.shifts.map(shift => ({
      id: shift.shiftId,
      userId: shift.userId,
      name: shift.employeeName,
      position: shift.position,
      clockIn: shift.clockIn,
      clockOut: shift.clockOut,
      hoursWorked: (shift.payableMinutes / 60).toFixed(2),
      unpaidBreakMins: shift.breakMinutes,
      hourlyRateCents: shift.hourlyRateCents,
      approvedAt: shift.approvedAt,
      approvedById: shift.approvedById ?? undefined,
    }))
    : incomingRangeShifts.filter(shift => !!shift.clockOut && !!shift.approvedAt);
  const rangeShifts = focusedStaffId
    ? allSnapshotShifts.filter(shift => shift.userId === focusedStaffId)
    : allSnapshotShifts;
  const createRunMutation = useMutation({
    mutationFn: () => api.director.createPayrollRun(weekStart),
    onSuccess: async () => {
      await qc.invalidateQueries({ queryKey: ['director-payroll-run', weekStart] });
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    },
    onError: (error: unknown) => Alert.alert('Could not prepare payroll', getErrorMessage(error, 'Could not create the payroll review.')),
  });
  const finalizeRunMutation = useMutation({
    mutationFn: (runId: string) => api.director.finalizePayrollRun(runId),
    onSuccess: async () => {
      setConfirmFinalize(false);
      await qc.invalidateQueries({ queryKey: ['director-payroll-run', weekStart] });
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    },
    onError: (error: unknown) => Alert.alert('Could not finalize payroll', getErrorMessage(error, 'Could not finalize this payroll run.')),
  });

  const totalGross = payrollSummary.reduce((a, s) => a + s.totalPayCents, 0);
  const totalHours = payrollSummary.reduce((a, s) => a + s.totalHours, 0);
  const pending    = payrollSummary.reduce((a, s) => a + s.pendingShifts, 0);
  const taxEst     = Math.round(totalGross * 0.2);
  const netPay     = totalGross - taxEst;
  const superAmt   = Math.round(totalGross * 0.11);
  const approvedCount = incomingRangeShifts.filter(shift => !!shift.clockOut && !!shift.approvedAt).length;

  const sharePaySlip = async (html: string, name: string) => {
    if (Platform.OS === 'web') {
      const iframe = document.createElement('iframe');
      iframe.style.cssText = 'position:fixed;top:0;left:0;width:100%;height:100%;border:none;z-index:99999;background:#fff;';
      document.body.appendChild(iframe);
      iframe.contentDocument!.open(); iframe.contentDocument!.write(html); iframe.contentDocument!.close();
      setTimeout(() => { iframe.contentWindow?.print(); setTimeout(() => document.body.removeChild(iframe), 1500); }, 400);
      return;
    }
    const { uri } = await Print.printToFileAsync({ html, base64: false });
    const canShare = await Sharing.isAvailableAsync();
    if (canShare) {
      await Sharing.shareAsync(uri, { mimeType: 'application/pdf', dialogTitle: `${name} Pay Slip`, UTI: 'com.adobe.pdf' });
    } else {
      Alert.alert('Saved', `Pay slip saved to: ${uri}`);
    }
  };

  const downloadPaySlip = async (summary: StaffPaySummary) => {
    setExportingId(summary.userId);
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    try {
      await sharePaySlip(buildPaySlipHtml(summary, rangeShifts, rangeStart, rangeEnd), summary.name);
    } catch (e: unknown) {
      Alert.alert('Export Error', getErrorMessage(e, 'Could not generate pay slip.'));
    } finally { setExportingId(null); }
  };

  const downloadAllPaySlips = async () => {
    if (payrollSummary.length === 0) return;
    setExporting(true);
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    try {
      const combined = payrollSummary
        .map(s => buildPaySlipHtml(s, rangeShifts, rangeStart, rangeEnd))
        .join('<div style="page-break-after:always"></div>');
      await sharePaySlip(combined, 'All Staff');
    } catch (e: unknown) {
      Alert.alert('Export Error', getErrorMessage(e, 'Could not generate pay slips.'));
    } finally { setExporting(false); }
  };

  return (
    <ScrollView contentContainerStyle={{ paddingBottom: 40 }} showsVerticalScrollIndicator={false}>
      {!isManager && (
        <View style={{ marginHorizontal: 16, marginTop: 12, marginBottom: 12, padding: 14, backgroundColor: CARD, borderRadius: 14, borderWidth: 1, borderColor: BORDER }}>
          {runQuery.isLoading && <ActivityIndicator color={BLUE} style={{ alignSelf: 'flex-start', marginBottom: 8 }} />}
          {runQuery.isError && (
            <Pressable onPress={() => { void runQuery.refetch(); }} style={{ marginBottom: 8 }}>
              <Text style={{ color: RED, fontSize: 11, fontWeight: '600' }}>Payroll history failed to load. Tap to retry.</Text>
            </Pressable>
          )}
          <Text style={{ fontSize: 13, fontWeight: '700', color: TEXT }}>
            {run ? (run.status === 'finalized' ? 'Finalized payroll snapshot' : 'Payroll review draft') : 'Payroll review'}
          </Text>
          {run ? (
            <>
              <Text style={{ fontSize: 12, color: MUTED, marginTop: 4, lineHeight: 18 }}>
                Roster estimate {fmtAUD(run.rosterEstimatedCents)} · approved payable wages {fmtAUD(run.actualPayableCents)} · {run.approvedShiftCount} shifts
              </Text>
              <Text style={{ fontSize: 11, color: MUTED, marginTop: 3 }}>
                Saved rates and roster details stay unchanged if staff profiles are updated later.
              </Text>
              {run.rosterSnapshot.some(shift => shift.estimatedPayCents == null) && (
                <Text style={{ fontSize: 11, color: AMBER, marginTop: 4 }}>
                  Roster estimate is partial because some scheduled shifts have no saved hourly rate.
                </Text>
              )}
              {run.status === 'draft' && (confirmFinalize ? (
                <View style={{ marginTop: 10, padding: 11, borderRadius: 10, backgroundColor: '#FFF7ED', borderWidth: 1, borderColor: '#FED7AA', gap: 8 }}>
                  <Text style={{ color: '#92400E', fontSize: 12, fontWeight: '700' }}>Confirm finalization?</Text>
                  <Text style={{ color: '#92400E', fontSize: 11, lineHeight: 16 }}>This locks this week’s saved pay and roster snapshots.</Text>
                  <View style={{ flexDirection: 'row', gap: 8 }}>
                    <Pressable onPress={() => setConfirmFinalize(false)} style={{ paddingHorizontal: 12, paddingVertical: 8, borderRadius: 8, backgroundColor: CARD }}>
                      <Text style={{ color: TEXT, fontSize: 11, fontWeight: '600' }}>Keep reviewing</Text>
                    </Pressable>
                    <Pressable onPress={() => finalizeRunMutation.mutate(run.id)} disabled={finalizeRunMutation.isPending}
                      style={{ paddingHorizontal: 12, paddingVertical: 8, borderRadius: 8, backgroundColor: NAVY, opacity: finalizeRunMutation.isPending ? 0.5 : 1 }}>
                      {finalizeRunMutation.isPending ? <ActivityIndicator size="small" color="#fff" /> : <Text style={{ color: '#fff', fontSize: 11, fontWeight: '700' }}>Confirm finalization</Text>}
                    </Pressable>
                  </View>
                </View>
              ) : (
                <Pressable onPress={() => setConfirmFinalize(true)} style={{ alignSelf: 'flex-start', marginTop: 10, paddingHorizontal: 12, paddingVertical: 8, borderRadius: 9, backgroundColor: NAVY }}>
                  <Text style={{ color: '#fff', fontSize: 11, fontWeight: '700' }}>Review and finalize payroll</Text>
                </Pressable>
              ))}
            </>
          ) : (
            <>
              <Text style={{ fontSize: 12, color: MUTED, marginTop: 4, lineHeight: 18 }}>
                Prepare a fixed review draft using completed approved shifts and current staff pay rules.
              </Text>
              <Pressable onPress={() => createRunMutation.mutate()} disabled={createRunMutation.isPending || approvedCount === 0 || runQuery.isLoading || runQuery.isError}
                style={{ alignSelf: 'flex-start', marginTop: 10, paddingHorizontal: 12, paddingVertical: 8, borderRadius: 9, backgroundColor: BLUE, opacity: createRunMutation.isPending || approvedCount === 0 || runQuery.isLoading || runQuery.isError ? 0.5 : 1 }}>
                {createRunMutation.isPending ? <ActivityIndicator size="small" color="#fff" /> : <Text style={{ color: '#fff', fontSize: 11, fontWeight: '700' }}>Prepare payroll review</Text>}
              </Pressable>
              {approvedCount === 0 && <Text style={{ color: AMBER, fontSize: 11, marginTop: 6 }}>Approve at least one completed shift first.</Text>}
            </>
          )}
        </View>
      )}

      {/* Hero wages card */}
      <View style={[pr.heroCard, { marginHorizontal: 16, marginBottom: 12 }]}>
        <View style={pr.heroCircle1} /><View style={pr.heroCircle2} />
        <Text style={pr.heroLabel}>{run ? 'SNAPSHOTTED APPROVED PAYABLE WAGES' : 'APPROVED PAYABLE WAGES PREVIEW'}</Text>
        <Text style={pr.heroAmount}>{run ? fmtAUD(run.actualPayableCents) : fmtAUD(totalGross)}</Text>
        <View style={{ flexDirection: 'row', gap: 24, marginTop: 10 }}>
          {([
            [formatHours(totalHours), 'Total Hours'],
            [`${payrollSummary.length} staff`, 'Employees'],
            [pending > 0 ? `${pending} Pending` : 'All Clear', pending > 0 ? 'Need Review' : 'Status'],
          ] as const).map(([val, lbl]) => (
            <View key={lbl}>
              <Text style={pr.heroStatVal}>{val}</Text>
              <Text style={pr.heroStatLbl}>{lbl}</Text>
            </View>
          ))}
        </View>
        {!isManager && (
          <View style={{ flexDirection: 'row', gap: 8, marginTop: 14 }}>
            <Pressable onPress={downloadAllPaySlips} disabled={exporting || payrollSummary.length === 0 || run?.status !== 'finalized'}
              style={[pr.heroBtn, { backgroundColor: BLUE, opacity: (exporting || payrollSummary.length === 0 || run?.status !== 'finalized') ? 0.5 : 1 }]}>
              {exporting
                ? <ActivityIndicator size="small" color="#fff" />
                : <><Feather name="download" size={13} color="#fff" /><Text style={pr.heroBtnText}>Finalized Pay Slips</Text></>}
            </Pressable>
          </View>
        )}
      </View>

      {/* Staff pay cards */}
      <View style={{ paddingHorizontal: 16, gap: 10 }}>
        <Text style={{ fontSize: 11, fontWeight: '700', color: MUTED, letterSpacing: 0.8, marginBottom: 2 }}>STAFF PAY SUMMARY</Text>

        {payrollSummary.length === 0 && (
          <View style={sc.empty}>
            <Feather name="dollar-sign" size={36} color={BORDER} />
            <Text style={sc.emptyTitle}>No completed shifts</Text>
            <Text style={sc.emptySub}>Clock-out times are needed to calculate pay.</Text>
          </View>
        )}

        {payrollSummary.map((s) => {
          const hasAllApproved = s.pendingShifts === 0;
          const staffShifts    = rangeShifts.filter(sh => sh.userId === s.userId && sh.clockOut);
          const rateCents      = staffShifts[0]?.hourlyRateCents ?? 0;
          const taxEstPerson   = Math.round(s.totalPayCents * 0.2);
          const netPerson      = s.totalPayCents - taxEstPerson;
          const isExporting    = exportingId === s.userId;

          return (
            <View key={s.userId} style={pr.staffCard}>
              {/* Header */}
              <View style={pr.staffHeader}>
                <View style={[py.avatar, { backgroundColor: hasAllApproved ? GREEN + '20' : AMBER + '20' }]}>
                  <Text style={[py.avatarText, { color: hasAllApproved ? GREEN : AMBER }]}>{initials(s.name)}</Text>
                </View>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text style={pr.staffName} numberOfLines={1}>{s.name}</Text>
                  <Text style={pr.staffSub}>{capitalize(s.position)} · {rateCents ? `$${(rateCents/100).toFixed(2)}/hr` : 'No rate'}</Text>
                </View>
                <View style={{ alignItems: 'flex-end', flexShrink: 0 }}>
                  <Text style={pr.staffGross}>{s.hasRate ? fmtAUD(s.totalPayCents) : '—'}</Text>
                  <View style={[pr.statusBadge, {
                    backgroundColor: hasAllApproved ? GREEN + '15' : AMBER + '15',
                    borderColor:     hasAllApproved ? GREEN + '40' : AMBER + '40',
                  }]}>
                    <Text style={[pr.statusBadgeText, { color: hasAllApproved ? GREEN : AMBER }]}>
                      {hasAllApproved ? 'Approved' : `${s.pendingShifts} pending`}
                    </Text>
                  </View>
                </View>
              </View>

              {/* Breakdown */}
              <View style={pr.breakdownRow}>
                {([
                  { label: 'Hours',   val: `${s.totalHours.toFixed(1)}h`, color: TEXT },
                  { label: 'Tax Est.',val: s.hasRate ? fmtAUD(taxEstPerson) : '—', color: RED },
                  { label: 'Net Pay', val: s.hasRate ? fmtAUD(netPerson)    : '—', color: GREEN },
                  { label: 'Shifts',  val: `${s.approvedShifts + s.pendingShifts}`, color: TEXT },
                ] as const).map((item, j) => (
                  <View key={item.label} style={[pr.breakdownItem, j < 3 && { borderRightWidth: StyleSheet.hairlineWidth, borderRightColor: BORDER }]}>
                    <Text style={pr.breakdownLabel}>{item.label}</Text>
                    <Text style={[pr.breakdownValue, { color: item.color }]}>{item.val}</Text>
                  </View>
                ))}
              </View>

              {/* Actions */}
              {!isManager && (
                <View style={pr.actionsRow}>
                  <Pressable onPress={() => downloadPaySlip(s)} disabled={isExporting || run?.status !== 'finalized'}
                    style={[pr.actionBtn, { flex: 1, borderColor: BLUE, backgroundColor: BLUE + '10', opacity: isExporting || run?.status !== 'finalized' ? 0.5 : 1 }]}>
                    {isExporting
                      ? <ActivityIndicator size="small" color={BLUE} />
                      : <><Feather name="download" size={13} color={BLUE} /><Text style={[pr.actionBtnText, { color: BLUE }]}>Pay Slip PDF</Text></>}
                  </Pressable>
                  {s.pendingShifts > 0 && (
                    <View style={[pr.actionBtn, { borderColor: AMBER + '60', backgroundColor: AMBER + '10' }]}>
                      <Feather name="alert-circle" size={13} color={AMBER} />
                      <Text style={[pr.actionBtnText, { color: AMBER }]}>{s.pendingShifts} to approve</Text>
                    </View>
                  )}
                </View>
              )}
            </View>
          );
        })}

        {/* Totals */}
        {payrollSummary.length > 0 && (
          <View style={pr.totalsCard}>
            {([
              { label: 'Total Hours Worked',   val: formatHours(totalHours), color: TEXT },
              { label: 'Estimated Tax (20%)',   val: fmtAUD(taxEst),         color: RED },
              { label: 'Superannuation (11%)',  val: fmtAUD(superAmt),       color: BLUE },
              { label: 'Net Payroll (Est.)',     val: fmtAUD(netPay),         color: GREEN },
            ] as const).map((item, i) => (
              <View key={item.label} style={[pr.totalsRow, i > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: BORDER }]}>
                <Text style={pr.totalsLabel}>{item.label}</Text>
                <Text style={[pr.totalsValue, { color: item.color }]}>{item.val}</Text>
              </View>
            ))}
            <View style={[pr.totalsRow, { borderTopWidth: 1, borderTopColor: BORDER, backgroundColor: NAVY + '07' }]}>
              <Text style={[pr.totalsLabel, { fontSize: 14, fontWeight: '700', color: NAVY }]}>GROSS TOTAL</Text>
              <Text style={[pr.totalsValue, { fontSize: 17, color: NAVY }]}>{fmtAUD(totalGross)}</Text>
            </View>
          </View>
        )}

        {/* Compliance notice */}
        <View style={pr.complianceCard}>
          <Feather name="info" size={14} color={BLUE} />
          <View style={{ flex: 1 }}>
            <Text style={pr.complianceTitle}>Super & Entitlements</Text>
            <Text style={pr.complianceSub}>SGC super at 11%. Verify award rates and leave accrual before exporting to payroll. Tax estimates are indicative only.</Text>
          </View>
        </View>
      </View>
    </ScrollView>
  );
}

const pr = StyleSheet.create({
  periodChip:      { paddingHorizontal: 14, paddingVertical: 7, borderRadius: 20, borderWidth: 1, borderColor: BORDER, backgroundColor: CARD },
  periodChipText:  { fontSize: 12, fontWeight: '600' },
  heroCard:        { backgroundColor: NAVY, borderRadius: 18, padding: 20, position: 'relative', overflow: 'hidden' },
  heroCircle1:     { position: 'absolute', right: -20, top: -20, width: 120, height: 120, borderRadius: 60, backgroundColor: 'rgba(255,255,255,0.06)' },
  heroCircle2:     { position: 'absolute', right: 20, bottom: -30, width: 90, height: 90, borderRadius: 45, backgroundColor: 'rgba(255,255,255,0.04)' },
  heroLabel:       { fontSize: 10, fontWeight: '700', color: 'rgba(255,255,255,0.5)', letterSpacing: 1, marginBottom: 4, textTransform: 'uppercase' },
  heroAmount:      { fontSize: 36, fontWeight: '800', color: '#fff', letterSpacing: -1 },
  heroStatVal:     { fontSize: 14, fontWeight: '700', color: '#fff' },
  heroStatLbl:     { fontSize: 10, color: 'rgba(255,255,255,0.5)', marginTop: 1 },
  heroBtn:         { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 5, paddingVertical: 9, borderRadius: 10 },
  heroBtnText:     { color: '#fff', fontSize: 12, fontWeight: '700' },
  staffCard:       { backgroundColor: CARD, borderRadius: 14, borderWidth: 1, borderColor: BORDER, overflow: 'hidden' },
  staffHeader:     { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 14, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: BORDER },
  staffName:       { fontSize: 14, fontWeight: '700', color: TEXT },
  staffSub:        { fontSize: 11, color: MUTED, marginTop: 1 },
  staffGross:      { fontSize: 15, fontWeight: '800', color: NAVY },
  statusBadge:     { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 8, paddingVertical: 3, borderRadius: 8, borderWidth: 1, marginTop: 3 },
  statusBadgeText: { fontSize: 10, fontWeight: '700' },
  breakdownRow:    { flexDirection: 'row', borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: BORDER },
  breakdownItem:   { flex: 1, padding: 10, alignItems: 'center' },
  breakdownLabel:  { fontSize: 8, fontWeight: '700', color: MUTED, letterSpacing: 0.5, textTransform: 'uppercase', marginBottom: 2 },
  breakdownValue:  { fontSize: 12, fontWeight: '700' },
  actionsRow:      { flexDirection: 'row', gap: 8, padding: 10 },
  actionBtn:       { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 5, paddingVertical: 8, paddingHorizontal: 12, borderRadius: 9, borderWidth: 1 },
  actionBtnText:   { fontSize: 12, fontWeight: '600' },
  totalsCard:      { backgroundColor: CARD, borderRadius: 14, borderWidth: 1, borderColor: BORDER, overflow: 'hidden' },
  totalsRow:       { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 12, paddingHorizontal: 14 },
  totalsLabel:     { fontSize: 12, fontWeight: '600', color: MUTED },
  totalsValue:     { fontSize: 14, fontWeight: '700' },
  complianceCard:  { flexDirection: 'row', alignItems: 'flex-start', gap: 10, backgroundColor: BLUE + '08', borderRadius: 12, padding: 12, borderWidth: 1, borderColor: BLUE + '25' },
  complianceTitle: { fontSize: 12, fontWeight: '700', color: BLUE, marginBottom: 2 },
  complianceSub:   { fontSize: 11, color: MUTED, lineHeight: 16 },
});

// ── Staff Picker Overlay (avoids nested <Modal> glitches on Safari / iOS) ─────
function StaffPickerModal({ visible, staff, onSelect, onClose }: {
  visible: boolean;
  staff: Array<{ id: string; name: string; role: string; position?: string | null }>;
  onSelect: (s: { id: string; name: string; role: string; position?: string | null }) => void;
  onClose: () => void;
}) {
  const insets = useSafeAreaInsets();
  if (!visible) return null;
  return (
    <View style={[StyleSheet.absoluteFillObject, { zIndex: 100, backgroundColor: BG }]}>
      <View style={{ flex: 1, backgroundColor: BG }}>
        <View style={[sp.header, { paddingTop: insets.top + 12 }]}>
          <Text style={sp.title}>Select Team Member</Text>
          <Pressable onPress={onClose} style={sp.closeBtn}>
            <Feather name="x" size={18} color={TEXT} />
          </Pressable>
        </View>
        <FlatList
          data={staff}
          keyExtractor={i => i.id}
          contentContainerStyle={{ padding: 16, gap: 8, paddingBottom: 40 }}
          renderItem={({ item }) => (
            <Pressable onPress={() => { onSelect(item); onClose(); }}
              style={({ pressed }) => [sp.row, pressed && { opacity: 0.7 }]}>
              <View style={sp.avatar}>
                <Text style={sp.avatarText}>{initials(item.name)}</Text>
              </View>
              <View style={{ flex: 1 }}>
                <Text style={sp.name}>{item.name}</Text>
                <Text style={sp.role}>{capitalize(item.position ?? item.role)}</Text>
              </View>
              <Feather name="chevron-right" size={16} color={MUTED} />
            </Pressable>
          )}
        />
      </View>
    </View>
  );
}
const sp = StyleSheet.create({
  header:     { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 20, paddingBottom: 16, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: BORDER },
  title:      { fontSize: 18, fontWeight: '700', color: TEXT },
  closeBtn:   { width: 32, height: 32, borderRadius: 16, backgroundColor: '#F0F0F0', alignItems: 'center', justifyContent: 'center' },
  row:        { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: CARD, borderRadius: 14, padding: 14, borderWidth: 1, borderColor: BORDER },
  avatar:     { width: 40, height: 40, borderRadius: 20, backgroundColor: INDIGO + '18', alignItems: 'center', justifyContent: 'center' },
  avatarText: { fontSize: 14, fontWeight: '700', color: INDIGO },
  name:       { fontSize: 15, fontWeight: '600', color: TEXT },
  role:       { fontSize: 12, color: MUTED, marginTop: 1 },
});

// ── Add / Edit Timesheet or Roster Shift Modal ────────────────────────────────
function TimesheetModal({ mode, target = 'timesheet', shift, rosterShift, staffList, isManager, visible, onClose, onSaved }: {
  mode: 'add' | 'edit';
  target?: 'timesheet' | 'roster';
  shift?: DirectorShift | null;
  rosterShift?: RosterShift | null;
  staffList: Array<{ id: string; name: string; role: string; position?: string | null }>;
  isManager: boolean;
  visible: boolean;
  onClose: () => void;
  onSaved: (savedDate?: Date) => void;
}) {
  const insets = useSafeAreaInsets();
  const qc = useQueryClient();

  // Form state
  const [selectedStaff, setSelectedStaff] = useState<{ id: string; name: string; role: string; position?: string | null } | null>(null);
  const [selectedDate,  setSelectedDate]  = useState<Date | null>(null);
  const [startHHMM,     setStartHHMM]     = useState('09:00');
  const [endHHMM,       setEndHHMM]       = useState('17:00');
  const [breakMins,     setBreakMins]      = useState(0);
  const [calOpen,       setCalOpen]        = useState(false);
  const [showStaffPick, setShowStaffPick]  = useState(false);
  const [showStartPick, setShowStartPick]  = useState(false);
  const [showEndPick,   setShowEndPick]    = useState(false);
  const [saving,        setSaving]         = useState(false);
  const [deleting,      setDeleting]       = useState(false);
  const [confirmDelete, setConfirmDelete]  = useState(false);
  const [formError,     setFormError]      = useState<string | null>(null);

  React.useEffect(() => {
    if (!visible) return;
    if (mode === 'edit' && target === 'roster' && rosterShift) {
      const s = staffList.find(x => x.id === rosterShift.userId);
      setSelectedStaff(s ?? {
        id: rosterShift.userId,
        name: rosterShift.userName ?? 'Unknown',
        role: rosterShift.role ?? 'crew',
        position: rosterShift.role ?? undefined,
      });
      const [y, m, d] = rosterShift.date.split('-').map(Number);
      setSelectedDate(new Date(y, m - 1, d, 12, 0, 0));
      setStartHHMM(rosterShift.startTime);
      setEndHHMM(rosterShift.endTime);
      setBreakMins(0);
    } else if (mode === 'edit' && shift) {
      const s = staffList.find(x => x.id === shift.userId);
      setSelectedStaff(s ?? { id: shift.userId, name: shift.name ?? 'Unknown', role: 'staff', position: shift.position ?? undefined });
      setSelectedDate(new Date(shift.clockIn));
      setStartHHMM(isoToHHMM(shift.clockIn));
      setEndHHMM(shift.clockOut ? isoToHHMM(shift.clockOut) : '17:00');
      setBreakMins(shift.unpaidBreakMins ?? 0);
    } else {
      setSelectedStaff(null);
      setSelectedDate(new Date());
      setStartHHMM('09:00');
      setEndHHMM('17:00');
      setBreakMins(0);
    }
    setCalOpen(false);
    setShowStaffPick(false);
    setShowStartPick(false);
    setShowEndPick(false);
    setConfirmDelete(false);
    setFormError(null);
  }, [visible, mode, target, shift, rosterShift]);

  // Compute total hours badge
  const totalHoursDisplay = useMemo(() => {
    if (!selectedDate) return null;
    const base = new Date(selectedDate);
    const [sh, sm] = startHHMM.split(':').map(Number);
    const [eh, em] = endHHMM.split(':').map(Number);
    base.setHours(sh, sm, 0, 0);
    const end = new Date(base);
    end.setHours(eh, em, 0, 0);
    const diffMs = end.getTime() - base.getTime();
    if (diffMs <= 0) return null;
    const totalMins = Math.max(0, diffMs / 60000 - breakMins);
    return formatHours(totalMins / 60);
  }, [selectedDate, startHHMM, endHHMM, breakMins]);

  const canSave = !!selectedStaff && !!selectedDate && !!startHHMM && !!endHHMM;

  const approve = useMutation({
    mutationFn: (a: boolean) => api.director.updateShift(shift!.id, { approve: a }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['director-timesheets'] });
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      onSaved();
    },
    onError: (e: unknown) => Alert.alert('Error', getErrorMessage(e, 'Could not update approval.')),
  });

  const handleSave = async () => {
    if (!canSave || !selectedDate) return;
    setFormError(null);
    const base = new Date(selectedDate);
    const [sh, sm] = startHHMM.split(':').map(Number);
    const [eh, em] = endHHMM.split(':').map(Number);
    base.setHours(sh, sm, 0, 0);
    const endDate = new Date(base);
    endDate.setHours(eh, em, 0, 0);
    if (endDate <= base) {
      setFormError('End time must be after start time.');
      if (Platform.OS !== 'web') Alert.alert('Invalid times', 'End time must be after start time.');
      return;
    }
    setSaving(true);
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    try {
      const dateStr = base.toLocaleDateString('en-CA', { timeZone: 'Australia/Sydney' });
      if (mode === 'add' && target === 'roster') {
        await api.director.rosterCreate({
          userId: selectedStaff!.id,
          date: dateStr,
          startTime: startHHMM,
          endTime: endHHMM,
          role: selectedStaff!.position ?? selectedStaff!.role ?? 'crew',
        });
        await qc.invalidateQueries({ queryKey: ['director-roster'] });
      } else if (mode === 'edit' && target === 'roster' && rosterShift) {
        await api.director.rosterUpdate(rosterShift.id, {
          userId: selectedStaff!.id,
          date: dateStr,
          startTime: startHHMM,
          endTime: endHHMM,
          role: selectedStaff!.position ?? selectedStaff!.role ?? 'crew',
        });
        await qc.invalidateQueries({ queryKey: ['director-roster'] });
      } else if (mode === 'add') {
        await api.director.createTimesheet({
          userId: selectedStaff!.id,
          clockIn: base.toISOString(),
          clockOut: endDate.toISOString(),
          unpaidBreakMins: breakMins,
        });
        await qc.invalidateQueries({ queryKey: ['director-timesheets'] });
      } else {
        await api.director.updateShift(shift!.id, {
          clockIn: base.toISOString(),
          clockOut: endDate.toISOString(),
          unpaidBreakMins: breakMins,
        });
        await qc.invalidateQueries({ queryKey: ['director-timesheets'] });
      }
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      onSaved(base);
    } catch (e: unknown) {
      const msg = getErrorMessage(e, 'Could not save shift.');
      setFormError(msg);
      if (Platform.OS !== 'web') Alert.alert('Error', msg);
    } finally { setSaving(false); }
  };

  const handleDelete = async () => {
    const targetId = target === 'roster' ? rosterShift?.id : shift?.id;
    if (!targetId) return;
    if (!confirmDelete) {
      setConfirmDelete(true);
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
      return;
    }
    setFormError(null);
    setDeleting(true);
    try {
      if (target === 'roster') {
        await api.director.rosterDelete(targetId);
        await qc.invalidateQueries({ queryKey: ['director-roster'] });
      } else {
        await api.director.deleteTimesheet(targetId);
        await qc.invalidateQueries({ queryKey: ['director-timesheets'] });
      }
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      setConfirmDelete(false);
      onSaved();
    } catch (e: unknown) {
      const msg = getErrorMessage(e, target === 'roster' ? 'Could not remove roster shift.' : 'Could not delete timesheet.');
      setFormError(msg);
      if (Platform.OS !== 'web') Alert.alert('Error', msg);
    } finally { setDeleting(false); }
  };

  const isRosterEdit = mode === 'edit' && target === 'roster';
  const isApproved = mode === 'edit' && target !== 'roster' && !!shift?.approvedAt;
  const isActive   = mode === 'edit' && target !== 'roster' && !shift?.clockOut;
  const staffPosition = selectedStaff
    ? (selectedStaff.position ?? capitalize(selectedStaff.role))
    : null;

  return (
    <Modal visible={visible} animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose}>
      <KeyboardAvoidingView style={{ flex: 1, backgroundColor: BG }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        {/* Header */}
        <View style={[tm.header, { paddingTop: insets.top + 12 }]}>
          <Pressable onPress={onClose} style={tm.closeBtn}>
            <Feather name="x" size={18} color={TEXT} />
          </Pressable>
          <Text style={tm.title}>
            {mode === 'edit'
              ? (target === 'roster' ? 'Edit Roster Shift' : 'Edit Timesheet')
              : (target === 'roster' ? 'Add Roster Shift' : 'Add Timesheet')}
          </Text>
          <View style={{ width: 32 }} />
        </View>

        <ScrollView contentContainerStyle={{ padding: 20, gap: 12, paddingBottom: 60 }} showsVerticalScrollIndicator={false}>
          {formError && (
            <View style={[tm.statusBanner, { backgroundColor: '#FEF2F2', borderColor: '#FCA5A5' }]}>
              <Feather name="alert-circle" size={15} color="#DC2626" />
              <Text style={[tm.statusBannerText, { color: '#DC2626', flex: 1 }]}>{formError}</Text>
            </View>
          )}
          {/* Status banner (edit mode) */}
          {mode === 'edit' && isRosterEdit && rosterShift && (
            <View style={[tm.statusBanner, {
              backgroundColor: rosterShift.isConfirmed ? '#DCFCE7' : '#EBF8FF',
              borderColor:     rosterShift.isConfirmed ? GREEN     : BLUE,
            }]}>
              <Feather name={rosterShift.isConfirmed ? 'check-circle' : 'calendar'}
                size={15} color={rosterShift.isConfirmed ? GREEN : BLUE} />
              <Text style={[tm.statusBannerText, { color: rosterShift.isConfirmed ? GREEN : BLUE }]}>
                {rosterShift.isConfirmed ? 'Confirmed by staff' : 'Rostered'}
              </Text>
            </View>
          )}
          {mode === 'edit' && !isRosterEdit && (
            <View style={[tm.statusBanner, {
              backgroundColor: isActive ? '#EBF8FF' : isApproved ? '#DCFCE7' : '#FFF7ED',
              borderColor:     isActive ? BLUE     : isApproved ? GREEN     : AMBER,
            }]}>
              <Feather name={isActive ? 'zap' : isApproved ? 'check-circle' : 'clock'}
                size={15} color={isActive ? BLUE : isApproved ? GREEN : AMBER} />
              <Text style={[tm.statusBannerText, { color: isActive ? BLUE : isApproved ? GREEN : AMBER }]}>
                {isActive ? 'Currently clocked in' : isApproved ? 'Approved' : 'Pending approval'}
              </Text>
            </View>
          )}

          {/* Rows card */}
          <View style={tm.card}>
            {/* Team Member */}
            <Pressable onPress={() => setShowStaffPick(true)}
              style={[tm.row, { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: BORDER }]}>
              <View style={tm.rowLeft}>
                <Feather name="user" size={16} color={MUTED} />
                <Text style={[tm.rowLabel, !selectedStaff && { color: MUTED }]}>
                  {selectedStaff ? selectedStaff.name : 'Select Team Member'}
                </Text>
              </View>
              <Feather name="chevron-right" size={16} color={MUTED} />
            </Pressable>

            {/* Date */}
            <Pressable
              onPress={() => { setCalOpen(o => !o); Haptics.selectionAsync(); }}
              style={[tm.row, { borderBottomWidth: calOpen ? 0 : StyleSheet.hairlineWidth, borderBottomColor: BORDER }]}
            >
              <View style={tm.rowLeft}>
                <Feather name="calendar" size={16} color={MUTED} />
                <Text style={[tm.rowLabel, !selectedDate && { color: MUTED }]}>
                  {selectedDate ? fmtDateRow(selectedDate) : 'Select Date'}
                </Text>
              </View>
              <Feather name={calOpen ? 'chevron-up' : 'chevron-down'} size={16} color={MUTED} />
            </Pressable>
            {calOpen && (
              <View style={{ paddingHorizontal: 4, paddingTop: 8, paddingBottom: 4, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: BORDER }}>
                <InlineCalendarPicker
                  selectedDate={selectedDate}
                  onSelectDate={d => { setSelectedDate(d); setCalOpen(false); Haptics.selectionAsync(); }}
                  accentColor={INDIGO}
                />
              </View>
            )}

            {/* Time range */}
            <View style={[tm.row, { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: BORDER }]}>
              <View style={tm.rowLeft}>
                <Feather name="clock" size={16} color={MUTED} />
                <Pressable onPress={() => setShowStartPick(true)} style={tm.timePill}>
                  <Text style={tm.timePillText}>{fmtTimePill(startHHMM)}</Text>
                </Pressable>
                <Text style={{ color: MUTED, fontSize: 13 }}>→</Text>
                <Pressable onPress={() => setShowEndPick(true)} style={tm.timePill}>
                  <Text style={tm.timePillText}>{fmtTimePill(endHHMM)}</Text>
                </Pressable>
              </View>
              {totalHoursDisplay && (
                <View style={tm.hoursBadge}>
                  <Text style={tm.hoursBadgeText}>{totalHoursDisplay}</Text>
                </View>
              )}
            </View>

            {/* Role (auto-filled, read-only) */}
            <View style={[tm.row, { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: BORDER }]}>
              <View style={tm.rowLeft}>
                <Feather name="briefcase" size={16} color={MUTED} />
                <Text style={[tm.rowLabel, !staffPosition && { color: MUTED }]}>
                  {staffPosition ? `${capitalize(staffPosition)}, Butterfield` : 'Role · auto-filled'}
                </Text>
              </View>
            </View>

            {/* Break (timesheets only) */}
            {target !== 'roster' && (
              <View style={tm.row}>
                <View style={tm.rowLeft}>
                  <Feather name="coffee" size={16} color={MUTED} />
                  <Text style={tm.rowLabel}>Meal Break</Text>
                </View>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                  <Pressable onPress={() => setBreakMins(b => Math.max(0, b - 5))} hitSlop={8}
                    style={tm.breakAdj}>
                    <Feather name="minus" size={14} color={INDIGO} />
                  </Pressable>
                  <Text style={tm.breakLabel}>{breakMins}m</Text>
                  <Pressable onPress={() => setBreakMins(b => b + 5)} hitSlop={8}
                    style={tm.breakAdj}>
                    <Feather name="plus" size={14} color={INDIGO} />
                  </Pressable>
                </View>
              </View>
            )}
          </View>

          {/* Approve / Unapprove (edit only, completed timesheet shifts) */}
          {mode === 'edit' && !isRosterEdit && !isActive && (
            <View style={[tm.card, { padding: 16 }]}>
              <Text style={tm.sectionLabel}>APPROVAL</Text>
              <Text style={[tm.approvalHint, { color: MUTED }]}>
                {isApproved
                  ? 'This shift is approved. Unapprove if corrections are needed.'
                  : 'Review and approve this shift to confirm hours for payroll.'}
              </Text>
              <View style={{ flexDirection: 'row', gap: 10, marginTop: 14 }}>
                <Pressable
                  onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium); approve.mutate(true); }}
                  disabled={approve.isPending}
                  style={[tm.approveBtn, { backgroundColor: isApproved ? '#DCFCE7' : BG, borderColor: isApproved ? GREEN : BORDER }]}>
                  {approve.isPending && !isApproved
                    ? <ActivityIndicator size="small" color={GREEN} />
                    : <><Feather name="check" size={15} color={GREEN} /><Text style={[tm.approveBtnText, { color: GREEN }]}>Approve</Text></>}
                </Pressable>
                <Pressable
                  onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium); approve.mutate(false); }}
                  disabled={approve.isPending}
                  style={[tm.approveBtn, { backgroundColor: !isApproved ? '#FFF7ED' : BG, borderColor: !isApproved ? AMBER : BORDER }]}>
                  {approve.isPending && isApproved
                    ? <ActivityIndicator size="small" color={AMBER} />
                    : <><Feather name="rotate-ccw" size={15} color={AMBER} /><Text style={[tm.approveBtnText, { color: AMBER }]}>Unapprove</Text></>}
                </Pressable>
              </View>
            </View>
          )}
        </ScrollView>

        {/* Footer: Delete (edit + director or roster) + Save */}
        <View style={[tm.footer, { paddingBottom: insets.bottom + 16, gap: 10 }]}>
          {mode === 'edit' && (isRosterEdit || !isManager) && (
            confirmDelete ? (
              <View style={{ flexDirection: 'row', gap: 10 }}>
                <Pressable onPress={() => setConfirmDelete(false)} disabled={deleting}
                  style={[tm.saveBtn, { flex: 1, backgroundColor: CARD, borderWidth: 1, borderColor: BORDER }]}>
                  <Text style={[tm.saveBtnText, { color: TEXT }]}>Cancel</Text>
                </Pressable>
                <Pressable onPress={handleDelete} disabled={deleting}
                  style={[tm.saveBtn, { flex: 1, backgroundColor: '#DC2626', opacity: deleting ? 0.6 : 1 }]}>
                  {deleting
                    ? <ActivityIndicator color="#fff" size="small" />
                    : <Text style={tm.saveBtnText}>Confirm Remove</Text>}
                </Pressable>
              </View>
            ) : (
              <Pressable onPress={handleDelete} disabled={deleting}
                style={[tm.saveBtn, { backgroundColor: '#FEF2F2', borderWidth: 1, borderColor: '#FCA5A5', opacity: deleting ? 0.5 : 1 }]}>
                <Text style={[tm.saveBtnText, { color: '#DC2626' }]}>Remove from Shift</Text>
              </Pressable>
            )
          )}
          {!confirmDelete && (
            <Pressable onPress={handleSave} disabled={!canSave || saving}
              style={[tm.saveBtn, { opacity: (!canSave || saving) ? 0.5 : 1, backgroundColor: INDIGO }]}>
              {saving
                ? <ActivityIndicator color="#fff" size="small" />
                : <Text style={tm.saveBtnText}>{mode === 'edit' ? 'Save Changes' : target === 'roster' ? 'Add Shift' : 'Add'}</Text>}
            </Pressable>
          )}
        </View>
      </KeyboardAvoidingView>

      <StaffPickerModal
        visible={showStaffPick}
        staff={staffList}
        onSelect={s => setSelectedStaff(s)}
        onClose={() => setShowStaffPick(false)}
      />
      <TimeWheelPicker
        visible={showStartPick}
        initialHHMM={startHHMM}
        onConfirm={setStartHHMM}
        onClose={() => setShowStartPick(false)}
        accentColor={INDIGO}
        useModal={false}
      />
      <TimeWheelPicker
        visible={showEndPick}
        initialHHMM={endHHMM}
        onConfirm={setEndHHMM}
        onClose={() => setShowEndPick(false)}
        accentColor={INDIGO}
        useModal={false}
      />
    </Modal>
  );
}

// ── Bulk Add Shifts Modal (Web Only) ──────────────────────────────────────────
const BULK_TIME_PRESETS = [
  { label: '6am–2pm',  start: '06:00', end: '14:00' },
  { label: '7am–3pm',  start: '07:00', end: '15:00' },
  { label: '9am–5pm',  start: '09:00', end: '17:00' },
  { label: '11am–7pm', start: '11:00', end: '19:00' },
] as const;

function dateToYMD(d: Date): string {
  return d.toISOString().slice(0, 10);
}

function fmtYmdShort(ymd: string): string {
  return new Date(`${ymd}T00:00:00.000Z`).toLocaleDateString('en-AU', {
    timeZone: 'Australia/Sydney',
    weekday: 'short',
    day: 'numeric',
    month: 'short',
  });
}

function calcShiftHoursLabel(startHHMM: string, endHHMM: string, breakMins: number): string | null {
  const [sh, sm] = startHHMM.split(':').map(Number);
  const [eh, em] = endHHMM.split(':').map(Number);
  const diffMins = (eh! * 60 + em!) - (sh! * 60 + sm!);
  if (diffMins <= 0) return null;
  const netMins = Math.max(0, diffMins - breakMins);
  return formatHours(netMins / 60);
}

type BulkShiftSpec = { start: string; end: string; breakMins: number };
type BulkPickerTarget = { key: string; field: 'start' | 'end'; current: string };

function BulkAddModal({ target, staffList, visible, onClose, onSaved }: {
  target: 'roster' | 'timesheet';
  staffList: Array<{ id: string; name: string; role: string; position?: string | null }>;
  visible: boolean;
  onClose: () => void;
  onSaved: (firstDate?: Date) => void;
}) {
  const qc = useQueryClient();
  const [selectedStaffIds, setSelectedStaffIds] = useState<string[]>([]);
  const [selectedDates, setSelectedDates]       = useState<string[]>([]);
  const [weekOffset, setWeekOffset]             = useState(0);
  const [defaultStart, setDefaultStart]         = useState('09:00');
  const [defaultEnd, setDefaultEnd]             = useState('17:00');
  const [defaultBreakMins, setDefaultBreakMins] = useState(0);
  const [overrides, setOverrides]               = useState<Record<string, BulkShiftSpec>>({});
  const [excludedKeys, setExcludedKeys]         = useState<Record<string, true>>({});
  const [activePicker, setActivePicker]         = useState<BulkPickerTarget | null>(null);
  const [saving, setSaving]                     = useState(false);
  const [formError, setFormError]               = useState<string | null>(null);

  React.useEffect(() => {
    if (!visible) return;
    setSelectedStaffIds([]);
    setSelectedDates([]);
    setWeekOffset(0);
    setDefaultStart('09:00');
    setDefaultEnd('17:00');
    setDefaultBreakMins(0);
    setOverrides({});
    setExcludedKeys({});
    setActivePicker(null);
    setFormError(null);
  }, [visible, target]);

  const weekStart = useMemo(() => {
    const d = getMondayOfWeek(0);
    d.setUTCDate(d.getUTCDate() + weekOffset * 7);
    return d;
  }, [weekOffset]);

  const weekDays = useMemo(() => Array.from({ length: 7 }, (_, i) => {
    const d = new Date(weekStart);
    d.setUTCDate(d.getUTCDate() + i);
    return { date: d, ymd: dateToYMD(d), dayName: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'][i]! };
  }), [weekStart]);

  const weekLabel = `${formatDate(weekDays[0]!.date)} – ${formatDate(weekDays[6]!.date)}`;

  const toggleStaff = (id: string) => {
    setFormError(null);
    setSelectedStaffIds(prev => {
      const adding = !prev.includes(id);
      if (adding) {
        setExcludedKeys(ex => {
          const next = { ...ex };
          for (const k of Object.keys(next)) {
            if (k.startsWith(`${id}::`)) delete next[k];
          }
          return next;
        });
      }
      return adding ? [...prev, id] : prev.filter(x => x !== id);
    });
  };

  const toggleDate = (ymd: string) => {
    setFormError(null);
    setSelectedDates(prev => {
      const adding = !prev.includes(ymd);
      if (adding) {
        setExcludedKeys(ex => {
          const next = { ...ex };
          for (const k of Object.keys(next)) {
            if (k.endsWith(`::${ymd}`)) delete next[k];
          }
          return next;
        });
      }
      return adding ? [...prev, ymd].sort() : prev.filter(x => x !== ymd);
    });
  };

  const applyWeekPreset = (indices: number[]) => {
    setFormError(null);
    const presetYmds = indices.map(i => weekDays[i]!.ymd);
    setSelectedDates(prev => {
      const merged = new Set(prev);
      const allPresent = presetYmds.every(y => merged.has(y));
      if (allPresent) {
        presetYmds.forEach(y => merged.delete(y));
      } else {
        presetYmds.forEach(y => merged.add(y));
      }
      return Array.from(merged).sort();
    });
  };

  const getShiftSpec = (uid: string, ymd: string): BulkShiftSpec => {
    const k = `${uid}::${ymd}`;
    return overrides[k] ?? { start: defaultStart, end: defaultEnd, breakMins: defaultBreakMins };
  };

  const updateRowSpec = (key: string, patch: Partial<BulkShiftSpec>) => {
    setFormError(null);
    setOverrides(prev => {
      const base = prev[key] ?? { start: defaultStart, end: defaultEnd, breakMins: defaultBreakMins };
      return { ...prev, [key]: { ...base, ...patch } };
    });
  };

  const applyPresetToPerson = (uid: string, start: string, end: string) => {
    setFormError(null);
    setOverrides(prev => {
      const next = { ...prev };
      for (const ymd of selectedDates) {
        const k = `${uid}::${ymd}`;
        if (excludedKeys[k]) continue;
        const base = next[k] ?? { start: defaultStart, end: defaultEnd, breakMins: defaultBreakMins };
        next[k] = { ...base, start, end };
      }
      return next;
    });
  };

  const excludeRow = (key: string) => {
    setFormError(null);
    setExcludedKeys(prev => ({ ...prev, [key]: true }));
  };

  const groupedByStaff = useMemo(() => {
    const sortedDates = [...selectedDates].sort();
    return selectedStaffIds
      .map(uid => {
        const person = staffList.find(s => s.id === uid);
        if (!person) return null;
        const rows = sortedDates
          .filter(ymd => !excludedKeys[`${uid}::${ymd}`])
          .map(ymd => {
            const key = `${uid}::${ymd}`;
            const spec = overrides[key] ?? { start: defaultStart, end: defaultEnd, breakMins: defaultBreakMins };
            return {
              key,
              userId: uid,
              date: ymd,
              ...spec,
              valid: spec.end > spec.start,
            };
          });
        return { person, rows };
      })
      .filter((g): g is NonNullable<typeof g> => !!g && g.rows.length > 0);
  }, [selectedStaffIds, selectedDates, staffList, excludedKeys, overrides, defaultStart, defaultEnd, defaultBreakMins]);

  const activeRows = useMemo(() => groupedByStaff.flatMap(g => g.rows), [groupedByStaff]);
  const totalCount = activeRows.length;
  const invalidCount = activeRows.filter(r => !r.valid).length;
  const hasCustomOverrides = Object.keys(overrides).length > 0;
  const canSave = totalCount > 0 && totalCount <= 200 && invalidCount === 0;

  const totalBatchHours = useMemo(() => {
    let mins = 0;
    for (const r of activeRows) {
      const [sh, sm] = r.start.split(':').map(Number);
      const [eh, em] = r.end.split(':').map(Number);
      const d = (eh! * 60 + em!) - (sh! * 60 + sm!);
      if (d > 0) mins += Math.max(0, d - (target === 'timesheet' ? r.breakMins : 0));
    }
    return mins > 0 ? formatHours(mins / 60) : null;
  }, [activeRows, target]);

  const handleSave = async () => {
    setFormError(null);
    if (totalCount === 0) {
      setFormError('Select at least one team member and one day.');
      return;
    }
    if (invalidCount > 0) {
      setFormError(`${invalidCount} ${invalidCount === 1 ? 'shift has' : 'shifts have'} an end time before or equal to start time.`);
      return;
    }
    if (totalCount > 200) {
      setFormError('Please add at most 200 shifts per batch.');
      return;
    }

    setSaving(true);
    try {
      const sortedDates = [...new Set(activeRows.map(r => r.date))].sort();
      const [fy, fm, fd] = sortedDates[0]!.split('-').map(Number);
      const firstDate = new Date(fy!, fm! - 1, fd!, 12, 0, 0);

      if (target === 'roster') {
        const entries = activeRows.map(r => {
          const person = staffList.find(s => s.id === r.userId);
          return {
            userId: r.userId,
            date: r.date,
            startTime: r.start,
            endTime: r.end,
            role: person?.position ?? person?.role ?? 'crew',
          };
        });
        await api.director.rosterCreateBulk(entries);
        await qc.invalidateQueries({ queryKey: ['director-roster'] });
      } else {
        const entries = activeRows.map(r => {
          const [y, m, d] = r.date.split('-').map(Number);
          const [sh, sm] = r.start.split(':').map(Number);
          const [eh, em] = r.end.split(':').map(Number);
          const clockIn = new Date(y!, m! - 1, d!, sh!, sm!, 0, 0);
          const clockOut = new Date(y!, m! - 1, d!, eh!, em!, 0, 0);
          return {
            userId: r.userId,
            clockIn: clockIn.toISOString(),
            clockOut: clockOut.toISOString(),
            unpaidBreakMins: r.breakMins,
          };
        });
        await api.director.createTimesheetsBulk(entries);
        await qc.invalidateQueries({ queryKey: ['director-timesheets'] });
      }
      onSaved(firstDate);
    } catch (e: unknown) {
      setFormError(getErrorMessage(e, 'Could not bulk add shifts.'));
    } finally {
      setSaving(false);
    }
  };

  if (Platform.OS !== 'web') return null;

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={bm.backdrop}>
        <View style={bm.sheet}>
          {/* Header */}
          <View style={bm.header}>
            <View>
              <Text style={bm.title}>
                {target === 'roster' ? 'Bulk Add Roster Shifts' : 'Bulk Add Timesheets'}
              </Text>
              <Text style={bm.subtitle}>Pick team members and days, then customise individual shift times below</Text>
            </View>
            <Pressable onPress={onClose} style={tm.closeBtn}>
              <Feather name="x" size={18} color={TEXT} />
            </Pressable>
          </View>

          <ScrollView style={{ flex: 1 }} contentContainerStyle={{ padding: 20, gap: 18 }} showsVerticalScrollIndicator={false}>
            {formError && (
              <View style={[tm.statusBanner, { backgroundColor: '#FEF2F2', borderColor: '#FCA5A5' }]}>
                <Feather name="alert-circle" size={15} color="#DC2626" />
                <Text style={[tm.statusBannerText, { color: '#DC2626', flex: 1 }]}>{formError}</Text>
              </View>
            )}

            {/* 1. Team Members */}
            <View style={bm.section}>
              <View style={bm.sectionHeader}>
                <Text style={bm.sectionTitle}>1. TEAM MEMBERS ({selectedStaffIds.length})</Text>
                <View style={{ flexDirection: 'row', gap: 10 }}>
                  <Pressable onPress={() => { setFormError(null); setExcludedKeys({}); setSelectedStaffIds(staffList.map(s => s.id)); }}>
                    <Text style={bm.linkText}>Select All</Text>
                  </Pressable>
                  {selectedStaffIds.length > 0 && (
                    <Pressable onPress={() => setSelectedStaffIds([])}>
                      <Text style={[bm.linkText, { color: MUTED }]}>Clear</Text>
                    </Pressable>
                  )}
                </View>
              </View>
              {staffList.length === 0 ? (
                <Text style={{ fontSize: 13, color: MUTED }}>No staff members available.</Text>
              ) : (
                <View style={bm.staffGrid}>
                  {staffList.map(person => {
                    const active = selectedStaffIds.includes(person.id);
                    return (
                      <Pressable
                        key={person.id}
                        onPress={() => toggleStaff(person.id)}
                        style={[bm.staffChip, active && bm.staffChipActive]}
                      >
                        <View style={[bm.staffAvatar, { backgroundColor: active ? INDIGO : INDIGO + '18' }]}>
                          <Text style={[bm.staffAvatarText, { color: active ? '#fff' : INDIGO }]}>
                            {initials(person.name)}
                          </Text>
                        </View>
                        <View style={{ flex: 1, minWidth: 0 }}>
                          <Text style={[bm.staffName, active && { color: INDIGO }]} numberOfLines={1}>
                            {person.name}
                          </Text>
                          <Text style={bm.staffRole} numberOfLines={1}>
                            {capitalize(person.position ?? person.role)}
                          </Text>
                        </View>
                        <View style={[bm.checkBox, active && bm.checkBoxActive]}>
                          {active && <Feather name="check" size={12} color="#fff" />}
                        </View>
                      </Pressable>
                    );
                  })}
                </View>
              )}
            </View>

            {/* 2. Days */}
            <View style={bm.section}>
              <View style={bm.sectionHeader}>
                <Text style={bm.sectionTitle}>2. DAYS ({selectedDates.length} SELECTED)</Text>
                {selectedDates.length > 0 && (
                  <Pressable onPress={() => { setSelectedDates([]); setExcludedKeys({}); }}>
                    <Text style={[bm.linkText, { color: MUTED }]}>Clear All</Text>
                  </Pressable>
                )}
              </View>

              {/* Week switcher */}
              <View style={bm.weekBar}>
                <Pressable onPress={() => setWeekOffset(o => o - 1)} style={rs.navBtn}>
                  <Feather name="chevron-left" size={16} color={TEXT} />
                </Pressable>
                <View style={{ alignItems: 'center', flex: 1 }}>
                  <Text style={{ fontSize: 13, fontWeight: '700', color: TEXT }}>{weekLabel}</Text>
                  <Text style={{ fontSize: 11, color: weekOffset === 0 ? BLUE : MUTED }}>
                    {weekOffset === 0 ? 'Current week' : weekOffset > 0 ? `${weekOffset}w ahead` : `${Math.abs(weekOffset)}w ago`}
                  </Text>
                </View>
                <Pressable onPress={() => setWeekOffset(o => o + 1)} style={rs.navBtn}>
                  <Feather name="chevron-right" size={16} color={TEXT} />
                </Pressable>
              </View>

              {/* Quick presets for displayed week */}
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
                <Pressable onPress={() => applyWeekPreset([0, 1, 2, 3, 4])} style={bm.presetChip}>
                  <Text style={bm.presetChipText}>Mon–Fri</Text>
                </Pressable>
                <Pressable onPress={() => applyWeekPreset([5, 6])} style={bm.presetChip}>
                  <Text style={bm.presetChipText}>Weekend</Text>
                </Pressable>
                <Pressable onPress={() => applyWeekPreset([0, 1, 2, 3, 4, 5, 6])} style={bm.presetChip}>
                  <Text style={bm.presetChipText}>Full Week</Text>
                </Pressable>
              </View>

              {/* 7 day pills */}
              <View style={{ flexDirection: 'row', gap: 6 }}>
                {weekDays.map(day => {
                  const active = selectedDates.includes(day.ymd);
                  return (
                    <Pressable
                      key={day.ymd}
                      onPress={() => toggleDate(day.ymd)}
                      style={[bm.dayCard, active && bm.dayCardActive]}
                    >
                      <Text style={[bm.dayName, active && { color: 'rgba(255,255,255,0.8)' }]}>{day.dayName}</Text>
                      <Text style={[bm.dayNum, active && { color: '#fff' }]}>{day.date.getDate()}</Text>
                      <Text style={[bm.dayMonth, active && { color: 'rgba(255,255,255,0.75)' }]}>
                        {MONTH_NAMES[day.date.getMonth()]}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>

            {/* 3. Default Time (quick starting template) */}
            <View style={bm.section}>
              <View style={bm.sectionHeader}>
                <Text style={bm.sectionTitle}>3. DEFAULT SHIFT TIME</Text>
                {hasCustomOverrides && (
                  <Pressable onPress={() => setOverrides({})}>
                    <Text style={bm.linkText}>Apply Default to All</Text>
                  </Pressable>
                )}
              </View>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, alignItems: 'center' }}>
                {BULK_TIME_PRESETS.map(p => {
                  const active = defaultStart === p.start && defaultEnd === p.end;
                  return (
                    <Pressable
                      key={p.label}
                      onPress={() => { setDefaultStart(p.start); setDefaultEnd(p.end); setFormError(null); }}
                      style={[bm.presetChip, active && { backgroundColor: INDIGO, borderColor: INDIGO }]}
                    >
                      <Text style={[bm.presetChipText, active && { color: '#fff' }]}>{p.label}</Text>
                    </Pressable>
                  );
                })}
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginLeft: 'auto' }}>
                  <Pressable onPress={() => setActivePicker({ key: '__default__', field: 'start', current: defaultStart })} style={tm.timePill}>
                    <Text style={tm.timePillText}>{fmtTimePill(defaultStart)}</Text>
                  </Pressable>
                  <Text style={{ color: MUTED, fontSize: 12 }}>→</Text>
                  <Pressable onPress={() => setActivePicker({ key: '__default__', field: 'end', current: defaultEnd })} style={tm.timePill}>
                    <Text style={tm.timePillText}>{fmtTimePill(defaultEnd)}</Text>
                  </Pressable>
                </View>
              </View>
            </View>

            {/* 4. Per-Shift Custom Times */}
            {groupedByStaff.length > 0 && (
              <View style={bm.section}>
                <View style={bm.sectionHeader}>
                  <Text style={bm.sectionTitle}>4. CUSTOMISE EACH SHIFT ({totalCount})</Text>
                  <Text style={{ fontSize: 11, color: MUTED }}>Click any time to edit individually</Text>
                </View>

                <View style={{ gap: 10 }}>
                  {groupedByStaff.map(({ person, rows }) => (
                    <View key={person.id} style={bm.personCard}>
                      {/* Person header + quick per-person time presets */}
                      <View style={bm.personHeader}>
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flex: 1, minWidth: 0 }}>
                          <View style={[bm.staffAvatar, { width: 28, height: 28, borderRadius: 14, backgroundColor: INDIGO + '18' }]}>
                            <Text style={[bm.staffAvatarText, { fontSize: 11, color: INDIGO }]}>{initials(person.name)}</Text>
                          </View>
                          <Text style={{ fontSize: 13, fontWeight: '700', color: TEXT }} numberOfLines={1}>{person.name}</Text>
                        </View>
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, flexWrap: 'wrap' }}>
                          {BULK_TIME_PRESETS.map(p => (
                            <Pressable
                              key={p.label}
                              onPress={() => applyPresetToPerson(person.id, p.start, p.end)}
                              style={bm.miniPreset}
                            >
                              <Text style={bm.miniPresetText}>{p.label}</Text>
                            </Pressable>
                          ))}
                        </View>
                      </View>

                      {/* Individual day rows */}
                      {rows.map((row, idx) => {
                        const hrs = calcShiftHoursLabel(row.start, row.end, target === 'timesheet' ? row.breakMins : 0);
                        return (
                          <View
                            key={row.key}
                            style={[
                              bm.shiftRow,
                              idx > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: BORDER },
                              !row.valid && { backgroundColor: '#FEF2F2' },
                            ]}
                          >
                            <Text style={bm.shiftDayLabel}>{fmtYmdShort(row.date)}</Text>
                            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flex: 1 }}>
                              <Pressable
                                onPress={() => setActivePicker({ key: row.key, field: 'start', current: row.start })}
                                style={[tm.timePill, !row.valid && { borderColor: '#DC2626', backgroundColor: '#FEE2E2' }]}
                              >
                                <Text style={[tm.timePillText, !row.valid && { color: '#DC2626' }]}>{fmtTimePill(row.start)}</Text>
                              </Pressable>
                              <Text style={{ color: MUTED, fontSize: 12 }}>→</Text>
                              <Pressable
                                onPress={() => setActivePicker({ key: row.key, field: 'end', current: row.end })}
                                style={[tm.timePill, !row.valid && { borderColor: '#DC2626', backgroundColor: '#FEE2E2' }]}
                              >
                                <Text style={[tm.timePillText, !row.valid && { color: '#DC2626' }]}>{fmtTimePill(row.end)}</Text>
                              </Pressable>
                              {hrs ? (
                                <View style={tm.hoursBadge}>
                                  <Text style={tm.hoursBadgeText}>{hrs}</Text>
                                </View>
                              ) : (
                                <Text style={{ fontSize: 11, fontWeight: '600', color: '#DC2626' }}>Invalid</Text>
                              )}
                            </View>
                            {target === 'timesheet' && (
                              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                                <Pressable
                                  onPress={() => updateRowSpec(row.key, { breakMins: Math.max(0, row.breakMins - 5) })}
                                  style={bm.miniBreakBtn}
                                >
                                  <Feather name="minus" size={11} color={INDIGO} />
                                </Pressable>
                                <Text style={{ fontSize: 11, fontWeight: '600', color: MUTED, minWidth: 28, textAlign: 'center' }}>
                                  {row.breakMins}m
                                </Text>
                                <Pressable
                                  onPress={() => updateRowSpec(row.key, { breakMins: row.breakMins + 5 })}
                                  style={bm.miniBreakBtn}
                                >
                                  <Feather name="plus" size={11} color={INDIGO} />
                                </Pressable>
                              </View>
                            )}
                            <Pressable
                              onPress={() => excludeRow(row.key)}
                              hitSlop={6}
                              accessibilityLabel={`Remove ${person.name} on ${row.date}`}
                              style={bm.removeRowBtn}
                            >
                              <Feather name="x" size={13} color={MUTED} />
                            </Pressable>
                          </View>
                        );
                      })}
                    </View>
                  ))}
                </View>
              </View>
            )}
          </ScrollView>

          {/* Footer */}
          <View style={bm.footer}>
            <View style={{ flex: 1 }}>
              <Text style={bm.summaryPrimary}>
                {totalCount > 0
                  ? `${totalCount} ${totalCount === 1 ? 'shift' : 'shifts'} ready across ${groupedByStaff.length} ${groupedByStaff.length === 1 ? 'person' : 'people'}`
                  : 'Choose team members and days above'}
              </Text>
              {totalBatchHours && totalCount > 0 && (
                <Text style={bm.summarySecondary}>
                  Total scheduled: {totalBatchHours}{invalidCount > 0 ? ` · ${invalidCount} invalid` : ''}
                </Text>
              )}
            </View>
            <Pressable
              onPress={handleSave}
              disabled={!canSave || saving}
              style={[bm.submitBtn, { opacity: (!canSave || saving) ? 0.5 : 1 }]}
            >
              {saving
                ? <ActivityIndicator color="#fff" size="small" />
                : <Text style={bm.submitBtnText}>
                    {totalCount > 0 ? `Add ${totalCount} ${totalCount === 1 ? 'Shift' : 'Shifts'}` : 'Add Shifts'}
                  </Text>}
            </Pressable>
          </View>

          <TimeWheelPicker
            visible={!!activePicker}
            initialHHMM={activePicker?.current ?? '09:00'}
            onConfirm={(hhmm) => {
              if (!activePicker) return;
              if (activePicker.key === '__default__') {
                if (activePicker.field === 'start') setDefaultStart(hhmm);
                else setDefaultEnd(hhmm);
              } else {
                updateRowSpec(activePicker.key, activePicker.field === 'start' ? { start: hhmm } : { end: hhmm });
              }
            }}
            onClose={() => setActivePicker(null)}
            accentColor={INDIGO}
            useModal={false}
          />
        </View>
      </View>
    </Modal>
  );
}

const bm = StyleSheet.create({
  backdrop:        { flex: 1, backgroundColor: 'rgba(15,23,42,0.45)', alignItems: 'center', justifyContent: 'center', padding: 20 },
  sheet:           { width: '100%', maxWidth: 680, maxHeight: '90%', backgroundColor: BG, borderRadius: 20, overflow: 'hidden', borderWidth: 1, borderColor: BORDER, position: 'relative' },
  header:          { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 20, paddingVertical: 16, backgroundColor: CARD, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: BORDER },
  title:           { fontSize: 17, fontWeight: '700', color: TEXT },
  subtitle:        { fontSize: 12, color: MUTED, marginTop: 2 },
  section:         { gap: 10 },
  sectionHeader:   { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  sectionTitle:    { fontSize: 11, fontWeight: '700', color: MUTED, letterSpacing: 0.7 },
  linkText:        { fontSize: 12, fontWeight: '600', color: INDIGO },
  staffGrid:       { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  staffChip:       { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 10, borderRadius: 12, backgroundColor: CARD, borderWidth: 1, borderColor: BORDER, minWidth: 195, flexGrow: 1, flexBasis: '45%' },
  staffChipActive: { borderColor: INDIGO, backgroundColor: INDIGO + '0C' },
  staffAvatar:     { width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  staffAvatarText: { fontSize: 12, fontWeight: '700' },
  staffName:       { fontSize: 13, fontWeight: '600', color: TEXT },
  staffRole:       { fontSize: 11, color: MUTED },
  checkBox:        { width: 20, height: 20, borderRadius: 6, borderWidth: 1.5, borderColor: BORDER, alignItems: 'center', justifyContent: 'center' },
  checkBoxActive:  { backgroundColor: INDIGO, borderColor: INDIGO },
  weekBar:         { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: CARD, padding: 8, borderRadius: 12, borderWidth: 1, borderColor: BORDER },
  presetChip:      { paddingHorizontal: 11, paddingVertical: 6, borderRadius: 8, backgroundColor: CARD, borderWidth: 1, borderColor: BORDER },
  presetChipText:  { fontSize: 12, fontWeight: '600', color: TEXT },
  dayCard:         { flex: 1, alignItems: 'center', paddingVertical: 10, borderRadius: 12, backgroundColor: CARD, borderWidth: 1, borderColor: BORDER, gap: 2 },
  dayCardActive:   { backgroundColor: INDIGO, borderColor: INDIGO },
  dayName:         { fontSize: 10, fontWeight: '700', color: MUTED },
  dayNum:          { fontSize: 16, fontWeight: '800', color: TEXT },
  dayMonth:        { fontSize: 10, fontWeight: '500', color: MUTED },
  personCard:      { backgroundColor: CARD, borderRadius: 14, borderWidth: 1, borderColor: BORDER, overflow: 'hidden' },
  personHeader:    { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, paddingHorizontal: 12, paddingVertical: 10, backgroundColor: BG, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: BORDER, flexWrap: 'wrap' },
  miniPreset:      { paddingHorizontal: 8, paddingVertical: 4, borderRadius: 6, backgroundColor: CARD, borderWidth: 1, borderColor: BORDER },
  miniPresetText:  { fontSize: 11, fontWeight: '600', color: TEXT },
  shiftRow:        { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 12, paddingVertical: 9 },
  shiftDayLabel:   { fontSize: 12, fontWeight: '600', color: TEXT, width: 92 },
  miniBreakBtn:    { width: 22, height: 22, borderRadius: 6, backgroundColor: INDIGO + '14', alignItems: 'center', justifyContent: 'center' },
  removeRowBtn:    { width: 26, height: 26, borderRadius: 7, backgroundColor: BG, alignItems: 'center', justifyContent: 'center' },
  footer:          { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 20, paddingVertical: 14, backgroundColor: CARD, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: BORDER },
  summaryPrimary:  { fontSize: 13, fontWeight: '700', color: TEXT },
  summarySecondary:{ fontSize: 11, color: MUTED, marginTop: 2 },
  submitBtn:       { backgroundColor: INDIGO, paddingHorizontal: 18, paddingVertical: 12, borderRadius: 12, minWidth: 132, alignItems: 'center' },
  submitBtnText:   { color: '#fff', fontSize: 14, fontWeight: '700' },
});

function fmtTimePill(hhmm: string): string {
  const [hStr, mStr] = hhmm.split(':');
  let h = parseInt(hStr) || 0;
  const m = parseInt(mStr) || 0;
  const ampm = h >= 12 ? 'pm' : 'am';
  if (h > 12) h -= 12;
  if (h === 0) h = 12;
  return `${h}:${String(m).padStart(2,'0')} ${ampm}`;
}

const tm = StyleSheet.create({
  header:          { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 20, paddingBottom: 16, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: BORDER },
  closeBtn:        { width: 32, height: 32, borderRadius: 16, backgroundColor: '#F0F0F0', alignItems: 'center', justifyContent: 'center' },
  title:           { fontSize: 18, fontWeight: '700', color: TEXT },
  statusBanner:    { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 13, borderRadius: 12, borderWidth: 1 },
  statusBannerText:{ fontSize: 14, fontWeight: '600' },
  card:            { backgroundColor: CARD, borderRadius: 16, borderWidth: 1, borderColor: BORDER, overflow: 'hidden' },
  row:             { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, paddingVertical: 16, gap: 12 },
  rowLeft:         { flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1 },
  rowLabel:        { fontSize: 15, fontWeight: '500', color: TEXT, flex: 1 },
  timePill:        { backgroundColor: INDIGO + '14', borderRadius: 8, paddingHorizontal: 10, paddingVertical: 5 },
  timePillText:    { fontSize: 13, fontWeight: '600', color: INDIGO },
  hoursBadge:      { backgroundColor: '#111827', borderRadius: 8, paddingHorizontal: 9, paddingVertical: 4 },
  hoursBadgeText:  { fontSize: 12, fontWeight: '700', color: '#fff' },
  breakAdj:        { width: 28, height: 28, borderRadius: 14, backgroundColor: INDIGO + '14', alignItems: 'center', justifyContent: 'center' },
  breakLabel:      { fontSize: 14, fontWeight: '600', color: TEXT, minWidth: 32, textAlign: 'center' },
  sectionLabel:    { fontSize: 11, fontWeight: '600', letterSpacing: 1, color: MUTED, marginBottom: 8 },
  approvalHint:    { fontSize: 13, lineHeight: 19 },
  approveBtn:      { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, paddingVertical: 12, borderRadius: 12, borderWidth: 1 },
  approveBtnText:  { fontSize: 14, fontWeight: '600' },
  footer:          { paddingHorizontal: 20, paddingTop: 12, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: BORDER },
  saveBtn:         { height: 54, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  saveBtnText:     { color: '#fff', fontSize: 16, fontWeight: '700' },
});

// ── Date-Range Dropdown ───────────────────────────────────────────────────────
const WEEK_OPTIONS: { key: WeekRangeKey; staticLabel?: string }[] = [
  { key: 'w0', staticLabel: 'This week' },
  { key: 'w1', staticLabel: 'Last week' },
  { key: 'w2' },
  { key: 'w3' },
  { key: 'custom', staticLabel: 'Custom…' },
];

function getWeekOptionLabel(key: WeekRangeKey): string {
  if (key === 'w0') return 'This week';
  if (key === 'w1') return 'Last week';
  if (key === 'w2') return fmtWeekRange(2);
  if (key === 'w3') return fmtWeekRange(3);
  return 'Custom…';
}

function DateRangeDropdown({ value, customFrom, customTo, panelOpen, onSelectPreset, onOpenCustom }: {
  value: WeekRangeKey;
  customFrom: Date | null;
  customTo: Date | null;
  panelOpen: boolean;
  onSelectPreset: (k: Exclude<WeekRangeKey, 'custom'>) => void;
  onOpenCustom: () => void;
}) {
  const [open, setOpen] = useState(false);

  function triggerLabel(): string {
    if (value === 'custom') {
      if (customFrom && customTo) return `${fmtShortDate(customFrom)} – ${fmtShortDate(customTo)}`;
      return 'From – To';
    }
    return getWeekOptionLabel(value);
  }

  return (
    <View style={{ position: 'relative', zIndex: 20 }}>
      <Pressable onPress={() => setOpen(o => !o)} style={dd.trigger}>
        <Text style={dd.triggerText} numberOfLines={1}>{triggerLabel()}</Text>
        <Feather name={open ? 'chevron-up' : 'chevron-down'} size={14} color={BLUE} />
      </Pressable>
      {open && (
        <View style={dd.menu}>
          {WEEK_OPTIONS.map(r => (
              <Pressable key={r.key}
                onPress={() => {
                  if (r.key === 'custom') {
                    setOpen(false);
                    onOpenCustom();
                  } else {
                    setOpen(false);
                    onSelectPreset(r.key as Exclude<WeekRangeKey, 'custom'>);
                  }
                }}
                style={[dd.item, r.key === value && { backgroundColor: BLUE + '12' }]}>
                <Text style={[dd.itemText, r.key === value && { color: BLUE, fontWeight: '600' }]}>
                  {getWeekOptionLabel(r.key)}
                </Text>
                {r.key === value && <Feather name="check" size={14} color={BLUE} />}
              </Pressable>
          ))}
        </View>
      )}
    </View>
  );
}
const dd = StyleSheet.create({
  trigger:     { flexDirection: 'row', alignItems: 'center', gap: 5, backgroundColor: BLUE + '12', paddingHorizontal: 12, paddingVertical: 7, borderRadius: 20, maxWidth: 180 },
  triggerText: { fontSize: 13, fontWeight: '600', color: BLUE, flexShrink: 1 },
  menu:        { position: 'absolute', top: 38, right: 0, backgroundColor: CARD, borderRadius: 14, borderWidth: 1, borderColor: BORDER, overflow: 'hidden', minWidth: 170, shadowColor: '#000', shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.12, shadowRadius: 16, elevation: 8 },
  item:        { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, paddingVertical: 13, gap: 8 },
  itemText:    { fontSize: 14, fontWeight: '500', color: TEXT },
});

// ── Main Screen ───────────────────────────────────────────────────────────────
type StatusFilter = 'all' | 'pending' | 'approved';

export default function DirectorTimesheetsScreen() {
  const qc = useQueryClient();
  const { user } = useAuth();
  const routeParams = useLocalSearchParams<{ tab?: string; staffId?: string; weekStart?: string }>();
  const { width } = useWindowDimensions();
  const isManager = user?.role === 'manager';
  const isDesktopWeb = Platform.OS === 'web' && width >= 768;
  const canBulkDelete = isDesktopWeb && !isManager;

  const [activeTab, setActiveTab] = useState<TimesheetTab>('roster');
  const [weekOffset, setWeekOffset] = useState(0);

  // appliedRange = what's actually filtering the list; panelOpen = custom picker visible
  const [appliedRange, setAppliedRange] = useState<WeekRangeKey>('w0');
  const [panelOpen,    setPanelOpen]    = useState(false);
  const [customFrom,   setCustomFrom]   = useState<Date | null>(null);
  const [customTo,     setCustomTo]     = useState<Date | null>(null);
  const [draftFrom,    setDraftFrom]    = useState<Date | null>(null);
  const [draftTo,      setDraftTo]      = useState<Date | null>(null);
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [personFilter, setPersonFilter] = useState<string>('all');
  const [modalMode,    setModalMode]    = useState<'add' | 'edit'>('add');
  const [modalTarget,  setModalTarget]  = useState<'timesheet' | 'roster'>('timesheet');
  const [rosterFocusDate, setRosterFocusDate] = useState<Date | null>(null);
  const [selected,     setSelected]     = useState<DirectorShift | null>(null);
  const [selectedRosterShift, setSelectedRosterShift] = useState<RosterShift | null>(null);
  const [modalVisible, setModalVisible] = useState(false);
  const [bulkVisible,  setBulkVisible]  = useState(false);
  const [exporting,    setExporting]    = useState(false);
  const [selectMode,   setSelectMode]   = useState(false);
  const [selectedIds,  setSelectedIds]  = useState<string[]>([]);
  const [confirmBulkDelete, setConfirmBulkDelete] = useState(false);
  const [bulkDeleteError,   setBulkDeleteError]   = useState<string | null>(null);
  const [bulkDeleteNotice,  setBulkDeleteNotice]  = useState<string | null>(null);
  React.useEffect(() => {
    if (routeParams.tab === 'roster' || routeParams.tab === 'timesheets' || routeParams.tab === 'payrun') {
      setActiveTab(routeParams.tab);
    }
    if (routeParams.staffId) setPersonFilter(routeParams.staffId);
    if (routeParams.weekStart) {
      const offset = getWeekOffsetFromStart(routeParams.weekStart);
      if (offset != null) setWeekOffset(offset);
    }
  }, [routeParams.tab, routeParams.staffId, routeParams.weekStart]);

  const { rangeStart, rangeEnd } = useMemo(() => {
    const start = getMondayAtOffset(weekOffset);
    const end = new Date(start);
    end.setUTCDate(end.getUTCDate() + 6);
    return { rangeStart: start, rangeEnd: end };
  }, [weekOffset]);
  const weekStartStr = rangeStart.toISOString().slice(0, 10);
  const weekEndStr = rangeEnd.toISOString().slice(0, 10);

  const { data, isLoading, refetch } = useQuery({
    queryKey: ['director-timesheets', weekStartStr],
    queryFn: () => api.director.timesheets(weekStartStr),
    staleTime: 30_000,
  });
  const { data: rosterData } = useQuery({
    queryKey: ['director-roster', weekStartStr],
    queryFn: () => api.director.roster(weekStartStr),
    staleTime: 30_000,
  });
  const { data: workforceStaffData } = useQuery({
    queryKey: ['director-roster-staff'],
    queryFn: () => api.director.rosterStaff(),
    staleTime: 60_000,
  });
  const { data: usersRatesData } = useQuery({
    queryKey: ['director-users-rates'],
    queryFn: () => api.director.users(),
    enabled: !isManager,
    staleTime: 120_000,
  });
  const { data: staffData } = useQuery({
    queryKey: ['director-staff-list'],
    queryFn: () => api.director.staffList(),
    staleTime: 60_000,
  });

  const { refreshing, onRefresh } = useRefreshControl(refetch);
  const allShifts: DirectorShift[] = data?.data ?? [];
  const staffList = staffData?.data ?? [];

  // staffList already includes position from server (LEFT JOIN on staff_profiles)

  const rangeShifts = useMemo(() =>
    allShifts.filter(s => {
      const date = sydneyDateKey(s.clockIn);
      return date >= weekStartStr && date <= weekEndStr;
    }),
    [allShifts, weekStartStr, weekEndStr],
  );
  const profileRates = useMemo(() => {
    const rates = new Map<string, number>();
    for (const employee of usersRatesData?.data ?? []) {
      const rate = employee.staffProfile?.hourlyRateCents;
      if (rate && rate > 0) rates.set(employee.id, rate);
    }
    return rates;
  }, [usersRatesData]);

  // Person filter pills (derived from range shifts)
  const people = useMemo(() => {
    const seen = new Map<string, string>();
    rangeShifts.forEach(s => { if (s.userId && s.name) seen.set(s.userId, s.name); });
    return Array.from(seen.entries()).map(e => ({ id: e[0], name: e[1] })).sort((a, b) => a.name.localeCompare(b.name));
  }, [rangeShifts]);

  const filtered = useMemo(() => {
    let result = personFilter === 'all' ? rangeShifts : rangeShifts.filter(s => s.userId === personFilter);
    if (statusFilter === 'pending')  result = result.filter(s => s.clockOut && !s.approvedAt);
    if (statusFilter === 'approved') result = result.filter(s => !!s.approvedAt);
    return result;
  }, [rangeShifts, personFilter, statusFilter]);

  // Group by date
  const sections = useMemo(() => {
    const map = new Map<string, { key: string; label: string; totalHrs: number; shifts: DirectorShift[] }>();
    filtered.forEach(s => {
      const key = toDateKey(s.clockIn);
      if (!map.has(key)) map.set(key, { key, label: fmtSectionHeader(s.clockIn), totalHrs: 0, shifts: [] });
      const g = map.get(key)!;
      g.shifts.push(s);
      g.totalHrs += parseHoursWorked(s.hoursWorked);
    });
    return Array.from(map.entries())
      .sort((a, b) => b[0].localeCompare(a[0]))
      .map(e => e[1]);
  }, [filtered]);

  const payrollSummary = useMemo(() =>
    buildPayrollSummary(rangeShifts.filter(s => !!s.clockOut && !!s.approvedAt)),
    [rangeShifts],
  );

  const stats = useMemo(() => {
    const done = filtered.filter(s => s.clockOut);
    return {
      totalHrs: done.reduce((sum, s) => sum + parseHoursWorked(s.hoursWorked), 0),
      totalOwing: done.reduce((sum, s) => { const p = calcPay(s); return sum + (p ?? 0); }, 0),
      completed: done.length,
    };
  }, [filtered]);

  const visibleIdSet = useMemo(() => new Set(filtered.map(s => s.id)), [filtered]);
  const visibleSelectedIds = useMemo(
    () => selectedIds.filter(id => visibleIdSet.has(id)),
    [selectedIds, visibleIdSet],
  );
  const selectedIdSet = useMemo(() => new Set(visibleSelectedIds), [visibleSelectedIds]);
  const allVisibleSelected = filtered.length > 0 && visibleSelectedIds.length === filtered.length;

  React.useEffect(() => {
    if (!canBulkDelete || activeTab !== 'timesheets') {
      setSelectMode(false);
      setSelectedIds([]);
      setConfirmBulkDelete(false);
      setBulkDeleteError(null);
    }
  }, [canBulkDelete, activeTab]);

  React.useEffect(() => {
    if (visibleSelectedIds.length === 0) setConfirmBulkDelete(false);
  }, [visibleSelectedIds.length]);

  const bulkDeleteMutation = useMutation({
    mutationFn: (ids: string[]) => api.director.deleteTimesheetsBulk(ids),
    onSuccess: async (res) => {
      setSelectedIds([]);
      setConfirmBulkDelete(false);
      setBulkDeleteError(null);
      setSelectMode(false);
      setBulkDeleteNotice(`Deleted ${res.deletedCount} timesheet${res.deletedCount === 1 ? '' : 's'}.`);
      await qc.invalidateQueries({ queryKey: ['director-timesheets'] });
    },
    onError: (e: unknown) => {
      setBulkDeleteError(getErrorMessage(e, 'Could not delete selected timesheets.'));
    },
  });

  const toggleShiftSelected = (id: string) => {
    setBulkDeleteError(null);
    setBulkDeleteNotice(null);
    setSelectedIds(prev => (prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]));
  };

  const toggleSelectAllVisible = () => {
    setBulkDeleteError(null);
    setBulkDeleteNotice(null);
    if (allVisibleSelected) {
      setSelectedIds([]);
    } else {
      setSelectedIds(filtered.map(s => s.id));
    }
  };

  const toggleSelectDay = (dayShifts: DirectorShift[]) => {
    setBulkDeleteError(null);
    setBulkDeleteNotice(null);
    const dayIds = dayShifts.map(s => s.id);
    const allDaySelected = dayIds.length > 0 && dayIds.every(id => selectedIdSet.has(id));
    if (allDaySelected) {
      const removeSet = new Set(dayIds);
      setSelectedIds(prev => prev.filter(id => !removeSet.has(id)));
    } else {
      setSelectedIds(prev => [...new Set([...prev, ...dayIds])]);
    }
  };

  const exitSelectMode = () => {
    setSelectMode(false);
    setSelectedIds([]);
    setConfirmBulkDelete(false);
    setBulkDeleteError(null);
  };

  const openAdd = () => {
    setModalMode('add');
    setModalTarget(activeTab === 'roster' ? 'roster' : 'timesheet');
    setSelected(null);
    setSelectedRosterShift(null);
    setModalVisible(true);
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
  };
  const openEdit = (s: DirectorShift) => {
    setModalMode('edit');
    setModalTarget('timesheet');
    setSelected(s);
    setSelectedRosterShift(null);
    setModalVisible(true);
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
  };
  const openEditRoster = (rs: RosterShift) => {
    setModalMode('edit');
    setModalTarget('roster');
    setSelected(null);
    setSelectedRosterShift(rs);
    setModalVisible(true);
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
  };

  const handleExport = async () => {
    setExporting(true);
    try {
      const html = buildTimesheetHtml(filtered.filter(s => s.clockOut), rangeStart, rangeEnd);
      if (Platform.OS === 'web') {
        const iframe = document.createElement('iframe');
        iframe.style.cssText = 'position:fixed;top:0;left:0;width:100%;height:100%;border:none;z-index:99999;background:#fff;';
        document.body.appendChild(iframe);
        iframe.contentDocument!.open(); iframe.contentDocument!.write(html); iframe.contentDocument!.close();
        setTimeout(() => { iframe.contentWindow?.print(); setTimeout(() => document.body.removeChild(iframe), 1500); }, 400);
        return;
      }
      const { uri } = await Print.printToFileAsync({ html, base64: false });
      const canShare = await Sharing.isAvailableAsync();
      if (canShare) {
        await Sharing.shareAsync(uri, { mimeType: 'application/pdf', dialogTitle: 'Save Timesheets', UTI: 'com.adobe.pdf' });
      } else {
        Alert.alert('File Saved', `Saved to: ${uri}`);
      }
    } catch (e: unknown) {
      Alert.alert('Export Error', getErrorMessage(e, 'Could not generate timesheet.'));
    } finally { setExporting(false); }
  };

  return (
    <DirectorStandaloneScreen
      title="Timesheets"
      headerRight={
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          {canBulkDelete && activeTab === 'timesheets' && filtered.length > 0 && (
            <Pressable
              onPress={() => {
                if (selectMode) {
                  exitSelectMode();
                } else {
                  setBulkDeleteNotice(null);
                  setBulkDeleteError(null);
                  setSelectMode(true);
                }
              }}
              accessibilityRole="button"
              accessibilityLabel={selectMode ? 'Exit timesheet selection mode' : 'Select timesheets to delete'}
              style={[
                sc.selectToggleBtn,
                selectMode && sc.selectToggleBtnActive,
              ]}
            >
              <Feather name={selectMode ? 'x' : 'check-square'} size={13} color={selectMode ? '#fff' : RED} />
              <Text style={[sc.selectToggleBtnText, selectMode && { color: '#fff' }]}>
                {selectMode ? 'Done' : 'Select'}
              </Text>
            </Pressable>
          )}
          {activeTab === 'timesheets' && !isManager && filtered.filter(s => s.clockOut).length > 0 && (
            <Pressable onPress={handleExport} disabled={exporting}
              style={[sc.exportBtn, { opacity: exporting ? 0.6 : 1 }]}>
              {exporting
                ? <ActivityIndicator size="small" color="#fff" />
                : <><Feather name="download" size={13} color="#fff" /><Text style={sc.exportBtnText}>Export</Text></>}
            </Pressable>
          )}
          {Platform.OS === 'web' && (activeTab === 'roster' || activeTab === 'timesheets') && (
            <Pressable
              onPress={() => {
                setModalTarget(activeTab === 'roster' ? 'roster' : 'timesheet');
                setBulkVisible(true);
              }}
              style={{ flexDirection: 'row', alignItems: 'center', gap: 5, backgroundColor: '#EEF2FF', borderWidth: 1, borderColor: '#C7D2FE', paddingHorizontal: 11, paddingVertical: 7, borderRadius: 10 }}
            >
              <Feather name="users" size={14} color={INDIGO} />
              <Text style={{ fontSize: 12, fontWeight: '700', color: INDIGO }}>Bulk Add</Text>
            </Pressable>
          )}
          {(activeTab === 'roster' || activeTab === 'timesheets') && (
            <Pressable onPress={openAdd} style={sc.addBtn}>
              <Feather name="plus" size={20} color="#fff" />
            </Pressable>
          )}
        </View>
      }
    >
      {/* ── Tab bar ─────────────────────────────────────────────────────── */}
      <TimesheetTabBar active={activeTab} onChange={setActiveTab} />
      <SharedWeekNavigator
        weekOffset={weekOffset}
        weekStart={rangeStart}
        weekEnd={rangeEnd}
        onChange={setWeekOffset}
      />

      {/* ── Roster tab ──────────────────────────────────────────────────── */}
      {activeTab === 'roster' && (
        <RosterTab
          onAddShift={openAdd}
          onEditShift={openEditRoster}
          focusDate={rosterFocusDate}
          weekOffset={weekOffset}
          onWeekOffsetChange={setWeekOffset}
          focusStaffId={routeParams.staffId}
          profileRates={profileRates}
          rosterEstimatesByUser={rosterData?.rosterEstimatesByUser}
        />
      )}

      {/* ── Pay Run tab ─────────────────────────────────────────────────── */}
      {activeTab === 'payrun' && (
        <PayRunTab
          payrollSummary={payrollSummary}
          rangeShifts={rangeShifts}
          rangeStart={rangeStart}
          rangeEnd={rangeEnd}
          weekStart={weekStartStr}
          isManager={isManager}
          focusedStaffId={routeParams.staffId}
        />
      )}

      {/* ── Timesheets tab ───────────────────────────────────────────────── */}
      {activeTab === 'timesheets' && (
      <ScrollView
        contentContainerStyle={{ paddingBottom: 40 }}
        showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={BLUE} />}
      >
        {/* ── Top bar ─────────────────────────────────────────────────────── */}
        {/* The menu's z-index cannot escape this row's browser stacking context. */}
        {false && <View style={[sc.topBar, { paddingTop: 8 }, Platform.OS === 'web' && { position: 'relative', zIndex: 30 }]}>
          <View style={sc.locationPill}>
            <Feather name="map-pin" size={12} color={MUTED} />
            <Text style={sc.locationText}>Butterfield</Text>
          </View>
          <DateRangeDropdown
            value={appliedRange}
            customFrom={customFrom}
            customTo={customTo}
            panelOpen={panelOpen}
            onSelectPreset={k => {
              setAppliedRange(k);
              setPersonFilter('all');
              setCustomFrom(null);
              setCustomTo(null);
              setPanelOpen(false);
              Haptics.selectionAsync();
            }}
            onOpenCustom={() => {
              setDraftFrom(customFrom);
              setDraftTo(customTo);
              setPanelOpen(true);
              Haptics.selectionAsync();
            }}
          />
        </View>}

        {/* ── Custom date-range panel ──────────────────────────────────────── */}
        {false && panelOpen && (
          <View style={sc.customPanel}>
            <View style={sc.customPanelRow}>
              {/* From calendar */}
              <View style={sc.customCalCol}>
                <Text style={sc.customCalLabel}>FROM</Text>
                <InlineCalendarPicker
                  selectedDate={draftFrom}
                  onSelectDate={d => {
                    setDraftFrom(d);
                    if (draftTo && d > draftTo) setDraftTo(null);
                    Haptics.selectionAsync();
                  }}
                  accentColor={BLUE}
                  maxDate={draftTo ?? undefined}
                />
              </View>
              <View style={sc.customPanelDivider} />
              {/* To calendar */}
              <View style={sc.customCalCol}>
                <Text style={sc.customCalLabel}>TO</Text>
                <InlineCalendarPicker
                  selectedDate={draftTo}
                  onSelectDate={d => { setDraftTo(d); Haptics.selectionAsync(); }}
                  accentColor={BLUE}
                  minDate={draftFrom ?? undefined}
                />
              </View>
            </View>
            <View style={{ flexDirection: 'row', gap: 10 }}>
              <Pressable
                onPress={() => setPanelOpen(false)}
                style={[sc.customApplyBtn, { flex: 1, backgroundColor: '#F3F4F6', borderWidth: 1, borderColor: BORDER }]}>
                <Text style={[sc.customApplyBtnText, { color: TEXT }]}>Cancel</Text>
              </Pressable>
              <Pressable
                onPress={() => {
                  if (!draftFrom || !draftTo) return;
                  setAppliedRange('custom');
                  setCustomFrom(draftFrom);
                  setCustomTo(draftTo);
                  setPersonFilter('all');
                  setPanelOpen(false);
                  Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
                }}
                disabled={!draftFrom || !draftTo}
                style={[sc.customApplyBtn, { flex: 2 }, (!draftFrom || !draftTo) && { opacity: 0.4 }]}>
              <Text style={sc.customApplyBtnText}>Apply</Text>
              </Pressable>
            </View>
          </View>
        )}

        {/* ── Status filter chips ──────────────────────────────────────────── */}
        <View style={sc.chipRow}>
          {(['all', 'pending', 'approved'] as const).map(s => (
            <Pressable key={s} onPress={() => { setStatusFilter(s); Haptics.selectionAsync(); }}
              style={[sc.chip,
                s === 'all'      && statusFilter === s && { backgroundColor: TEXT,  borderColor: TEXT },
                s === 'pending'  && statusFilter === s && { backgroundColor: AMBER, borderColor: AMBER },
                s === 'approved' && statusFilter === s && { backgroundColor: GREEN, borderColor: GREEN },
                statusFilter !== s && { backgroundColor: CARD },
              ]}>
              <Text style={[sc.chipText, statusFilter === s && { color: '#fff' }]}>
                {s === 'all' ? 'All' : s === 'pending' ? 'Pending' : 'Approved'}
              </Text>
            </Pressable>
          ))}
        </View>

        <View style={{ paddingHorizontal: 16, gap: 14 }}>
          {/* ── Summary strip ────────────────────────────────────────────────── */}
          <View style={sc.summaryRow}>
            <View style={sc.summaryCard}>
              <Text style={sc.summaryLabel}>HOURS</Text>
              <Text style={sc.summaryValue}>{formatHours(stats.totalHrs)}</Text>
            </View>
            {!isManager && (
              <View style={sc.summaryCard}>
                <Text style={sc.summaryLabel}>OWING</Text>
                <Text style={[sc.summaryValue, { color: BLUE }]}>{fmtAUD(stats.totalOwing)}</Text>
              </View>
            )}
            <View style={sc.summaryCard}>
              <Text style={sc.summaryLabel}>SHIFTS</Text>
              <Text style={sc.summaryValue}>{stats.completed}</Text>
            </View>
          </View>

          <WorkforceReconciliationPanel
            staff={workforceStaffData?.data ?? []}
            rosters={rosterData?.data ?? []}
            shifts={rangeShifts}
            weekStart={rangeStart}
            profileRates={profileRates}
            isManager={isManager}
            focusedStaffId={routeParams.staffId}
            laborCostsByUser={data?.laborCostsByUser}
            rosterEstimatesByUser={rosterData?.rosterEstimatesByUser}
          />

          {/* ── Person filter pills ──────────────────────────────────────────── */}
          {people.length > 1 && (
            <ScrollView horizontal showsHorizontalScrollIndicator={false}
              contentContainerStyle={{ gap: 8, paddingVertical: 2 }}>
              <Pressable onPress={() => { setPersonFilter('all'); Haptics.selectionAsync(); }}
                style={[sc.personPill, personFilter === 'all' && { backgroundColor: '#000', borderColor: '#000' }]}>
                <Text style={[sc.personPillText, { color: personFilter === 'all' ? '#fff' : TEXT }]}>All</Text>
              </Pressable>
              {people.map(p => {
                const active = personFilter === p.id;
                return (
                  <Pressable key={p.id} onPress={() => { setPersonFilter(p.id); Haptics.selectionAsync(); }}
                    style={[sc.personPill, active && { backgroundColor: '#000', borderColor: '#000' }]}>
                    <Text style={[sc.personPillText, { color: active ? '#fff' : TEXT }]}>{p.name.split(' ')[0]}</Text>
                  </Pressable>
                );
              })}
            </ScrollView>
          )}

          {Platform.OS === 'web' && !isLoading && (
            <BulkTimesheetApprovalActions
              key={`${rangeStart.getTime()}-${rangeEnd.getTime()}-${personFilter}`}
              shifts={rangeShifts}
              personId={personFilter}
              rangeLabel={`${fmtShortDate(rangeStart)} – ${fmtShortDate(rangeEnd)}`}
            />
          )}

          {/* ── Payroll summary (director only, all-people view) ─────────────── */}
          {!isManager && personFilter === 'all' && statusFilter === 'all' && payrollSummary.length > 0 && (
            <PayrollCard summaries={payrollSummary} />
          )}

          {/* ── Desktop bulk-delete notice / selection toolbar ────────────────── */}
          {canBulkDelete && bulkDeleteNotice && !selectMode && (
            <View style={sc.bulkNoticeBar}>
              <Feather name="check-circle" size={14} color={GREEN} />
              <Text style={sc.bulkNoticeText}>{bulkDeleteNotice}</Text>
              <Pressable onPress={() => setBulkDeleteNotice(null)} hitSlop={8}>
                <Feather name="x" size={14} color={MUTED} />
              </Pressable>
            </View>
          )}

          {canBulkDelete && selectMode && filtered.length > 0 && (
            <View style={sc.bulkBar}>
              <View style={sc.bulkBarRow}>
                <View style={sc.bulkBarLeft}>
                  <Pressable
                    onPress={toggleSelectAllVisible}
                    accessibilityRole="button"
                    style={sc.bulkSecondaryBtn}
                  >
                    <Feather name={allVisibleSelected ? 'minus-square' : 'check-square'} size={14} color={TEXT} />
                    <Text style={sc.bulkSecondaryText}>
                      {allVisibleSelected ? 'Deselect all' : `Select all (${filtered.length})`}
                    </Text>
                  </Pressable>
                  <Text style={sc.bulkCountText}>
                    {visibleSelectedIds.length} of {filtered.length} selected
                  </Text>
                </View>

                <View style={sc.bulkBarRight}>
                  <Pressable
                    onPress={exitSelectMode}
                    disabled={bulkDeleteMutation.isPending}
                    style={sc.bulkSecondaryBtn}
                  >
                    <Text style={sc.bulkSecondaryText}>Cancel</Text>
                  </Pressable>
                  <Pressable
                    onPress={() => {
                      setBulkDeleteError(null);
                      setConfirmBulkDelete(true);
                    }}
                    disabled={visibleSelectedIds.length === 0 || bulkDeleteMutation.isPending}
                    accessibilityRole="button"
                    accessibilityLabel={`Delete ${visibleSelectedIds.length} selected timesheets`}
                    style={[
                      sc.bulkDeleteBtn,
                      (visibleSelectedIds.length === 0 || bulkDeleteMutation.isPending) && { opacity: 0.45 },
                    ]}
                  >
                    <Feather name="trash-2" size={14} color="#fff" />
                    <Text style={sc.bulkDeleteBtnText}>
                      Delete selected ({visibleSelectedIds.length})
                    </Text>
                  </Pressable>
                </View>
              </View>

              {confirmBulkDelete && visibleSelectedIds.length > 0 && (
                <View style={sc.bulkConfirmBox}>
                  <View style={{ flex: 1, gap: 2 }}>
                    <Text style={sc.bulkConfirmTitle}>
                      Delete {visibleSelectedIds.length} timesheet{visibleSelectedIds.length === 1 ? '' : 's'}?
                    </Text>
                    <Text style={sc.bulkConfirmSub}>
                      This permanently removes the selected shift records and cannot be undone.
                    </Text>
                  </View>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                    <Pressable
                      onPress={() => setConfirmBulkDelete(false)}
                      disabled={bulkDeleteMutation.isPending}
                      style={sc.bulkSecondaryBtn}
                    >
                      <Text style={sc.bulkSecondaryText}>Keep</Text>
                    </Pressable>
                    <Pressable
                      onPress={() => bulkDeleteMutation.mutate(visibleSelectedIds)}
                      disabled={bulkDeleteMutation.isPending}
                      accessibilityRole="button"
                      style={[sc.bulkDeleteBtn, bulkDeleteMutation.isPending && { opacity: 0.65 }]}
                    >
                      {bulkDeleteMutation.isPending ? (
                        <ActivityIndicator size="small" color="#fff" />
                      ) : (
                        <Text style={sc.bulkDeleteBtnText}>
                          Confirm delete ({visibleSelectedIds.length})
                        </Text>
                      )}
                    </Pressable>
                  </View>
                </View>
              )}

              {bulkDeleteError && (
                <Text accessibilityRole="alert" style={sc.bulkErrorText}>
                  {bulkDeleteError}
                </Text>
              )}
            </View>
          )}

          {/* ── Loading / empty ──────────────────────────────────────────────── */}
          {isLoading ? (
            <View style={{ alignItems: 'center', paddingVertical: 40 }}>
              <ActivityIndicator color={BLUE} />
            </View>
          ) : sections.length === 0 ? (
            <View style={sc.empty}>
              <Feather name="clock" size={36} color={BORDER} />
              <Text style={sc.emptyTitle}>No shifts found</Text>
              <Text style={sc.emptySub}>Try a different date range or filter.</Text>
            </View>
          ) : (
            sections.map((section, si) => {
              const allDaySelected = section.shifts.length > 0 && section.shifts.every(s => selectedIdSet.has(s.id));
              return (
              <View key={section.key} style={{ gap: 8 }}>
                {/* Section header */}
                <View style={sc.sectionHeader}>
                  <Text style={sc.sectionDate}>{section.label}</Text>
                  {canBulkDelete && selectMode && (
                    <Pressable
                      onPress={() => toggleSelectDay(section.shifts)}
                      style={sc.selectDayBtn}
                    >
                      <Text style={sc.selectDayText}>
                        {allDaySelected ? 'Deselect day' : 'Select day'}
                      </Text>
                    </Pressable>
                  )}
                  {section.totalHrs > 0 && (
                    <View style={sc.sectionHrsBadge}>
                      <Text style={sc.sectionHrsText}>{formatHours(section.totalHrs)}</Text>
                    </View>
                  )}
                </View>
                {/* Shift cards */}
                {section.shifts.map(shift => (
                  <ShiftCard
                    key={shift.id}
                    shift={shift}
                    isManager={isManager}
                    selectable={canBulkDelete && selectMode}
                    selected={selectedIdSet.has(shift.id)}
                    onPress={() => {
                      if (canBulkDelete && selectMode) {
                        toggleShiftSelected(shift.id);
                      } else {
                        openEdit(shift);
                      }
                    }}
                  />
                ))}
              </View>
              );
            })
          )}
        </View>
      </ScrollView>
      )}

      <TimesheetModal
        mode={modalMode}
        target={modalTarget}
        shift={selected}
        rosterShift={selectedRosterShift}
        staffList={staffList}
        isManager={isManager}
        visible={modalVisible}
        onClose={() => { setModalVisible(false); setSelected(null); setSelectedRosterShift(null); }}
        onSaved={(savedDate) => {
          setModalVisible(false);
          setSelected(null);
          setSelectedRosterShift(null);
          if (!savedDate) return;
          if (modalTarget === 'roster') {
            setRosterFocusDate(new Date(savedDate));
            return;
          }
          setWeekOffset(getWeekOffsetForDate(savedDate));
          if (statusFilter === 'approved') setStatusFilter('all');
          if (personFilter !== 'all') setPersonFilter('all');
        }}
      />
      {Platform.OS === 'web' && (
        <BulkAddModal
          target={modalTarget}
          staffList={staffList}
          visible={bulkVisible}
          onClose={() => setBulkVisible(false)}
          onSaved={(firstDate) => {
            setBulkVisible(false);
            if (!firstDate) return;
            if (modalTarget === 'roster') {
              setRosterFocusDate(new Date(firstDate));
              return;
            }
            setWeekOffset(getWeekOffsetForDate(firstDate));
            if (statusFilter === 'approved') setStatusFilter('all');
            if (personFilter !== 'all') setPersonFilter('all');
          }}
        />
      )}
    </DirectorStandaloneScreen>
  );
}

// ── Shift Card ─────────────────────────────────────────────────────────────────
function ShiftCard({ shift, isManager, selectable = false, selected = false, onPress }: {
  shift: DirectorShift; isManager: boolean; selectable?: boolean; selected?: boolean; onPress: () => void;
}) {
  const isApproved = !!shift.approvedAt;
  const isActive   = !shift.clockOut;
  const hrs        = parseHoursWorked(shift.hoursWorked);
  const brk        = shift.unpaidBreakMins ?? 0;

  return (
    <Pressable onPress={onPress}
      accessibilityRole={selectable ? 'checkbox' : 'button'}
      accessibilityState={selectable ? { checked: selected } : undefined}
      style={({ pressed }) => [
        sc.shiftCard,
        selectable && selected && sc.shiftCardSelected,
        pressed && { opacity: 0.75 },
      ]}>
      {/* Left accent line */}
      <View style={[sc.shiftAccent, {
        backgroundColor: selectable && selected ? RED : isActive ? GREEN : isApproved ? GREEN : AMBER,
      }]} />

      {selectable && (
        <View style={sc.checkboxCol}>
          <View style={[sc.checkboxBox, selected && sc.checkboxBoxChecked]}>
            {selected && <Feather name="check" size={13} color="#fff" />}
          </View>
        </View>
      )}

      <View style={{ flex: 1, padding: 12, gap: 8 }}>
        {/* Row 1: Avatar + Name + status badge */}
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <View style={[sc.avatar, {
            backgroundColor: isActive ? '#EBF8FF' : isApproved ? '#DCFCE7' : '#F9FAFB',
          }]}>
            <Text style={[sc.avatarText, {
              color: isActive ? BLUE : isApproved ? GREEN : MUTED,
            }]}>{initials(shift.name ?? '?')}</Text>
          </View>
          <View style={{ flex: 1 }}>
            <Text style={sc.shiftName}>{shift.name ?? 'Unknown'}</Text>
            {shift.position && (
              <Text style={[sc.shiftRole, { color: MUTED }]}>{capitalize(shift.position)}, Butterfield</Text>
            )}
          </View>
          {isActive ? (
            <View style={[sc.badge, { backgroundColor: '#E0F2FE', borderColor: BLUE }]}>
              <View style={sc.liveDot} />
              <Text style={[sc.badgeText, { color: BLUE }]}>Live</Text>
            </View>
          ) : isApproved ? (
            <View style={[sc.badge, { backgroundColor: '#DCFCE7', borderColor: GREEN }]}>
              <Feather name="check" size={10} color={GREEN} />
              <Text style={[sc.badgeText, { color: GREEN }]}>Approved</Text>
            </View>
          ) : (
            <View style={[sc.badge, { backgroundColor: '#FFF7ED', borderColor: AMBER }]}>
              <Text style={[sc.badgeText, { color: AMBER }]}>Pending</Text>
            </View>
          )}
        </View>

        {/* Row 2: Time range + hours */}
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <Text style={sc.timeText}>{fmtTimeShort(shift.clockIn)}</Text>
            <Text style={{ color: MUTED, fontSize: 13 }}>→</Text>
            <Text style={[sc.timeText, { color: isActive ? GREEN : TEXT }]}>
              {isActive ? 'Active' : shift.clockOut ? fmtTimeShort(shift.clockOut) : '—'}
            </Text>
            {brk > 0 && (
              <Text style={[sc.breakNote, { color: MUTED }]}> · {brk}m break</Text>
            )}
          </View>
          {!isActive && hrs > 0 && (
            <Text style={sc.durationText}>{formatHours(hrs)}</Text>
          )}
        </View>

        {/* Row 3: Pay (director only) */}
        {!isManager && !isActive && shift.hourlyRateCents != null && (
          <View style={sc.payRow}>
            <Feather name="dollar-sign" size={11} color={MUTED} />
            <Text style={[sc.payText, { color: MUTED }]}>
              ${(shift.hourlyRateCents / 100).toFixed(2)}/hr · {fmtAUD(Math.round(hrs * shift.hourlyRateCents))} owing
            </Text>
          </View>
        )}
      </View>
    </Pressable>
  );
}

// ── Payroll Card ───────────────────────────────────────────────────────────────
function PayrollCard({ summaries }: { summaries: StaffPaySummary[] }) {
  if (summaries.length === 0) return null;
  const totalPay   = summaries.reduce((a, s) => a + s.totalPayCents, 0);
  const totalHours = summaries.reduce((a, s) => a + s.totalHours, 0);
  const pending    = summaries.reduce((a, s) => a + s.pendingShifts, 0);
  return (
    <View style={py.card}>
      <View style={py.header}>
        <View style={{ flex: 1 }}>
          <Text style={py.title}>Payroll Summary</Text>
          <Text style={[py.sub, { color: MUTED }]}>
            {totalHours.toFixed(1)}h · {summaries.length} staff
            {pending > 0 ? ` · ${pending} pending` : ''}
          </Text>
        </View>
        <Text style={[py.total, { color: TEXT }]}>{fmtAUD(totalPay)}</Text>
      </View>
      {summaries.map((s, i) => (
        <View key={s.userId} style={[py.row, i > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: BORDER }]}>
          <View style={[py.avatar, { backgroundColor: s.pendingShifts > 0 ? '#FFF7ED' : '#DCFCE7' }]}>
            <Text style={[py.avatarText, { color: s.pendingShifts > 0 ? AMBER : GREEN }]}>{initials(s.name)}</Text>
          </View>
          <View style={{ flex: 1 }}>
            <Text style={py.name}>{s.name}</Text>
            <Text style={[py.pos, { color: MUTED }]}>
              {capitalize(s.position)} · {s.totalHours.toFixed(1)}h
              {s.pendingShifts > 0 && <Text style={{ color: AMBER }}> · {s.pendingShifts} pending</Text>}
            </Text>
          </View>
          {s.hasRate
            ? <Text style={[py.amt, { color: s.pendingShifts > 0 ? AMBER : GREEN }]}>{fmtAUD(s.totalPayCents)}</Text>
            : <Text style={[py.noRate, { color: MUTED }]}>No rate</Text>}
        </View>
      ))}
      {pending > 0 && (
        <View style={[py.warn, { backgroundColor: '#FFF7ED', borderColor: '#FED7AA' }]}>
          <Feather name="alert-circle" size={13} color={AMBER} />
          <Text style={[py.warnText, { color: '#92400E' }]}>Approve all shifts before processing payroll</Text>
        </View>
      )}
    </View>
  );
}

// ── Styles ────────────────────────────────────────────────────────────────────
const sc = StyleSheet.create({
  topBar:        { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, paddingBottom: 12 },
  locationPill:  { flexDirection: 'row', alignItems: 'center', gap: 5, backgroundColor: CARD, borderRadius: 20, paddingHorizontal: 12, paddingVertical: 6, borderWidth: 1, borderColor: BORDER },
  locationText:  { fontSize: 13, fontWeight: '600', color: TEXT },
  chipRow:       { flexDirection: 'row', gap: 8, paddingHorizontal: 16, paddingBottom: 12 },
  chip:          { paddingHorizontal: 14, paddingVertical: 7, borderRadius: 20, borderWidth: 1, borderColor: BORDER },
  chipText:      { fontSize: 13, fontWeight: '600', color: TEXT },
  summaryRow:    { flexDirection: 'row', gap: 10 },
  summaryCard:   { flex: 1, padding: 14, borderRadius: 14, borderWidth: StyleSheet.hairlineWidth, gap: 4, backgroundColor: CARD, borderColor: BORDER, shadowColor: '#000', shadowOffset: { width: 0, height: 1 }, shadowOpacity: 0.04, shadowRadius: 8, elevation: 1 },
  summaryLabel:  { fontSize: 9, fontWeight: '600', letterSpacing: 0.8, color: MUTED },
  summaryValue:  { fontSize: 18, fontWeight: '700', color: TEXT },
  personPill:    { paddingHorizontal: 14, paddingVertical: 8, borderRadius: 20, borderWidth: 1, borderColor: BORDER, backgroundColor: CARD },
  personPillText:{ fontSize: 13, fontWeight: '600' },
  sectionHeader: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingLeft: 2, marginTop: 4 },
  sectionDate:   { fontSize: 14, fontWeight: '700', color: TEXT, flex: 1 },
  sectionHrsBadge:{ backgroundColor: BG, borderRadius: 8, paddingHorizontal: 8, paddingVertical: 3 },
  sectionHrsText:{ fontSize: 12, fontWeight: '600', color: MUTED },
  empty:         { alignItems: 'center', gap: 10, padding: 40, borderRadius: 16, borderWidth: 1, backgroundColor: CARD, borderColor: BORDER },
  emptyTitle:    { fontSize: 16, fontWeight: '600', color: TEXT },
  emptySub:      { fontSize: 13, color: MUTED, textAlign: 'center' },
  // Shift card
  shiftCard:     { flexDirection: 'row', backgroundColor: CARD, borderRadius: 14, borderWidth: 1, borderColor: BORDER, overflow: 'hidden', shadowColor: '#000', shadowOffset: { width: 0, height: 1 }, shadowOpacity: 0.05, shadowRadius: 8, elevation: 2 },
  shiftAccent:   { width: 4, flexShrink: 0 },
  avatar:        { width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center', flexShrink: 0 },
  avatarText:    { fontSize: 13, fontWeight: '700' },
  shiftName:     { fontSize: 15, fontWeight: '600', color: TEXT },
  shiftRole:     { fontSize: 12, marginTop: 1 },
  badge:         { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 8, paddingVertical: 3, borderRadius: 8, borderWidth: 1 },
  badgeText:     { fontSize: 11, fontWeight: '600' },
  liveDot:       { width: 6, height: 6, borderRadius: 3, backgroundColor: BLUE },
  timeText:      { fontSize: 14, fontWeight: '600', color: TEXT },
  breakNote:     { fontSize: 12 },
  durationText:  { fontSize: 14, fontWeight: '700', color: TEXT },
  payRow:        { flexDirection: 'row', alignItems: 'center', gap: 4 },
  payText:       { fontSize: 11 },
  // Header buttons
  selectToggleBtn:      { flexDirection: 'row', alignItems: 'center', gap: 5, backgroundColor: '#FEF2F2', borderWidth: 1, borderColor: '#FECACA', paddingHorizontal: 11, paddingVertical: 7, borderRadius: 10 },
  selectToggleBtnActive:{ backgroundColor: TEXT, borderColor: TEXT },
  selectToggleBtnText:  { fontSize: 12, fontWeight: '700', color: RED },
  exportBtn:     { flexDirection: 'row', alignItems: 'center', gap: 5, backgroundColor: BLUE, paddingHorizontal: 12, paddingVertical: 8, borderRadius: 10 },
  exportBtnText: { color: '#fff', fontSize: 13, fontWeight: '600' },
  addBtn:        { width: 36, height: 36, borderRadius: 18, backgroundColor: BLUE, alignItems: 'center', justifyContent: 'center' },
  // Desktop bulk-delete controls
  bulkBar:          { backgroundColor: CARD, borderRadius: 16, borderWidth: 1, borderColor: '#FECACA', padding: 14, gap: 12, shadowColor: '#000', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.05, shadowRadius: 8, elevation: 2 },
  bulkBarRow:       { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  bulkBarLeft:      { flexDirection: 'row', alignItems: 'center', gap: 12 },
  bulkBarRight:     { flexDirection: 'row', alignItems: 'center', gap: 8 },
  bulkCountText:    { fontSize: 13, fontWeight: '600', color: MUTED },
  bulkSecondaryBtn: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: '#F3F4F6', borderWidth: 1, borderColor: BORDER, paddingHorizontal: 12, paddingVertical: 8, borderRadius: 10 },
  bulkSecondaryText:{ fontSize: 13, fontWeight: '600', color: TEXT },
  bulkDeleteBtn:    { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: RED, paddingHorizontal: 14, paddingVertical: 8, borderRadius: 10, minHeight: 36, justifyContent: 'center' },
  bulkDeleteBtnText:{ fontSize: 13, fontWeight: '700', color: '#fff' },
  bulkConfirmBox:   { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 12, backgroundColor: '#FEF2F2', borderWidth: 1, borderColor: '#FECACA', borderRadius: 12, padding: 12 },
  bulkConfirmTitle: { fontSize: 14, fontWeight: '700', color: '#991B1B' },
  bulkConfirmSub:   { fontSize: 12, color: '#B91C1C' },
  bulkErrorText:    { fontSize: 12, fontWeight: '600', color: RED },
  bulkNoticeBar:    { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: '#F0FDF4', borderWidth: 1, borderColor: '#BBF7D0', borderRadius: 12, paddingHorizontal: 12, paddingVertical: 10 },
  bulkNoticeText:   { flex: 1, fontSize: 13, fontWeight: '600', color: '#166534' },
  selectDayBtn:     { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 8, backgroundColor: '#F3F4F6', borderWidth: 1, borderColor: BORDER },
  selectDayText:    { fontSize: 11, fontWeight: '600', color: TEXT },
  shiftCardSelected:{ borderColor: '#FCA5A5', backgroundColor: '#FFF5F5' },
  checkboxCol:      { justifyContent: 'center', alignItems: 'center', paddingLeft: 12 },
  checkboxBox:      { width: 20, height: 20, borderRadius: 6, borderWidth: 1.5, borderColor: '#CBD5E1', backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center' },
  checkboxBoxChecked:{ backgroundColor: RED, borderColor: RED },
  // Custom date-range panel
  customPanel:      { marginHorizontal: 16, marginBottom: 12, backgroundColor: CARD, borderRadius: 16, borderWidth: 1, borderColor: BORDER, padding: 12, gap: 12, shadowColor: '#000', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.06, shadowRadius: 12, elevation: 3 },
  customPanelRow:   { flexDirection: 'row', gap: 0 },
  customCalCol:     { flex: 1 },
  customCalLabel:   { fontSize: 10, fontWeight: '700', letterSpacing: 0.8, color: MUTED, paddingHorizontal: 4, marginBottom: 6 },
  customPanelDivider: { width: StyleSheet.hairlineWidth, backgroundColor: BORDER, marginHorizontal: 8 },
  customApplyBtn:   { backgroundColor: BLUE, borderRadius: 12, height: 44, alignItems: 'center', justifyContent: 'center' },
  customApplyBtnText:{ color: '#fff', fontSize: 15, fontWeight: '700' },
});

const py = StyleSheet.create({
  card:      { backgroundColor: CARD, borderRadius: 16, borderWidth: 1, borderColor: BORDER, padding: 16, gap: 0 },
  header:    { flexDirection: 'row', alignItems: 'flex-start', gap: 12, marginBottom: 14 },
  title:     { fontSize: 15, fontWeight: '700', color: TEXT },
  sub:       { fontSize: 12, marginTop: 2 },
  total:     { fontSize: 18, fontWeight: '700' },
  row:       { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12 },
  avatar:    { width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center', flexShrink: 0 },
  avatarText:{ fontSize: 13, fontWeight: '700' },
  name:      { fontSize: 14, fontWeight: '600', color: TEXT },
  pos:       { fontSize: 12, marginTop: 1 },
  amt:       { fontSize: 15, fontWeight: '700' },
  noRate:    { fontSize: 13, fontWeight: '500' },
  warn:      { flexDirection: 'row', alignItems: 'center', gap: 8, padding: 10, borderRadius: 10, borderWidth: 1, marginTop: 8 },
  warnText:  { flex: 1, fontSize: 12, fontWeight: '500' },
});
