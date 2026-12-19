import { Feather } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import React, { useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Modal,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  api,
  type DirectorShift,
  type DiscrepancyFlag,
  type ReconciledWorkforceEntry,
} from '@/lib/api';
import {
  AdminButton,
  AdminCard,
  AdminEmptyState,
  AdminSectionHeading,
  AdminStatusBadge,
} from '@/components/director';
import {
  ADMIN_COLORS,
  ADMIN_RADII,
  ADMIN_SPACING,
  AMBER,
  BG,
  BLUE,
  GREEN,
  NAVY,
  RED,
} from '@/components/director/directorColors';

type BadgeTone = 'success' | 'warning' | 'danger' | 'info' | 'neutral';

function fmtAUD(cents: number | null | undefined): string {
  if (cents == null) return '—';
  return `$${(cents / 100).toLocaleString('en-AU', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

function fmtMins(mins: number): string {
  const abs = Math.abs(Math.round(mins));
  const h = Math.floor(abs / 60);
  const m = abs % 60;
  const sign = mins < 0 ? '-' : '';
  if (h === 0) return `${sign}${m}m`;
  if (m === 0) return `${sign}${h}h`;
  return `${sign}${h}h ${m}m`;
}

function fmtTimeIso(iso: string | null): string {
  if (!iso) return '—';
  const d = new Date(iso);
  return d.toLocaleTimeString('en-AU', {
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
    timeZone: 'Australia/Sydney',
  });
}

function fmtHHMM(hhmm: string | null): string {
  if (!hhmm) return '—';
  const [hStr, mStr] = hhmm.split(':');
  const h = parseInt(hStr ?? '0', 10);
  const m = parseInt(mStr ?? '0', 10);
  const suffix = h >= 12 ? 'pm' : 'am';
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}:${String(m).padStart(2, '0')} ${suffix}`;
}

function flagMeta(flag: DiscrepancyFlag, entry: ReconciledWorkforceEntry): { label: string; tone: BadgeTone } {
  switch (flag) {
    case 'missed_clock_out':
      return { label: 'Missed clock-out', tone: 'danger' };
    case 'no_show':
      return { label: 'No-show (0h worked)', tone: 'danger' };
    case 'late_arrival':
      return {
        label: entry.arrivalDeltaMinutes != null ? `Late +${entry.arrivalDeltaMinutes}m` : 'Late arrival',
        tone: 'warning',
      };
    case 'early_departure':
      return {
        label: entry.departureDeltaMinutes != null ? `Left ${Math.abs(entry.departureDeltaMinutes)}m early` : 'Early out',
        tone: 'warning',
      };
    case 'unscheduled_shift':
      return { label: 'Unscheduled shift', tone: 'info' };
    case 'hours_variance':
      return {
        label: entry.varianceMinutes != null
          ? `Variance ${entry.varianceMinutes > 0 ? '+' : ''}${fmtMins(entry.varianceMinutes)}`
          : 'Hours variance',
        tone: 'warning',
      };
    case 'override_applied':
      return { label: 'Manual override', tone: 'neutral' };
  }
}

function statusMeta(status: ReconciledWorkforceEntry['status']): { label: string; tone: BadgeTone } {
  switch (status) {
    case 'in_payroll':
      return { label: 'In Pay Run', tone: 'info' };
    case 'approved':
      return { label: 'Approved', tone: 'success' };
    case 'pending_approval':
      return { label: 'Pending Approval', tone: 'warning' };
    case 'clocked_in':
      return { label: 'Clocked In', tone: 'info' };
    case 'no_show':
      return { label: 'No-Show', tone: 'danger' };
    case 'rostered_upcoming':
      return { label: 'Rostered', tone: 'neutral' };
  }
}

