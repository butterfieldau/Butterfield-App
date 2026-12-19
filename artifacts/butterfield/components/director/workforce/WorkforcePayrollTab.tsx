import { Feather } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import React, { useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  api,
  type PayrollRunItemRecord,
  type PayrollRunRecord,
  type PayrollStaffSummary,
} from '@/lib/api';
import {
  AdminButton,
  AdminCard,
  AdminEmptyState,
  AdminSectionHeading,
  AdminStatusBadge,
} from '@/components/director';
type BadgeTone = 'success' | 'warning' | 'danger' | 'info' | 'neutral';
import {
  ADMIN_COLORS,
  ADMIN_RADII,
  ADMIN_SPACING,
  AMBER,
  BLUE,
  GREEN,
  NAVY,
  RED,
} from '@/components/director/directorColors';

function fmtAUD(cents: number): string {
  return `$${(cents / 100).toLocaleString('en-AU', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

function runStatusTone(status: PayrollRunRecord['status']): BadgeTone {
  switch (status) {
    case 'finalised':
      return 'success';
    case 'reviewed':
      return 'info';
    case 'draft':
      return 'warning';
    case 'voided':
      return 'danger';
  }
}

function buildSnapshottedPaySlipHtml(
  run: PayrollRunRecord,
  staff: PayrollStaffSummary,
  items: PayrollRunItemRecord[],
): string {
  const staffItems = items.filter((i) => i.userId === staff.userId);
  const rows = staffItems
    .map(
      (i) => `<tr>
      <td>${i.shiftDate}</td>
      <td>${(i.scheduledMinutes / 60).toFixed(2)}h</td>
      <td>${(i.paidMinutes / 60).toFixed(2)}h</td>
      <td>${i.unpaidBreakMins ? `${i.unpaidBreakMins}m` : '—'}</td>
      <td>$${(i.hourlyRateCents / 100).toFixed(2)}/hr</td>
      <td>${fmtAUD(i.grossPayCents)}</td>
    </tr>`,
    )
    .join('');

  return `<!DOCTYPE html><html><head><meta charset="utf-8">
  <style>
    *{box-sizing:border-box}body{font-family:-apple-system,Helvetica,sans-serif;margin:0;padding:40px;color:#1C1C1E;background:#fff}
    .hdr{background:#1A2B4A;color:#fff;padding:24px 28px;border-radius:12px;margin-bottom:20px}
    .hdr h1{font-size:20px;margin:0 0 4px}.hdr .sub{font-size:13px;opacity:.75}
    .grid{display:grid;grid-template-columns:repeat(4,1fr);gap:10px;margin-bottom:20px}
    .box{background:#F9FAFB;border:1px solid #E5E7EB;border-radius:10px;padding:12px 14px}
    .box label{font-size:10px;font-weight:700;color:#6B7280;text-transform:uppercase}
    .box .val{font-size:17px;font-weight:800;margin-top:3px}
    table{width:100%;border-collapse:collapse;font-size:13px}
    th{background:#1A2B4A;color:#fff;padding:9px 10px;text-align:left;font-size:11px}
    td{padding:9px 10px;border-bottom:1px solid #E5E7EB}
    .note{margin-top:18px;font-size:11px;color:#6B7280}
  </style></head><body>
  <div class="hdr">
    <h1>Pay Slip — ${staff.staffName}</h1>
    <div class="sub">Butterfield Cookies Pty Ltd · Period: ${run.periodStart} to ${run.periodEnd} · Status: ${run.status.toUpperCase()}</div>
  </div>
  <div class="grid">
    <div class="box"><label>Gross Pay</label><div class="val">${fmtAUD(staff.grossPayCents)}</div></div>
    <div class="box"><label>Est. Tax (20%)</label><div class="val" style="color:#DC2626">${fmtAUD(staff.taxEstCents)}</div></div>
    <div class="box"><label>Super (11%)</label><div class="val" style="color:#1493FF">${fmtAUD(staff.superCents)}</div></div>
    <div class="box"><label>Net Est.</label><div class="val" style="color:#16A34A">${fmtAUD(staff.netEstCents)}</div></div>
  </div>
  <table><thead><tr>
    <th>Date</th><th>Scheduled</th><th>Paid Hours</th><th>Break</th><th>Snapshotted Rate</th><th>Gross</th>
  </tr></thead><tbody>${rows}</tbody></table>
  <div class="note">Rates and totals are snapshotted from Payroll Run ${run.id.slice(0, 8)} and remain immutable after finalisation.</div>
  </body></html>`;
}

export function WorkforcePayrollTab({
  periodStart,
  periodEnd,
  isManager,
  appliedRange,
  onApplyRange,
}: {
  periodStart: string;
  periodEnd: string;
  isManager: boolean;
  appliedRange: 'w0' | 'w1' | 'w2' | 'w3' | 'custom';
  onApplyRange: (k: 'w0' | 'w1' | 'w2' | 'w3') => void;
}) {
  const qc = useQueryClient();
  const [selectedRunId, setSelectedRunId] = useState<string | null>(null);
  const [reviewNote, setReviewNote] = useState('');
  const [voidReason, setVoidReason] = useState('');
  const [showVoidInput, setShowVoidInput] = useState(false);
  const [exportingStaffId, setExportingStaffId] = useState<string | null>(null);

  const { data: previewData, isLoading: previewLoading, refetch: refetchPreview } = useQuery({
    queryKey: ['payroll-preview', periodStart, periodEnd],
    queryFn: () => api.director.payrollRunPreview({ periodStart, periodEnd }),
    enabled: !isManager,
    staleTime: 15_000,
  });

  const { data: runsData, isLoading: runsLoading, refetch: refetchRuns, isFetching } = useQuery({
    queryKey: ['payroll-runs'],
    queryFn: () => api.director.payrollRuns(),
    enabled: !isManager,
    staleTime: 15_000,
  });

  const { data: detailData, isLoading: detailLoading } = useQuery({
    queryKey: ['payroll-run-detail', selectedRunId],
    queryFn: () => api.director.payrollRunDetail(selectedRunId!),
    enabled: !isManager && Boolean(selectedRunId),
    staleTime: 10_000,
  });

  const invalidatePayroll = async () => {
    await Promise.all([
      qc.invalidateQueries({ queryKey: ['payroll-runs'] }),
      qc.invalidateQueries({ queryKey: ['payroll-preview'] }),
      qc.invalidateQueries({ queryKey: ['payroll-run-detail'] }),
      qc.invalidateQueries({ queryKey: ['workforce-reconciliation'] }),
      qc.invalidateQueries({ queryKey: ['workforce-audit-logs'] }),
    ]);
  };

  const createMut = useMutation({
    mutationFn: () => api.director.payrollRunCreate({ periodStart, periodEnd }),
    onSuccess: async (res) => {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      setSelectedRunId(res.data.run.id);
      await invalidatePayroll();
    },
    onError: (err: any) => Alert.alert('Could not create payroll run', err?.message ?? 'Try again.'),
  });

  const reviewMut = useMutation({
    mutationFn: (id: string) => api.director.payrollRunReview(id, reviewNote.trim() || undefined),
    onSuccess: async () => {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      setReviewNote('');
      await invalidatePayroll();
    },
    onError: (err: any) => Alert.alert('Review failed', err?.message ?? 'Try again.'),
  });

  const finaliseMut = useMutation({
    mutationFn: (id: string) => api.director.payrollRunFinalise(id),
    onSuccess: async () => {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      await invalidatePayroll();
    },
    onError: (err: any) => Alert.alert('Finalisation failed', err?.message ?? 'Try again.'),
  });

  const voidMut = useMutation({
    mutationFn: ({ id, reason }: { id: string; reason: string }) => api.director.payrollRunVoid(id, reason),
    onSuccess: async () => {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
      setShowVoidInput(false);
      setVoidReason('');
      await invalidatePayroll();
    },
    onError: (err: any) => Alert.alert('Void failed', err?.message ?? 'Try again.'),
  });

  if (isManager) {
    return (
      <View style={{ padding: ADMIN_SPACING.xl }}>
        <AdminEmptyState
          icon="lock"
          title="Director-only payroll access"
          description="Payroll runs and employee pay rates are restricted to Directors and Masters. You can still review rosters, discrepancies, and approve timesheets."
        />
      </View>
    );
  }

  const preview = previewData?.data;
  const runs = runsData?.data ?? [];
  const activeDetail = detailData?.data;

  const sharePaySlip = async (run: PayrollRunRecord, staff: PayrollStaffSummary, items: PayrollRunItemRecord[]) => {
    setExportingStaffId(staff.userId);
    try {
      const html = buildSnapshottedPaySlipHtml(run, staff, items);
      if (Platform.OS === 'web') {
        const iframe = document.createElement('iframe');
        iframe.style.cssText = 'position:fixed;top:0;left:0;width:100%;height:100%;border:none;z-index:99999;background:#fff;';
        document.body.appendChild(iframe);
        iframe.contentDocument!.open();
        iframe.contentDocument!.write(html);
        iframe.contentDocument!.close();
        setTimeout(() => {
          iframe.contentWindow?.print();
          setTimeout(() => document.body.removeChild(iframe), 1500);
        }, 400);
        return;
      }
      const { uri } = await Print.printToFileAsync({ html, base64: false });
      const canShare = await Sharing.isAvailableAsync();
      if (canShare) {
        await Sharing.shareAsync(uri, { mimeType: 'application/pdf', dialogTitle: `${staff.staffName} Pay Slip`, UTI: 'com.adobe.pdf' });
      } else {
        Alert.alert('Saved', `Pay slip saved to: ${uri}`);
      }
    } catch (e: any) {
      Alert.alert('Export Error', e?.message ?? 'Could not generate pay slip.');
    } finally {
      setExportingStaffId(null);
    }
  };

  const confirmFinalise = (run: PayrollRunRecord) => {
    const msg = `Lock ${run.shiftCount} shift(s) totalling ${fmtAUD(run.totalGrossCents)}? Finalised payroll runs cannot be edited or voided, and snapshotted pay rates are permanently preserved.`;
    if (Platform.OS === 'web') {
      if (typeof window !== 'undefined' && window.confirm(`Finalise Payroll Run\n\n${msg}`)) {
        finaliseMut.mutate(run.id);
      }
      return;
    }
    Alert.alert(
      'Finalise Payroll Run',
      msg,
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Finalise & Lock', style: 'default', onPress: () => finaliseMut.mutate(run.id) },
      ],
    );
  };

  const PERIOD_OPTS: Array<{ key: 'w0' | 'w1' | 'w2' | 'w3'; label: string }> = [
    { key: 'w0', label: 'This Week' },
    { key: 'w1', label: 'Last Week' },
    { key: 'w2', label: '2 Weeks Ago' },
    { key: 'w3', label: '3 Weeks Ago' },
  ];

  return (
    <ScrollView
      contentContainerStyle={{ padding: ADMIN_SPACING.lg, gap: 14, paddingBottom: 56 }}
      showsVerticalScrollIndicator={false}
      refreshControl={
        <RefreshControl
          refreshing={isFetching && !runsLoading}
          onRefresh={() => {
            refetchPreview();
            refetchRuns();
          }}
          tintColor={BLUE}
        />
      }
    >
      {/* Period Selector */}
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
        {PERIOD_OPTS.map(({ key, label }) => {
          const active = appliedRange === key;
          return (
            <Pressable
              key={key}
              onPress={() => {
                Haptics.selectionAsync();
                onApplyRange(key);
              }}
              style={[s.periodChip, active && s.periodChipActive]}
            >
              <Text style={[s.periodChipText, active && s.periodChipTextActive]}>{label}</Text>
            </Pressable>
          );
        })}
      </ScrollView>

      {/* Period Cost Comparison & Draft Generator */}
      <AdminCard padded>
        <View style={s.headerRow}>
          <View style={{ flex: 1 }}>
            <Text style={s.cardTitle}>Period Payroll Preview</Text>
            <Text style={s.cardSub}>{periodStart} – {periodEnd}</Text>
          </View>
          {preview?.existingRun && (
            <AdminStatusBadge
              label={`Run: ${preview.existingRun.status}`}
              tone={runStatusTone(preview.existingRun.status as PayrollRunRecord['status'])}
              size="sm"
            />
          )}
        </View>

        {previewLoading ? (
          <View style={{ paddingVertical: 20, alignItems: 'center' }}>
            <ActivityIndicator color={BLUE} />
          </View>
        ) : preview ? (
          <>
            <View style={s.costGrid}>
              <View style={s.costCell}>
                <Text style={s.costLabel}>EST. ROSTER</Text>
                <Text style={s.costAmount}>{fmtAUD(preview.estimatedRosterCostCents)}</Text>
                <Text style={s.costMeta}>{preview.estimatedRosterHours.toFixed(1)}h</Text>
              </View>
              <View style={[s.costCell, s.costBorder]}>
                <Text style={s.costLabel}>ACTUAL LABOUR</Text>
                <Text style={s.costAmount}>{fmtAUD(preview.actualLabourCostCents)}</Text>
                <Text style={s.costMeta}>{preview.actualHours.toFixed(1)}h</Text>
              </View>
              <View style={[s.costCell, s.costBorder]}>
                <Text style={s.costLabel}>READY PAYROLL</Text>
                <Text style={[s.costAmount, { color: GREEN }]}>{fmtAUD(preview.totalGrossCents)}</Text>
                <Text style={s.costMeta}>{preview.shiftCount} approved</Text>
              </View>
            </View>

            {(preview.unapprovedCompletedCount > 0 || preview.openShiftsCount > 0) && (
              <View style={s.warnBox}>
                <Feather name="alert-triangle" size={14} color={AMBER} />
                <Text style={s.warnText}>
                  {preview.unapprovedCompletedCount > 0
                    ? `${preview.unapprovedCompletedCount} completed shift(s) are unapproved and excluded. `
                    : ''}
                  {preview.openShiftsCount > 0
                    ? `${preview.openShiftsCount} shift(s) are still clocked in.`
                    : ''}
                </Text>
              </View>
            )}

            <View style={{ marginTop: 12 }}>
              {preview.existingRun ? (
                <AdminButton
                  label="Open Existing Pay Run"
                  variant="secondary"
                  onPress={() => setSelectedRunId(preview.existingRun!.id)}
                />
              ) : (
                <AdminButton
                  label={
                    preview.shiftCount > 0
                      ? `Generate Draft Pay Run (${preview.shiftCount} approved shift${preview.shiftCount !== 1 ? 's' : ''})`
                      : 'Approve timesheets to generate pay run'
                  }
                  disabled={preview.shiftCount === 0}
                  loading={createMut.isPending}
                  onPress={() => createMut.mutate()}
                />
              )}
            </View>
          </>
        ) : null}
      </AdminCard>

      {/* Active Selected Payroll Run Detail & Review/Finalise Workflow */}
      {selectedRunId && (
        <AdminCard padded>
          {detailLoading || !activeDetail ? (
            <View style={{ paddingVertical: 20, alignItems: 'center' }}>
              <ActivityIndicator color={BLUE} />
            </View>
          ) : (
            <>
              <View style={s.headerRow}>
                <View style={{ flex: 1 }}>
                  <Text style={s.cardTitle}>
                    Payroll Run · {activeDetail.run.periodStart} – {activeDetail.run.periodEnd}
                  </Text>
                  <Text style={s.cardSub}>
                    Created by {activeDetail.run.createdByName ?? 'Director'} · {activeDetail.run.staffCount} staff · {activeDetail.run.shiftCount} shifts
                  </Text>
                </View>
                <AdminStatusBadge
                  label={activeDetail.run.status.toUpperCase()}
                  tone={runStatusTone(activeDetail.run.status)}
                  size="sm"
                />
              </View>

              {/* Stepper */}
              <View style={s.stepper}>
                {(['draft', 'reviewed', 'finalised'] as const).map((step, idx) => {
                  const reached =
                    activeDetail.run.status === step ||
                    (activeDetail.run.status === 'reviewed' && idx === 0) ||
                    activeDetail.run.status === 'finalised';
                  return (
                    <View key={step} style={s.stepItem}>
                      <View style={[s.stepDot, reached && s.stepDotActive]} />
                      <Text style={[s.stepText, reached && s.stepTextActive]}>
                        {idx + 1}. {step.charAt(0).toUpperCase() + step.slice(1)}
                      </Text>
                    </View>
                  );
                })}
              </View>

              {/* Totals Breakdown */}
              <View style={s.totalsBox}>
                <View style={s.totRow}>
                  <Text style={s.totLbl}>Estimated Roster Cost ({activeDetail.run.estimatedRosterHours.toFixed(1)}h)</Text>
                  <Text style={s.totVal}>{fmtAUD(activeDetail.run.estimatedRosterCostCents)}</Text>
                </View>
                <View style={s.totRow}>
                  <Text style={s.totLbl}>Actual Labour Cost ({activeDetail.run.actualHours.toFixed(1)}h)</Text>
                  <Text style={s.totVal}>{fmtAUD(activeDetail.run.actualLabourCostCents)}</Text>
                </View>
                <View style={[s.totRow, s.totDivider]}>
                  <Text style={[s.totLbl, { fontWeight: '700', color: NAVY }]}>Snapshotted Gross Payroll</Text>
                  <Text style={[s.totVal, { fontWeight: '800', color: NAVY }]}>{fmtAUD(activeDetail.run.totalGrossCents)}</Text>
                </View>
                <View style={s.totRow}>
                  <Text style={s.totLbl}>Estimated Tax (20%)</Text>
                  <Text style={[s.totVal, { color: RED }]}>{fmtAUD(activeDetail.run.totalTaxEstCents)}</Text>
                </View>
                <View style={s.totRow}>
                  <Text style={s.totLbl}>Superannuation (11%)</Text>
                  <Text style={[s.totVal, { color: BLUE }]}>{fmtAUD(activeDetail.run.totalSuperCents)}</Text>
                </View>
                <View style={s.totRow}>
                  <Text style={[s.totLbl, { fontWeight: '700', color: GREEN }]}>Estimated Net Payroll</Text>
                  <Text style={[s.totVal, { fontWeight: '800', color: GREEN }]}>{fmtAUD(activeDetail.run.totalNetEstCents)}</Text>
                </View>
              </View>

              {/* Review / Finalise Controls */}
              {activeDetail.run.status === 'draft' && (
                <View style={{ marginTop: 12, gap: 8 }}>
                  <TextInput
                    style={s.input}
                    value={reviewNote}
                    onChangeText={setReviewNote}
                    placeholder="Optional review note (logged to audit trail)…"
                    placeholderTextColor={ADMIN_COLORS.inkFaint}
                  />
                  <View style={{ flexDirection: 'row', gap: 8 }}>
                    <AdminButton
                      label="Mark Reviewed"
                      loading={reviewMut.isPending}
                      onPress={() => reviewMut.mutate(activeDetail.run.id)}
                      style={{ flex: 2 }}
                    />
                    <AdminButton
                      label="Void Draft"
                      variant="danger"
                      onPress={() => setShowVoidInput((v) => !v)}
                      style={{ flex: 1 }}
                    />
                  </View>
                </View>
              )}

              {activeDetail.run.status === 'reviewed' && (
                <View style={{ marginTop: 12, gap: 8 }}>
                  <View style={s.reviewedBanner}>
                    <Feather name="check-circle" size={14} color={BLUE} />
                    <Text style={s.reviewedText}>
                      Reviewed by {activeDetail.run.reviewedByName ?? 'Director'}
                      {activeDetail.run.reviewNote ? ` · "${activeDetail.run.reviewNote}"` : ''}
                    </Text>
                  </View>
                  <View style={{ flexDirection: 'row', gap: 8 }}>
                    <AdminButton
                      label="Finalise & Lock Pay Run"
                      loading={finaliseMut.isPending}
                      onPress={() => confirmFinalise(activeDetail.run)}
                      style={{ flex: 2 }}
                    />
                    <AdminButton
                      label="Void"
                      variant="danger"
                      onPress={() => setShowVoidInput((v) => !v)}
                      style={{ flex: 1 }}
                    />
                  </View>
                </View>
              )}

              {activeDetail.run.status === 'finalised' && (
                <View style={s.finalisedBanner}>
                  <Feather name="lock" size={14} color={GREEN} />
                  <Text style={s.finalisedText}>
                    Finalised by {activeDetail.run.finalisedByName ?? 'Director'} · Pay rates are permanently snapshotted.
                  </Text>
                </View>
              )}

              {showVoidInput && activeDetail.run.status !== 'finalised' && activeDetail.run.status !== 'voided' && (
                <View style={{ marginTop: 10, gap: 8 }}>
                  <TextInput
                    style={s.input}
                    value={voidReason}
                    onChangeText={setVoidReason}
                    placeholder="Reason for voiding this draft run (required)…"
                    placeholderTextColor={ADMIN_COLORS.inkFaint}
                  />
                  <AdminButton
                    label="Confirm Void Run"
                    variant="danger"
                    disabled={!voidReason.trim()}
                    loading={voidMut.isPending}
                    onPress={() => voidMut.mutate({ id: activeDetail.run.id, reason: voidReason.trim() })}
                  />
                </View>
              )}

              {/* Per-Staff Snapshotted Lines */}
              <View style={{ marginTop: 16, gap: 8 }}>
                <Text style={s.subHeading}>STAFF BREAKDOWN (SNAPSHOTTED RATES)</Text>
                {activeDetail.staffBreakdown.map((st) => (
                  <View key={st.userId} style={s.staffRow}>
                    <View style={{ flex: 1 }}>
                      <Text style={s.staffName}>{st.staffName}</Text>
                      <Text style={s.staffMeta}>
                        {st.shiftCount} shift{st.shiftCount !== 1 ? 's' : ''} · {(st.paidMinutes / 60).toFixed(2)}h · ${(st.hourlyRateCents / 100).toFixed(2)}/hr
                      </Text>
                    </View>
                    <View style={{ alignItems: 'flex-end', gap: 4 }}>
                      <Text style={s.staffPay}>{fmtAUD(st.grossPayCents)}</Text>
                      <Pressable
                        onPress={() => sharePaySlip(activeDetail.run, st, activeDetail.items)}
                        disabled={exportingStaffId === st.userId}
                        style={s.slipBtn}
                      >
                        <Feather name="download" size={11} color={BLUE} />
                        <Text style={s.slipBtnText}>Pay Slip</Text>
                      </Pressable>
                    </View>
                  </View>
                ))}
              </View>
            </>
          )}
        </AdminCard>
      )}

      {/* Historical Persisted Payroll Runs */}
      <AdminSectionHeading
        title={`Persisted Payroll Runs (${runs.length})`}
        subtitle="Immutable historical payroll records with snapshotted rates"
      />
      {runsLoading ? (
        <View style={{ paddingVertical: 20, alignItems: 'center' }}>
          <ActivityIndicator color={BLUE} />
        </View>
      ) : runs.length === 0 ? (
        <AdminEmptyState
          icon="dollar-sign"
          title="No payroll runs created yet"
          description="Approve completed timesheets and generate your first draft payroll run above."
        />
      ) : (
        <View style={{ gap: 8 }}>
          {runs.map((run) => {
            const isSelected = selectedRunId === run.id;
            return (
              <Pressable
                key={run.id}
                onPress={() => {
                  Haptics.selectionAsync();
                  setSelectedRunId(run.id);
                  setShowVoidInput(false);
                }}
              >
                <AdminCard padded style={isSelected ? { borderColor: BLUE, borderWidth: 1.5 } : undefined}>
                  <View style={s.headerRow}>
                    <View style={{ flex: 1 }}>
                      <Text style={s.runPeriod}>{run.periodStart} – {run.periodEnd}</Text>
                      <Text style={s.cardSub}>
                        {run.staffCount} staff · {run.shiftCount} shifts · {run.actualHours.toFixed(1)}h actual
                      </Text>
                    </View>
                    <View style={{ alignItems: 'flex-end', gap: 4 }}>
                      <Text style={s.runTotal}>{fmtAUD(run.totalGrossCents)}</Text>
                      <AdminStatusBadge label={run.status} tone={runStatusTone(run.status)} size="sm" />
                    </View>
                  </View>
                </AdminCard>
              </Pressable>
            );
          })}
        </View>
      )}
    </ScrollView>
  );
}

const s = StyleSheet.create({
  periodChip: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: ADMIN_RADII.pill,
    backgroundColor: ADMIN_COLORS.surface,
    borderWidth: 1,
    borderColor: ADMIN_COLORS.border,
  },
  periodChipActive: { backgroundColor: NAVY, borderColor: NAVY },
  periodChipText: { fontSize: 12, fontWeight: '600', color: ADMIN_COLORS.inkMuted },
  periodChipTextActive: { color: '#fff' },
  headerRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  cardTitle: { fontSize: 15, fontWeight: '700', color: ADMIN_COLORS.ink },
  cardSub: { fontSize: 12, color: ADMIN_COLORS.inkMuted, marginTop: 2 },
  costGrid: {
    flexDirection: 'row',
    marginTop: 12,
    paddingTop: 12,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: ADMIN_COLORS.borderSubtle,
  },
  costCell: { flex: 1, alignItems: 'center' },
  costBorder: { borderLeftWidth: StyleSheet.hairlineWidth, borderLeftColor: ADMIN_COLORS.borderSubtle },
  costLabel: { fontSize: 9, fontWeight: '700', color: ADMIN_COLORS.inkMuted, letterSpacing: 0.4 },
  costAmount: { fontSize: 15, fontWeight: '800', color: ADMIN_COLORS.ink, marginTop: 3 },
  costMeta: { fontSize: 11, color: ADMIN_COLORS.inkMuted, marginTop: 1 },
  warnBox: {
    marginTop: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    padding: 10,
    borderRadius: ADMIN_RADII.sm,
    backgroundColor: '#FFFBEB',
    borderWidth: 1,
    borderColor: '#FDE68A',
  },
  warnText: { fontSize: 12, color: '#92400E', flex: 1 },
  stepper: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 12,
    paddingVertical: 8,
    paddingHorizontal: 10,
    backgroundColor: ADMIN_COLORS.surfaceSubtle,
    borderRadius: ADMIN_RADII.sm,
  },
  stepItem: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  stepDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: ADMIN_COLORS.border },
  stepDotActive: { backgroundColor: BLUE },
  stepText: { fontSize: 11, fontWeight: '600', color: ADMIN_COLORS.inkMuted },
  stepTextActive: { color: NAVY },
  totalsBox: {
    marginTop: 12,
    padding: 12,
    borderRadius: ADMIN_RADII.md,
    backgroundColor: ADMIN_COLORS.surfaceSubtle,
    gap: 6,
  },
  totRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  totDivider: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: ADMIN_COLORS.border,
    paddingTop: 6,
    marginTop: 2,
  },
  totLbl: { fontSize: 12, color: ADMIN_COLORS.inkMuted },
  totVal: { fontSize: 13, fontWeight: '700', color: ADMIN_COLORS.ink },
  input: {
    borderWidth: 1,
    borderColor: ADMIN_COLORS.border,
    borderRadius: ADMIN_RADII.md,
    paddingHorizontal: 12,
    paddingVertical: 9,
    fontSize: 13,
    color: ADMIN_COLORS.ink,
    backgroundColor: ADMIN_COLORS.surface,
  },
  reviewedBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    padding: 10,
    borderRadius: ADMIN_RADII.sm,
    backgroundColor: ADMIN_COLORS.brandSoft,
  },
  reviewedText: { fontSize: 12, fontWeight: '600', color: NAVY, flex: 1 },
  finalisedBanner: {
    marginTop: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    padding: 10,
    borderRadius: ADMIN_RADII.sm,
    backgroundColor: '#ECFDF5',
    borderWidth: 1,
    borderColor: '#A7F3D0',
  },
  finalisedText: { fontSize: 12, fontWeight: '600', color: '#065F46', flex: 1 },
  subHeading: { fontSize: 10, fontWeight: '700', color: ADMIN_COLORS.inkMuted, letterSpacing: 0.6 },
  staffRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 10,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: ADMIN_COLORS.borderSubtle,
  },
  staffName: { fontSize: 14, fontWeight: '600', color: ADMIN_COLORS.ink },
  staffMeta: { fontSize: 12, color: ADMIN_COLORS.inkMuted, marginTop: 2 },
  staffPay: { fontSize: 14, fontWeight: '700', color: NAVY },
  slipBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: ADMIN_RADII.sm,
    backgroundColor: ADMIN_COLORS.brandSoft,
  },
  slipBtnText: { fontSize: 11, fontWeight: '600', color: BLUE },
  runPeriod: { fontSize: 14, fontWeight: '700', color: ADMIN_COLORS.ink },
  runTotal: { fontSize: 15, fontWeight: '800', color: NAVY },
});