export function WorkforceAuditModal({
  visible,
  onClose,
}: {
  visible: boolean;
  onClose: () => void;
}) {
  const insets = useSafeAreaInsets();
  const { data, isLoading, refetch } = useQuery({
    queryKey: ['workforce-audit-logs'],
    queryFn: () => api.director.workforceAuditLogs({ limit: 80 }),
    enabled: visible,
    staleTime: 15_000,
  });

  const logs = data?.data ?? [];

  return (
    <Modal visible={visible} animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose}>
      <View style={{ flex: 1, backgroundColor: BG }}>
        <View style={[s.modalHeader, { paddingTop: insets.top + 12 }]}>
          <Pressable onPress={onClose} style={s.closeBtn}>
            <Feather name="x" size={18} color={ADMIN_COLORS.ink} />
          </Pressable>
          <Text style={s.modalTitle}>Workforce Audit Trail</Text>
          <Pressable onPress={() => refetch()} style={s.closeBtn}>
            <Feather name="refresh-cw" size={15} color={BLUE} />
          </Pressable>
        </View>

        {isLoading ? (
          <View style={s.centerBox}>
            <ActivityIndicator color={BLUE} />
          </View>
        ) : logs.length === 0 ? (
          <View style={{ padding: ADMIN_SPACING.xl }}>
            <AdminEmptyState
              icon="shield"
              title="No audit records yet"
              description="Every timesheet edit, approval, override, roster change, and payroll run action is logged here."
            />
          </View>
        ) : (
          <ScrollView contentContainerStyle={{ padding: ADMIN_SPACING.lg, gap: 10, paddingBottom: insets.bottom + 32 }}>
            {logs.map((log) => (
              <AdminCard key={log.id} padded>
                <View style={s.auditRowTop}>
                  <AdminStatusBadge
                    label={log.action.replace(/_/g, ' ')}
                    tone={
                      log.action.includes('finalised') || log.action.includes('approved')
                        ? 'success'
                        : log.action.includes('voided') || log.action.includes('deleted')
                          ? 'danger'
                          : 'info'
                    }
                    size="sm"
                  />
                  <Text style={s.auditTime}>
                    {new Date(log.createdAt).toLocaleString('en-AU', {
                      day: 'numeric',
                      month: 'short',
                      hour: '2-digit',
                      minute: '2-digit',
                      timeZone: 'Australia/Sydney',
                    })}
                  </Text>
                </View>
                <Text style={s.auditActor}>
                  {log.actorName ?? 'System'} ({log.actorRole ?? 'director'}) · {log.entityType}
                </Text>
                {log.reason ? (
                  <Text style={s.auditReason}>Reason: {log.reason}</Text>
                ) : null}
              </AdminCard>
            ))}
          </ScrollView>
        )}
      </View>
    </Modal>
  );
}

type IssueFilter = 'all' | 'missed_clock_out' | 'late_arrival' | 'no_show' | 'unscheduled_shift' | 'hours_variance';

export function WorkforceReconciliationPanel({
  from,
  to,
  userId,
  mode,
  isManager,
  allShifts,
  onEditShift,
  onOpenAddShift,
}: {
  from: string;
  to: string;
  userId?: string;
  mode: 'discrepancies' | 'summary_strip';
  isManager: boolean;
  allShifts: DirectorShift[];
  onEditShift: (shift: DirectorShift) => void;
  onOpenAddShift?: () => void;
}) {
  const qc = useQueryClient();
  const [issueFilter, setIssueFilter] = useState<IssueFilter>('all');
  const [auditOpen, setAuditOpen] = useState(false);

  const { data, isLoading, refetch, isFetching } = useQuery({
    queryKey: ['workforce-reconciliation', from, to, userId ?? 'all'],
    queryFn: () => api.director.workforceReconciliation({
      from,
      to,
      userId: userId && userId !== 'all' ? userId : undefined,
    }),
    staleTime: 20_000,
  });

  const approveMutation = useMutation({
    mutationFn: (shiftId: string) => api.director.updateShift(shiftId, { approve: true }),
    onSuccess: async () => {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      await Promise.all([
        qc.invalidateQueries({ queryKey: ['workforce-reconciliation'] }),
        qc.invalidateQueries({ queryKey: ['director-timesheets'] }),
        qc.invalidateQueries({ queryKey: ['payroll-preview'] }),
      ]);
    },
    onError: (err: any) => {
      Alert.alert('Approval failed', err?.message ?? 'Could not approve timesheet.');
    },
  });

  const recon = data?.data;
  const summary = recon?.summary;
  const entries = recon?.entries ?? [];

  const discrepancyEntries = useMemo(() => {
    const flagged = entries.filter((e) => e.flags.length > 0);
    if (issueFilter === 'all') return flagged;
    return flagged.filter((e) => e.flags.includes(issueFilter));
  }, [entries, issueFilter]);

  // Compact reconciliation summary strip embedded at the top of the Timesheets tab
  if (mode === 'summary_strip') {
    if (!summary) return null;
    const rosteredOnly = entries.filter((e) => e.entryType === 'rostered_only');
    return (
      <View style={{ paddingHorizontal: 16, paddingTop: 10, gap: 10 }}>
        <AdminCard padded>
          <View style={s.stripHeader}>
            <View>
              <Text style={s.stripTitle}>Scheduled vs Actual ({from} – {to})</Text>
              <Text style={s.stripSub}>
                Rostered shifts appear automatically without counting unworked slots as paid hours
              </Text>
            </View>
            <Pressable
              onPress={() => setAuditOpen(true)}
              style={s.auditBtn}
              accessibilityLabel="Open workforce audit trail"
            >
              <Feather name="shield" size={13} color={BLUE} />
              <Text style={s.auditBtnText}>Audit Log</Text>
            </Pressable>
          </View>

          <View style={s.kpiGrid}>
            <View style={s.kpiCell}>
              <Text style={s.kpiLabel}>SCHEDULED</Text>
              <Text style={s.kpiVal}>{summary.estimatedRosterHours.toFixed(1)}h</Text>
              {!isManager && summary.estimatedRosterCostCents != null && (
                <Text style={s.kpiMeta}>{fmtAUD(summary.estimatedRosterCostCents)}</Text>
              )}
            </View>
            <View style={[s.kpiCell, s.kpiBorder]}>
              <Text style={s.kpiLabel}>ACTUAL</Text>
              <Text style={[s.kpiVal, { color: NAVY }]}>{summary.actualHours.toFixed(1)}h</Text>
              {!isManager && summary.actualLabourCostCents != null && (
                <Text style={[s.kpiMeta, { color: GREEN }]}>{fmtAUD(summary.actualLabourCostCents)}</Text>
              )}
            </View>
            <View style={[s.kpiCell, s.kpiBorder]}>
              <Text style={s.kpiLabel}>ISSUES</Text>
              <Text style={[s.kpiVal, { color: summary.discrepancyCount > 0 ? AMBER : GREEN }]}>
                {summary.discrepancyCount}
              </Text>
              <Text style={s.kpiMeta}>
                {summary.missedClockOutCount > 0 ? `${summary.missedClockOutCount} open` : 'Checked'}
              </Text>
            </View>
          </View>

          {rosteredOnly.length > 0 && (
            <View style={s.rosteredNotice}>
              <Feather name="calendar" size={13} color={BLUE} />
              <Text style={s.rosteredNoticeText}>
                {rosteredOnly.length} rostered shift{rosteredOnly.length !== 1 ? 's' : ''} in this period have no clock-in yet (0h worked).
              </Text>
            </View>
          )}
        </AdminCard>

        <WorkforceAuditModal visible={auditOpen} onClose={() => setAuditOpen(false)} />
      </View>
    );
  }

  // Full Discrepancies & Reconciliation Review Tab
  const ISSUE_CHIPS: Array<{ key: IssueFilter; label: string; count: number }> = [
    { key: 'all', label: 'All Flags', count: summary?.discrepancyCount ?? 0 },
    { key: 'missed_clock_out', label: 'Missed Out', count: summary?.missedClockOutCount ?? 0 },
    { key: 'late_arrival', label: 'Late', count: summary?.lateArrivalCount ?? 0 },
    { key: 'no_show', label: 'No-Show', count: summary?.noShowCount ?? 0 },
    { key: 'unscheduled_shift', label: 'Unscheduled', count: summary?.unscheduledCount ?? 0 },
    { key: 'hours_variance', label: 'Variance', count: entries.filter((e) => e.flags.includes('hours_variance')).length },
  ];

  const handleEditEntry = (entry: ReconciledWorkforceEntry) => {
    if (!entry.shiftId) {
      onOpenAddShift?.();
      return;
    }
    const existing = allShifts.find((sh) => sh.id === entry.shiftId);
    if (existing) {
      onEditShift(existing);
      return;
    }
    onEditShift({
      id: entry.shiftId,
      userId: entry.userId,
      rosterId: entry.rosterId,
      storeId: entry.storeId,
      clockIn: entry.clockIn ?? new Date().toISOString(),
      clockOut: entry.clockOut,
      hoursWorked: (entry.paidMinutes / 60).toFixed(2),
      unpaidBreakMins: entry.unpaidBreakMins,
      hourlyRateCents: entry.hourlyRateCents,
      approvedAt: entry.approvedAt,
      approvedById: entry.approvedById,
      name: entry.staffName,
      email: entry.staffEmail,
      position: entry.position,
    });
  };

  return (
    <ScrollView
      contentContainerStyle={{ padding: ADMIN_SPACING.lg, gap: 12, paddingBottom: 48 }}
      showsVerticalScrollIndicator={false}
      refreshControl={<RefreshControl refreshing={isFetching && !isLoading} onRefresh={refetch} tintColor={BLUE} />}
    >
      {/* Top KPI summary */}
      {summary && (
        <AdminCard padded>
          <View style={s.stripHeader}>
            <View>
              <Text style={s.stripTitle}>Attendance & Discrepancy Review</Text>
              <Text style={s.stripSub}>{from} – {to}</Text>
            </View>
            <Pressable onPress={() => setAuditOpen(true)} style={s.auditBtn}>
              <Feather name="shield" size={13} color={BLUE} />
              <Text style={s.auditBtnText}>Audit Log</Text>
            </Pressable>
          </View>
          <View style={s.kpiGrid}>
            <View style={s.kpiCell}>
              <Text style={s.kpiLabel}>ROSTERED</Text>
              <Text style={s.kpiVal}>{summary.estimatedRosterHours.toFixed(1)}h</Text>
              {!isManager && summary.estimatedRosterCostCents != null && (
                <Text style={s.kpiMeta}>{fmtAUD(summary.estimatedRosterCostCents)}</Text>
              )}
            </View>
            <View style={[s.kpiCell, s.kpiBorder]}>
              <Text style={s.kpiLabel}>WORKED</Text>
              <Text style={s.kpiVal}>{summary.actualHours.toFixed(1)}h</Text>
              {!isManager && summary.actualLabourCostCents != null && (
                <Text style={[s.kpiMeta, { color: GREEN }]}>{fmtAUD(summary.actualLabourCostCents)}</Text>
              )}
            </View>
            <View style={[s.kpiCell, s.kpiBorder]}>
              <Text style={s.kpiLabel}>PENDING</Text>
              <Text style={[s.kpiVal, { color: summary.pendingApprovalCount > 0 ? AMBER : GREEN }]}>
                {summary.pendingApprovalCount}
              </Text>
              <Text style={s.kpiMeta}>To approve</Text>
            </View>
            <View style={[s.kpiCell, s.kpiBorder]}>
              <Text style={s.kpiLabel}>FLAGGED</Text>
              <Text style={[s.kpiVal, { color: summary.discrepancyCount > 0 ? RED : GREEN }]}>
                {summary.discrepancyCount}
              </Text>
              <Text style={s.kpiMeta}>Issues</Text>
            </View>
          </View>
        </AdminCard>
      )}

      {/* Filter chips */}
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
        {ISSUE_CHIPS.map((chip) => {
          const active = issueFilter === chip.key;
          return (
            <Pressable
              key={chip.key}
              onPress={() => {
                Haptics.selectionAsync();
                setIssueFilter(chip.key);
              }}
              style={[s.chip, active && s.chipActive]}
            >
              <Text style={[s.chipText, active && s.chipTextActive]}>
                {chip.label} ({chip.count})
              </Text>
            </Pressable>
          );
        })}
      </ScrollView>

      {isLoading ? (
        <View style={s.centerBox}>
          <ActivityIndicator color={BLUE} />
        </View>
      ) : discrepancyEntries.length === 0 ? (
        <AdminEmptyState
          icon="check-circle"
          title="No discrepancies in this period"
          description="All rostered shifts and clock-in/out records are reconciled cleanly."
        />
      ) : (
        <View style={{ gap: 10 }}>
          <AdminSectionHeading
            title={`Flagged shifts (${discrepancyEntries.length})`}
            subtitle="Compare scheduled vs actual hours before approving for payroll"
          />
          {discrepancyEntries.map((entry) => {
            const st = statusMeta(entry.status);
            const canApprove = Boolean(entry.shiftId && entry.clockOut && !entry.approvedAt && entry.status !== 'in_payroll');
            const isLocked = entry.payrollRunStatus === 'finalised';

            return (
              <AdminCard key={entry.id} padded>
                <View style={s.entryHeader}>
                  <View style={{ flex: 1 }}>
                    <Text style={s.entryName}>{entry.staffName}</Text>
                    <Text style={s.entrySub}>
                      {entry.date} · {entry.position}
                      {entry.storeName ? ` · ${entry.storeName}` : ''}
                    </Text>
                  </View>
                  <AdminStatusBadge label={st.label} tone={st.tone} size="sm" />
                </View>

                {/* Scheduled vs Actual comparison */}
                <View style={s.compareRow}>
                  <View style={s.compareCol}>
                    <Text style={s.compareLabel}>SCHEDULED</Text>
                    <Text style={s.compareVal}>
                      {entry.rosterStartTime && entry.rosterEndTime
                        ? `${fmtHHMM(entry.rosterStartTime)} – ${fmtHHMM(entry.rosterEndTime)}`
                        : 'Not rostered'}
                    </Text>
                    <Text style={s.compareSub}>
                      {entry.scheduledMinutes > 0 ? fmtMins(entry.scheduledMinutes) : '0m'}
                    </Text>
                  </View>
                  <View style={[s.compareCol, s.compareBorder]}>
                    <Text style={s.compareLabel}>ACTUAL</Text>
                    <Text style={s.compareVal}>
                      {entry.clockIn
                        ? `${fmtTimeIso(entry.clockIn)} – ${entry.clockOut ? fmtTimeIso(entry.clockOut) : 'Open'}`
                        : 'No clock-in'}
                    </Text>
                    <Text style={s.compareSub}>
                      {entry.paidMinutes > 0 ? `${fmtMins(entry.paidMinutes)} paid` : '0h worked'}
                    </Text>
                  </View>
                </View>

                {/* Discrepancy flags */}
                <View style={s.flagWrap}>
                  {entry.flags.map((f) => {
                    const fm = flagMeta(f, entry);
                    return <AdminStatusBadge key={f} label={fm.label} tone={fm.tone} size="sm" />;
                  })}
                </View>

                {/* Actions */}
                <View style={s.actionRow}>
                  {entry.shiftId && !isLocked && (
                    <AdminButton
                      label="Review / Edit"
                      size="sm"
                      variant="secondary"
                      onPress={() => handleEditEntry(entry)}
                      style={{ flex: 1 }}
                    />
                  )}
                  {canApprove && entry.shiftId && (
                    <AdminButton
                      label="Approve"
                      size="sm"
                      loading={approveMutation.isPending && approveMutation.variables === entry.shiftId}
                      onPress={() => approveMutation.mutate(entry.shiftId!)}
                      style={{ flex: 1 }}
                    />
                  )}
                </View>
              </AdminCard>
            );
          })}
        </View>
      )}

      <WorkforceAuditModal visible={auditOpen} onClose={() => setAuditOpen(false)} />
    </ScrollView>
  );
}

const s = StyleSheet.create({
  stripHeader: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 10,
    marginBottom: 10,
  },
  stripTitle: { fontSize: 14, fontWeight: '700', color: ADMIN_COLORS.ink },
  stripSub: { fontSize: 11, color: ADMIN_COLORS.inkMuted, marginTop: 2 },
  auditBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: ADMIN_RADII.pill,
    backgroundColor: ADMIN_COLORS.brandSoft,
  },
  auditBtnText: { fontSize: 11, fontWeight: '700', color: BLUE },
  kpiGrid: {
    flexDirection: 'row',
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: ADMIN_COLORS.borderSubtle,
    paddingTop: 10,
  },
  kpiCell: { flex: 1, alignItems: 'center' },
  kpiBorder: { borderLeftWidth: StyleSheet.hairlineWidth, borderLeftColor: ADMIN_COLORS.borderSubtle },
  kpiLabel: { fontSize: 9, fontWeight: '700', color: ADMIN_COLORS.inkMuted, letterSpacing: 0.5 },
  kpiVal: { fontSize: 16, fontWeight: '800', color: ADMIN_COLORS.ink, marginTop: 2 },
  kpiMeta: { fontSize: 11, color: ADMIN_COLORS.inkMuted, marginTop: 1 },
  rosteredNotice: {
    marginTop: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: ADMIN_RADII.sm,
    backgroundColor: ADMIN_COLORS.brandSoft,
  },
  rosteredNoticeText: { fontSize: 11, fontWeight: '600', color: NAVY, flex: 1 },
  chip: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: ADMIN_RADII.pill,
    backgroundColor: ADMIN_COLORS.surface,
    borderWidth: 1,
    borderColor: ADMIN_COLORS.border,
  },
  chipActive: { backgroundColor: NAVY, borderColor: NAVY },
  chipText: { fontSize: 12, fontWeight: '600', color: ADMIN_COLORS.inkMuted },
  chipTextActive: { color: '#fff' },
  centerBox: { paddingVertical: 40, alignItems: 'center', justifyContent: 'center' },
  entryHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  entryName: { fontSize: 15, fontWeight: '700', color: ADMIN_COLORS.ink },
  entrySub: { fontSize: 12, color: ADMIN_COLORS.inkMuted, marginTop: 2 },
  compareRow: {
    flexDirection: 'row',
    marginTop: 10,
    paddingTop: 10,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: ADMIN_COLORS.borderSubtle,
  },
  compareCol: { flex: 1, paddingRight: 8 },
  compareBorder: {
    borderLeftWidth: StyleSheet.hairlineWidth,
    borderLeftColor: ADMIN_COLORS.borderSubtle,
    paddingLeft: 10,
    paddingRight: 0,
  },
  compareLabel: { fontSize: 10, fontWeight: '700', color: ADMIN_COLORS.inkMuted, letterSpacing: 0.4 },
  compareVal: { fontSize: 13, fontWeight: '600', color: ADMIN_COLORS.ink, marginTop: 2 },
  compareSub: { fontSize: 11, color: ADMIN_COLORS.inkMuted, marginTop: 1 },
  flagWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 10 },
  actionRow: { flexDirection: 'row', gap: 8, marginTop: 12 },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingBottom: 14,
    backgroundColor: ADMIN_COLORS.surface,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: ADMIN_COLORS.border,
  },
  modalTitle: { fontSize: 17, fontWeight: '700', color: ADMIN_COLORS.ink },
  closeBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: ADMIN_COLORS.surfaceSubtle,
    alignItems: 'center',
    justifyContent: 'center',
  },
  auditRowTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  auditTime: { fontSize: 11, color: ADMIN_COLORS.inkMuted },
  auditActor: { fontSize: 13, fontWeight: '600', color: ADMIN_COLORS.ink, marginTop: 6 },
  auditReason: { fontSize: 12, color: ADMIN_COLORS.inkMuted, marginTop: 3 },
});
