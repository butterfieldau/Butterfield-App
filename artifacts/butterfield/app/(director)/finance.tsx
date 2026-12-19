import { Feather } from '@expo/vector-icons';
import * as FileSystem from 'expo-file-system';
import * as Haptics from 'expo-haptics';
import * as Sharing from 'expo-sharing';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { getFinanceFilterSnapshot, patchFinanceFilterSnapshot } from '@/lib/directorFilterStore';
import {
  api,
  getFreshAccessToken,
  type FinanceOverviewResponse,
  type FinanceTransactionItem,
} from '@/lib/api';
import { router } from '@/lib/directorRouter';
import { DirectorStandaloneScreen } from '@/components/DirectorStandaloneScreen';
import {
  AdminButton,
  AdminCard,
  AdminEmptyState,
  AdminErrorState,
  AdminLoadingState,
  AdminSectionHeading,
  AdminSegmentedControl,
  AdminStatusBadge,
  type AdminSegmentOption,
} from '@/components/director';
import {
  ADMIN_COLORS,
  ADMIN_RADII,
  ADMIN_SPACING,
  AMBER,
  BLUE,
  GREEN,
  RED,
} from '@/components/director/directorColors';
import ReportDateRangePicker, {
  getPresetRange,
  type DateRange,
  type RangePreset,
} from '@/components/director/ReportDateRangePicker';
import HBar from '@/components/director/HBar';
import { fmtAUD, fmtDisplayDate } from '@/components/director/reportHelpers';

const API_BASE =
  Platform.OS === 'web'
    ? '/api'
    : process.env.EXPO_PUBLIC_DOMAIN
      ? `https://${process.env.EXPO_PUBLIC_DOMAIN}/api`
      : 'http://localhost:80/api';

type FinanceTab = 'overview' | 'transactions' | 'refunds' | 'wholesale' | 'costs' | 'exports';
type ChannelFilter = 'all' | 'pos' | 'app' | 'wholesale';
type TenderFilter = 'all' | 'eftpos' | 'cash' | 'split' | 'other' | 'wholesale';

const TAB_OPTIONS: AdminSegmentOption<FinanceTab>[] = [
  { key: 'overview',     label: 'Overview',     icon: 'pie-chart' },
  { key: 'transactions', label: 'Transactions', icon: 'list' },
  { key: 'refunds',      label: 'Refunds',      icon: 'rotate-ccw' },
  { key: 'wholesale',    label: 'Receivables',  icon: 'file-text' },
  { key: 'costs',        label: 'Payroll & Costs', icon: 'briefcase' },
  { key: 'exports',      label: 'Exports',      icon: 'download' },
];

const CHANNEL_FILTERS: Array<{ key: ChannelFilter; label: string }> = [
  { key: 'all',       label: 'All Channels' },
  { key: 'pos',       label: 'POS' },
  { key: 'app',       label: 'Retail App' },
  { key: 'wholesale', label: 'Wholesale' },
];

const TENDER_FILTERS: Array<{ key: TenderFilter; label: string }> = [
  { key: 'all',       label: 'All Tenders' },
  { key: 'eftpos',    label: 'EFTPOS' },
  { key: 'cash',      label: 'Cash' },
  { key: 'split',     label: 'Split' },
  { key: 'wholesale', label: 'Wholesale' },
  { key: 'other',     label: 'Other' },
];

type ExportDef = {
  id: string;
  title: string;
  desc: string;
  format: 'XLSX' | 'CSV';
  icon: React.ComponentProps<typeof Feather>['name'];
  color: string;
  endpoint: (from: string, to: string) => string;
  filename: (from: string, to: string) => string;
  mimeType: string;
};

const EXPORT_DEFS: ExportDef[] = [
  {
    id: 'xlsx-business',
    title: 'Reconciled Financial Report',
    desc: 'Full multi-sheet workbook: collected revenue, tenders, reconciled item sales, refunds, payroll & wastage',
    format: 'XLSX',
    icon: 'bar-chart-2',
    color: BLUE,
    endpoint: (from, to) => `${API_BASE}/director/reports/export?from=${from}&to=${to}`,
    filename: (from, to) => `butterfield-report-${from}-to-${to}.xlsx`,
    mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  },
  {
    id: 'csv-summary',
    title: 'Financial Summary (P&L)',
    desc: 'Collected revenue, GST, tenders, refunds, wholesale receivables, payroll & wastage',
    format: 'CSV',
    icon: 'file-text',
    color: GREEN,
    endpoint: (from, to) => `${API_BASE}/director/finance/export/csv?type=summary&from=${from}&to=${to}`,
    filename: (from, to) => `butterfield-summary-${from}-to-${to}.csv`,
    mimeType: 'text/csv',
  },
  {
    id: 'csv-transactions',
    title: 'Unified Transactions Ledger',
    desc: 'All POS, Retail App, and Wholesale transactions with split-safe tender allocations',
    format: 'CSV',
    icon: 'list',
    color: '#6366F1',
    endpoint: (from, to) => `${API_BASE}/director/finance/export/csv?type=transactions&from=${from}&to=${to}`,
    filename: (from, to) => `butterfield-transactions-${from}-to-${to}.csv`,
    mimeType: 'text/csv',
  },
  {
    id: 'csv-products',
    title: 'Reconciled Product Sales',
    desc: 'Item-level units and line revenue with discounts, surcharges & fees reconciled to order revenue',
    format: 'CSV',
    icon: 'shopping-bag',
    color: '#0D9488',
    endpoint: (from, to) => `${API_BASE}/director/finance/export/csv?type=products&from=${from}&to=${to}`,
    filename: (from, to) => `butterfield-products-${from}-to-${to}.csv`,
    mimeType: 'text/csv',
  },
  {
    id: 'csv-payroll',
    title: 'Payroll Labour Costs',
    desc: 'Snapshotted shift hours, hourly rates, gross pay, superannuation & run status',
    format: 'CSV',
    icon: 'users',
    color: '#8B5CF6',
    endpoint: (from, to) => `${API_BASE}/director/finance/export/csv?type=payroll&from=${from}&to=${to}`,
    filename: (from, to) => `butterfield-payroll-${from}-to-${to}.csv`,
    mimeType: 'text/csv',
  },
  {
    id: 'csv-wastage',
    title: 'Wastage & Logged Expenses',
    desc: 'Logged wastage items, reasons, staff attribution & estimated cost breakdown',
    format: 'CSV',
    icon: 'trash-2',
    color: AMBER,
    endpoint: (from, to) => `${API_BASE}/director/finance/export/csv?type=wastage&from=${from}&to=${to}`,
    filename: (from, to) => `butterfield-wastage-${from}-to-${to}.csv`,
    mimeType: 'text/csv',
  },
  {
    id: 'csv-wholesale',
    title: 'Wholesale Invoices & Orders',
    desc: 'Wholesale orders, invoice numbers, due dates, payment status & refunds',
    format: 'CSV',
    icon: 'package',
    color: '#059669',
    endpoint: (from, to) => `${API_BASE}/director/finance/export/csv?type=wholesale&from=${from}&to=${to}`,
    filename: (from, to) => `butterfield-wholesale-${from}-to-${to}.csv`,
    mimeType: 'text/csv',
  },
];

function calcDeltaPct(curr: number, prev: number): { label: string; up: boolean } | null {
  if (prev <= 0) return curr > 0 ? { label: '+100%', up: true } : null;
  const pct = Math.round(((curr - prev) / prev) * 100);
  return { label: `${pct >= 0 ? '+' : ''}${pct}%`, up: pct >= 0 };
}

function MetricTile({
  label,
  value,
  sub,
  toneColor = ADMIN_COLORS.ink,
}: {
  label: string;
  value: string;
  sub?: string;
  toneColor?: string;
}) {
  return (
    <View style={s.metricTile}>
      <Text style={s.metricLabel} numberOfLines={1}>{label}</Text>
      <Text style={[s.metricValue, { color: toneColor }]} numberOfLines={1} adjustsFontSizeToFit>
        {value}
      </Text>
      {!!sub && <Text style={s.metricSub} numberOfLines={1}>{sub}</Text>}
    </View>
  );
}

function KeyValueRow({
  label,
  sub,
  value,
  valueColor = ADMIN_COLORS.ink,
  last = false,
}: {
  label: string;
  sub?: string;
  value: string;
  valueColor?: string;
  last?: boolean;
}) {
  return (
    <View style={[s.kvRow, !last && s.kvBorder]}>
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={s.kvLabel} numberOfLines={1}>{label}</Text>
        {!!sub && <Text style={s.kvSub} numberOfLines={1}>{sub}</Text>}
      </View>
      <Text style={[s.kvValue, { color: valueColor }]}>{value}</Text>
    </View>
  );
}

export default function DirectorFinanceScreen() {
  const insets = useSafeAreaInsets();
  const savedFinance = getFinanceFilterSnapshot();
  const [tab, setTab] = useState<FinanceTab>(savedFinance.tab);
  const [preset, setPreset] = useState<RangePreset>(savedFinance.preset as RangePreset);
  const [customRange, setCustomRange] = useState<DateRange>(() =>
    savedFinance.customRange ?? getPresetRange((savedFinance.preset === 'custom' ? 'month' : savedFinance.preset) as RangePreset),
  );
  const [channelFilter, setChannelFilter] = useState<ChannelFilter>(savedFinance.channelFilter);
  const [tenderFilter, setTenderFilter] = useState<TenderFilter>(savedFinance.tenderFilter);
  const [downloadingId, setDownloadingId] = useState<string | null>(null);

  useEffect(() => {
    patchFinanceFilterSnapshot({
      tab,
      preset: preset as any,
      customRange: preset === 'custom' ? customRange : null,
      channelFilter,
      tenderFilter,
    });
  }, [tab, preset, customRange, channelFilter, tenderFilter]);

  const range = useMemo<DateRange>(
    () => (preset === 'custom' ? customRange : getPresetRange(preset)),
    [preset, customRange],
  );

  const handlePreset = useCallback((p: RangePreset) => {
    setPreset(p);
    if (p !== 'custom') setCustomRange(getPresetRange(p));
  }, []);

  const {
    data: overviewRes,
    isLoading: overviewLoading,
    isError: overviewError,
    refetch: refetchOverview,
    isRefetching: overviewRefetching,
  } = useQuery({
    queryKey: ['director-finance-overview', range.from, range.to],
    queryFn: () => api.director.financeOverview({ from: range.from, to: range.to }),
    staleTime: 30_000,
    placeholderData: keepPreviousData,
  });

  const {
    data: txRes,
    isLoading: txLoading,
    isError: txError,
    refetch: refetchTx,
    isRefetching: txRefetching,
  } = useQuery({
    queryKey: ['director-finance-transactions', range.from, range.to, channelFilter, tenderFilter],
    queryFn: () =>
      api.director.financeTransactions({
        from: range.from,
        to: range.to,
        channel: channelFilter,
        tender: tenderFilter,
        limit: 150,
      }),
    enabled: tab === 'transactions',
    staleTime: 30_000,
    placeholderData: keepPreviousData,
  });

  const overview: FinanceOverviewResponse | undefined = overviewRes?.data;
  const transactions: FinanceTransactionItem[] = txRes?.data?.transactions ?? [];

  const handleDownload = useCallback(
    async (exp: ExportDef) => {
      setDownloadingId(exp.id);
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
      try {
        const token = await getFreshAccessToken();
        const url = exp.endpoint(range.from, range.to);
        const filename = exp.filename(range.from, range.to);
        const res = await fetch(url, { headers: { Authorization: `Bearer ${token ?? ''}` } });
        if (!res.ok) throw new Error(await res.text());

        if (Platform.OS === 'web') {
          const blob = await res.blob();
          const objUrl = URL.createObjectURL(blob);
          const a = document.createElement('a');
          a.href = objUrl;
          a.download = filename;
          document.body.appendChild(a);
          a.click();
          document.body.removeChild(a);
          URL.revokeObjectURL(objUrl);
        } else {
          const cacheDir = ((FileSystem as any).cacheDirectory ?? '') as string;
          const fileUri = cacheDir + filename;
          if (exp.format === 'CSV') {
            const text = await res.text();
            await FileSystem.writeAsStringAsync(fileUri, text, { encoding: 'utf8' as any });
          } else {
            const buf = await res.arrayBuffer();
            const bytes = new Uint8Array(buf);
            const binary = Array.from(bytes).map((b) => String.fromCharCode(b)).join('');
            await FileSystem.writeAsStringAsync(fileUri, btoa(binary), { encoding: 'base64' as any });
          }
          if (await Sharing.isAvailableAsync()) {
            await Sharing.shareAsync(fileUri, {
              mimeType: exp.mimeType,
              dialogTitle: `Save ${exp.title}`,
            });
          } else {
            Alert.alert('File Saved', `Saved to: ${fileUri}`);
          }
        }
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      } catch (e: any) {
        Alert.alert('Export Failed', e?.message ?? 'Could not download this report.');
      } finally {
        setDownloadingId(null);
      }
    },
    [range.from, range.to],
  );

  const onRefresh = useCallback(() => {
    refetchOverview();
    if (tab === 'transactions') refetchTx();
  }, [refetchOverview, refetchTx, tab]);

  const revDelta = overview
    ? calcDeltaPct(overview.sales.totalRevenueCents, overview.previousPeriod.totalRevenueCents)
    : null;

  return (
    <DirectorStandaloneScreen
      title="Finance & Reports"
      subtitle={`${fmtDisplayDate(range.from)} — ${fmtDisplayDate(range.to)} (Sydney)`}
      headerBottom={
        <View style={s.headerBottom}>
          <AdminSegmentedControl
            options={TAB_OPTIONS}
            value={tab}
            onChange={(val) => {
              Haptics.selectionAsync();
              setTab(val);
            }}
            scrollable
          />
        </View>
      }
    >
      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={[s.scrollContent, { paddingBottom: insets.bottom + 48 }]}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={overviewRefetching || txRefetching}
            onRefresh={onRefresh}
            tintColor={BLUE}
          />
        }
      >
        {/* Shared Sydney Date Range Picker */}
        <View style={{ marginHorizontal: -ADMIN_SPACING.lg }}>
          <ReportDateRangePicker
            preset={preset}
            range={range}
            onPreset={handlePreset}
            onCustomChange={setCustomRange}
          />
        </View>

        {overviewLoading && !overview ? (
          <AdminLoadingState message="Reconciling financial data…" />
        ) : overviewError && !overview ? (
          <AdminErrorState
            title="Could not load financial data"
            message="Please check your connection and try again."
            onRetry={() => refetchOverview()}
          />
        ) : overview ? (
          <>
            {/* ── OVERVIEW TAB ─────────────────────────────────────────────── */}
            {tab === 'overview' && (
              <View style={s.sectionStack}>
                {/* KPI Grid */}
                <AdminCard>
                  <View style={s.kpiGrid}>
                    <MetricTile
                      label="Collected Revenue"
                      value={fmtAUD(overview.sales.totalRevenueCents)}
                      sub={revDelta ? `${revDelta.label} vs prior` : `${overview.sales.orderCount} orders`}
                      toneColor={BLUE}
                    />
                    <View style={s.kpiVertDiv} />
                    <MetricTile
                      label="Net (ex. GST)"
                      value={fmtAUD(overview.sales.netRevenueCents)}
                      sub={`GST ${fmtAUD(overview.sales.gstCents)}`}
                    />
                  </View>
                  <View style={s.kpiHorizDiv} />
                  <View style={s.kpiGrid}>
                    <MetricTile
                      label="Tracked Costs"
                      value={fmtAUD(overview.operatingSummary.totalTrackedCostsCents)}
                      sub="Finalised payroll + wastage"
                      toneColor={AMBER}
                    />
                    <View style={s.kpiVertDiv} />
                    <MetricTile
                      label="Est. Op. Margin"
                      value={fmtAUD(overview.operatingSummary.estimatedOperatingSurplusCents)}
                      sub="Ex-GST rev minus costs"
                      toneColor={overview.operatingSummary.estimatedOperatingSurplusCents >= 0 ? GREEN : RED}
                    />
                  </View>
                </AdminCard>

                {/* Channel Breakdown */}
                <View>
                  <AdminSectionHeading
                    title="Revenue by Channel"
                    subtitle="Collected cash across POS, Retail App, and Paid Wholesale"
                    icon="layers"
                  />
                  <AdminCard padded={false}>
                    <KeyValueRow
                      label="POS Counter"
                      sub={`${overview.sales.posCount} active tickets`}
                      value={fmtAUD(overview.sales.posCents)}
                    />
                    <KeyValueRow
                      label="Retail App & Table"
                      sub={`${overview.sales.retailAppCount} active orders`}
                      value={fmtAUD(overview.sales.retailAppCents)}
                    />
                    <KeyValueRow
                      label="Wholesale Paid"
                      sub={`${overview.sales.wholesalePaidCount} invoices paid in period`}
                      value={fmtAUD(overview.sales.wholesalePaidCents)}
                      valueColor={GREEN}
                    />
                    <KeyValueRow
                      label="Wholesale Invoiced (Orders Placed)"
                      sub={`${overview.sales.wholesaleInvoicedCount} orders placed · not added to cash total`}
                      value={fmtAUD(overview.sales.wholesaleInvoicedCents)}
                      valueColor={ADMIN_COLORS.inkMuted}
                      last
                    />
                  </AdminCard>
                </View>

                {/* Tender Breakdown (Split-Safe) */}
                <View>
                  <AdminSectionHeading
                    title="Payment Tenders"
                    subtitle="Split payments allocated to underlying tenders — zero double-counting"
                    icon="credit-card"
                  />
                  <AdminCard>
                    {overview.tenders.breakdown.length === 0 ? (
                      <Text style={s.emptyInline}>No active tender payments recorded in this period.</Text>
                    ) : (
                      overview.tenders.breakdown.map((b, idx) => (
                        <View key={b.method} style={idx > 0 ? { marginTop: 12 } : undefined}>
                          <View style={s.barHeader}>
                            <Text style={s.kvLabel}>{b.label}</Text>
                            <Text style={s.kvSub}>
                              {b.orderCount} · {b.sharePct}%
                            </Text>
                            <Text style={s.kvValue}>{fmtAUD(b.revenueCents)}</Text>
                          </View>
                          <View style={{ marginTop: 5 }}>
                            <HBar
                              value={b.revenueCents}
                              max={Math.max(overview.tenders.totalCents, 1)}
                              color={b.method === 'cash' ? GREEN : b.method === 'wholesale' ? '#059669' : BLUE}
                            />
                          </View>
                        </View>
                      ))
                    )}
                    {overview.tenders.splitTransactionCount > 0 && (
                      <View style={s.infoNote}>
                        <Feather name="info" size={13} color={BLUE} />
                        <Text style={s.infoNoteText}>
                          Includes {overview.tenders.splitTransactionCount} split payment
                          {overview.tenders.splitTransactionCount === 1 ? '' : 's'} (
                          {fmtAUD(overview.tenders.splitTotalCents)}) already allocated across EFTPOS, Cash, and Other above.
                        </Text>
                      </View>
                    )}
                  </AdminCard>
                </View>

                {/* Quick Navigation Strip */}
                <View>
                  <AdminSectionHeading title="Related Workspaces" icon="external-link" />
                  <View style={s.quickGrid}>
                    <AdminButton
                      label="Wholesale Invoices"
                      icon="file-text"
                      variant="secondary"
                      onPress={() => router.push('/director-wholesale-invoices' as any)}
                      style={{ flex: 1 }}
                    />
                    <AdminButton
                      label="Register & Analytics"
                      icon="monitor"
                      variant="secondary"
                      onPress={() => router.push('/director-reports' as any)}
                      style={{ flex: 1 }}
                    />
                  </View>
                </View>

                {/* Calculation Rules */}
                <AdminCard variant="subtle">
                  <Text style={s.rulesTitle}>RECONCILIATION RULES</Text>
                  {overview.calculationRules.map((rule, i) => (
                    <Text key={i} style={s.ruleLine}>• {rule}</Text>
                  ))}
                </AdminCard>
              </View>
            )}

            {/* ── TRANSACTIONS TAB ─────────────────────────────────────────── */}
            {tab === 'transactions' && (
              <View style={s.sectionStack}>
                {/* Channel Filter Chips */}
                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.chipRow}>
                  {CHANNEL_FILTERS.map((c) => {
                    const active = channelFilter === c.key;
                    return (
                      <Pressable
                        key={c.key}
                        onPress={() => { setChannelFilter(c.key); Haptics.selectionAsync(); }}
                        style={[s.chip, active && s.chipActive]}
                      >
                        <Text style={[s.chipText, active && s.chipTextActive]}>{c.label}</Text>
                      </Pressable>
                    );
                  })}
                </ScrollView>

                {/* Tender Filter Chips */}
                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.chipRow}>
                  {TENDER_FILTERS.map((t) => {
                    const active = tenderFilter === t.key;
                    return (
                      <Pressable
                        key={t.key}
                        onPress={() => { setTenderFilter(t.key); Haptics.selectionAsync(); }}
                        style={[s.chip, active && s.chipActive]}
                      >
                        <Text style={[s.chipText, active && s.chipTextActive]}>{t.label}</Text>
                      </Pressable>
                    );
                  })}
                </ScrollView>

                {txLoading ? (
                  <AdminLoadingState message="Loading transactions…" />
                ) : txError ? (
                  <AdminErrorState
                    title="Could not load transactions"
                    message="Please check your connection and try again."
                    onRetry={() => refetchTx()}
                  />
                ) : transactions.length === 0 ? (
                  <AdminEmptyState
                    icon="list"
                    title="No matching transactions"
                    description="Try expanding the date range or clearing a channel/tender filter."
                  />
                ) : (
                  <>
                    <AdminCard variant="subtle">
                      <View style={s.barHeader}>
                        <Text style={s.kvLabel}>Showing {transactions.length} transactions</Text>
                        <Text style={[s.kvValue, { color: BLUE }]}>
                          Active: {fmtAUD(txRes?.data?.activeRevenueCents ?? 0)}
                        </Text>
                      </View>
                    </AdminCard>

                    <AdminCard padded={false}>
                      {transactions.map((tx, idx) => (
                        <View key={`${tx.channel}-${tx.id}`} style={[s.txRow, idx < transactions.length - 1 && s.kvBorder]}>
                          <View style={{ flex: 1, minWidth: 0, gap: 3 }}>
                            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                              <Text style={s.kvLabel}>{tx.reference}</Text>
                              <AdminStatusBadge
                                label={tx.channel.toUpperCase()}
                                tone={tx.channel === 'pos' ? 'info' : tx.channel === 'wholesale' ? 'success' : 'neutral'}
                              />
                              {tx.isSplit && <AdminStatusBadge label="SPLIT" tone="warning" />}
                              {!tx.isActiveRevenue && (
                                <AdminStatusBadge label={tx.status.toUpperCase()} tone="danger" />
                              )}
                            </View>
                            <Text style={s.kvSub} numberOfLines={1}>
                              {tx.customerName}
                              {tx.operatorName ? ` · ${tx.operatorName}` : ''}
                              {' · '}
                              {tx.tenderLabel}
                            </Text>
                            {tx.isSplit && (
                              <Text style={s.splitDetail}>
                                {[
                                  tx.tenders.eftposCents > 0 ? `EFTPOS ${fmtAUD(tx.tenders.eftposCents)}` : null,
                                  tx.tenders.cashCents > 0 ? `Cash ${fmtAUD(tx.tenders.cashCents)}` : null,
                                  tx.tenders.otherCents > 0 ? `Other ${fmtAUD(tx.tenders.otherCents)}` : null,
                                ]
                                  .filter(Boolean)
                                  .join(' + ')}
                              </Text>
                            )}
                          </View>
                          <View style={{ alignItems: 'flex-end' }}>
                            <Text
                              style={[
                                s.kvValue,
                                !tx.isActiveRevenue && { color: ADMIN_COLORS.inkMuted, textDecorationLine: 'line-through' },
                              ]}
                            >
                              {fmtAUD(tx.totalCents)}
                            </Text>
                            <Text style={s.kvSub}>
                              {new Date(tx.createdAt).toLocaleTimeString('en-AU', {
                                timeZone: 'Australia/Sydney',
                                hour: '2-digit',
                                minute: '2-digit',
                              })}
                            </Text>
                          </View>
                        </View>
                      ))}
                    </AdminCard>
                  </>
                )}
              </View>
            )}

            {/* ── REFUNDS TAB ──────────────────────────────────────────────── */}
            {tab === 'refunds' && (
              <View style={s.sectionStack}>
                <AdminCard>
                  <View style={s.kpiGrid}>
                    <MetricTile
                      label="Total Refunds"
                      value={fmtAUD(overview.refunds.totalRefundCents)}
                      sub={`${overview.refunds.refundCount} events`}
                      toneColor={overview.refunds.totalRefundCents > 0 ? RED : ADMIN_COLORS.ink}
                    />
                    <View style={s.kpiVertDiv} />
                    <MetricTile
                      label="Discounts Given"
                      value={fmtAUD(overview.refunds.discounts.totalCents)}
                      sub={`${overview.refunds.discounts.count} orders`}
                      toneColor={AMBER}
                    />
                  </View>
                  <View style={s.kpiHorizDiv} />
                  <View style={s.kpiGrid}>
                    <MetricTile
                      label="Voided POS"
                      value={fmtAUD(overview.refunds.voidCents)}
                      sub={`${overview.refunds.voidCount} orders`}
                      toneColor={ADMIN_COLORS.inkMuted}
                    />
                    <View style={s.kpiVertDiv} />
                    <MetricTile
                      label="Cancelled"
                      value={fmtAUD(overview.refunds.cancelCents)}
                      sub={`${overview.refunds.cancelCount} orders`}
                      toneColor={ADMIN_COLORS.inkMuted}
                    />
                  </View>
                </AdminCard>

                <View>
                  <AdminSectionHeading title="Refunds by Channel" icon="rotate-ccw" />
                  <AdminCard padded={false}>
                    <KeyValueRow label="POS Refunds (Full & Partial)" value={fmtAUD(overview.refunds.posRefundCents)} valueColor={RED} />
                    <KeyValueRow label="Retail App Refunds" value={fmtAUD(overview.refunds.appRefundCents)} valueColor={RED} />
                    <KeyValueRow label="Wholesale Refunds" value={fmtAUD(overview.refunds.wholesaleRefundCents)} valueColor={RED} last />
                  </AdminCard>
                </View>

                {overview.refunds.recentRefunds.length > 0 ? (
                  <View>
                    <AdminSectionHeading title="Recent Refund Events" count={overview.refunds.recentRefunds.length} icon="alert-circle" />
                    <AdminCard padded={false}>
                      {overview.refunds.recentRefunds.map((ev, idx) => (
                        <KeyValueRow
                          key={`${ev.channel}-${ev.id}`}
                          label={`${ev.reference} · ${ev.channel.toUpperCase()}`}
                          sub={`${ev.operatorName}${ev.reason ? ` · ${ev.reason}` : ''}`}
                          value={`-${fmtAUD(ev.amountCents)}`}
                          valueColor={RED}
                          last={idx === overview.refunds.recentRefunds.length - 1}
                        />
                      ))}
                    </AdminCard>
                  </View>
                ) : (
                  <AdminEmptyState icon="check-circle" title="No refunds in this period" description="No POS, App, or Wholesale refunds were recorded for these dates." />
                )}
              </View>
            )}

            {/* ── WHOLESALE RECEIVABLES TAB ────────────────────────────────── */}
            {tab === 'wholesale' && (
              <View style={s.sectionStack}>
                <AdminCard>
                  <View style={s.kpiGrid}>
                    <MetricTile
                      label="Total Outstanding"
                      value={fmtAUD(overview.receivables.totalOutstandingCents)}
                      sub={`${overview.receivables.unpaidInvoiceCount} unpaid invoices`}
                      toneColor={BLUE}
                    />
                    <View style={s.kpiVertDiv} />
                    <MetricTile
                      label="Overdue"
                      value={fmtAUD(overview.receivables.overdueCents)}
                      sub={`${overview.receivables.overdueInvoiceCount} overdue`}
                      toneColor={overview.receivables.overdueCents > 0 ? RED : GREEN}
                    />
                  </View>
                </AdminCard>

                <View>
                  <AdminSectionHeading
                    title="Receivables Ageing"
                    subtitle="Matches Wholesale Account Statements (due-date ageing in Sydney time)"
                    icon="clock"
                  />
                  <AdminCard padded={false}>
                    <KeyValueRow label="Current (not yet due)" value={fmtAUD(overview.receivables.currentCents)} valueColor={GREEN} />
                    <KeyValueRow label="1 – 30 days overdue" value={fmtAUD(overview.receivables.days1To30Cents)} valueColor={AMBER} />
                    <KeyValueRow label="31 – 60 days overdue" value={fmtAUD(overview.receivables.days31To60Cents)} valueColor={AMBER} />
                    <KeyValueRow label="61 – 90 days overdue" value={fmtAUD(overview.receivables.days61To90Cents)} valueColor={RED} />
                    <KeyValueRow label="90+ days overdue" value={fmtAUD(overview.receivables.daysOver90Cents)} valueColor={RED} />
                    {overview.receivables.undatedCents > 0 && (
                      <KeyValueRow label="Unallocated (no due date)" value={fmtAUD(overview.receivables.undatedCents)} valueColor={ADMIN_COLORS.inkMuted} last />
                    )}
                  </AdminCard>
                </View>

                {overview.receivables.topAccounts.length > 0 && (
                  <View>
                    <AdminSectionHeading
                      title="Accounts with Outstanding Balances"
                      count={overview.receivables.accountsWithBalanceCount}
                      icon="briefcase"
                    />
                    <AdminCard padded={false}>
                      {overview.receivables.topAccounts.map((acct, idx) => (
                        <KeyValueRow
                          key={acct.accountId}
                          label={acct.companyName}
                          sub={`${acct.unpaidInvoiceCount} unpaid${acct.overdueInvoiceCount > 0 ? ` · ${acct.overdueInvoiceCount} overdue` : ''}`}
                          value={fmtAUD(acct.outstandingCents)}
                          valueColor={acct.overdueCents > 0 ? RED : ADMIN_COLORS.ink}
                          last={idx === overview.receivables.topAccounts.length - 1}
                        />
                      ))}
                    </AdminCard>
                  </View>
                )}

                <AdminButton
                  label="Open Invoice Management"
                  icon="file-text"
                  onPress={() => router.push('/director-wholesale-invoices' as any)}
                />
              </View>
            )}

            {/* ── PAYROLL & COSTS TAB ──────────────────────────────────────── */}
            {tab === 'costs' && (
              <View style={s.sectionStack}>
                <AdminCard>
                  <View style={s.kpiGrid}>
                    <MetricTile
                      label="Finalised Payroll"
                      value={fmtAUD(overview.payroll.finalisedTotalCostCents)}
                      sub={`${overview.payroll.finalisedHours} hrs · ${overview.payroll.finalisedRunCount} runs`}
                      toneColor={BLUE}
                    />
                    <View style={s.kpiVertDiv} />
                    <MetricTile
                      label="Wastage / Expenses"
                      value={fmtAUD(overview.expenses.wastageTotalCents)}
                      sub={`${overview.expenses.wastageCount} logged entries`}
                      toneColor={AMBER}
                    />
                  </View>
                </AdminCard>

                <View>
                  <AdminSectionHeading
                    title="Payroll Labour Breakdown"
                    subtitle="Sourced directly from Workforce payroll runs & approved shifts"
                    icon="users"
                  />
                  <AdminCard padded={false}>
                    <KeyValueRow
                      label="Finalised Gross Wages"
                      sub={`${overview.payroll.finalisedShiftCount} shifts in finalised runs`}
                      value={fmtAUD(overview.payroll.finalisedGrossCents)}
                    />
                    <KeyValueRow
                      label="Finalised Superannuation"
                      value={fmtAUD(overview.payroll.finalisedSuperCents)}
                    />
                    <KeyValueRow
                      label="Pending / Reviewed Payroll Runs"
                      sub={`${overview.payroll.pendingRunCount} run(s) · ${overview.payroll.pendingHours} hrs`}
                      value={fmtAUD(overview.payroll.pendingRunCostCents)}
                      valueColor={AMBER}
                    />
                    <KeyValueRow
                      label="Approved Unbatched Shifts (Est.)"
                      sub={`${overview.payroll.approvedUnbatchedShiftCount} approved shifts not yet in a payroll run`}
                      value={fmtAUD(overview.payroll.approvedUnbatchedCostCents)}
                      valueColor={ADMIN_COLORS.inkMuted}
                      last
                    />
                  </AdminCard>
                </View>

                {overview.payroll.runs.length > 0 && (
                  <View>
                    <AdminSectionHeading title="Payroll Runs in Period" count={overview.payroll.runs.length} icon="check-square" />
                    <AdminCard padded={false}>
                      {overview.payroll.runs.map((run, idx) => (
                        <KeyValueRow
                          key={run.id}
                          label={`${run.periodStart} → ${run.periodEnd}`}
                          sub={`${run.status.toUpperCase()} · ${run.staffCount} staff · ${run.actualHours.toFixed(1)} hrs`}
                          value={fmtAUD(run.totalLabourCostCents)}
                          valueColor={run.status === 'finalised' ? GREEN : AMBER}
                          last={idx === overview.payroll.runs.length - 1}
                        />
                      ))}
                    </AdminCard>
                  </View>
                )}

                <View>
                  <AdminSectionHeading title="Wastage & Expense Logs" count={overview.expenses.wastageCount} icon="trash-2" />
                  {overview.expenses.byReason.length === 0 ? (
                    <AdminEmptyState icon="check-circle" title="No wastage logged" description="No wastage or expense entries were recorded in this period." />
                  ) : (
                    <AdminCard padded={false}>
                      {overview.expenses.byReason.map((r, idx) => (
                        <KeyValueRow
                          key={r.reason}
                          label={r.reason}
                          sub={`${r.count} log${r.count === 1 ? '' : 's'}`}
                          value={fmtAUD(r.totalCostCents)}
                          valueColor={AMBER}
                          last={idx === overview.expenses.byReason.length - 1}
                        />
                      ))}
                    </AdminCard>
                  )}
                </View>

                <AdminButton
                  label="Open Workforce & Payroll"
                  icon="clock"
                  variant="secondary"
                  onPress={() => router.push('/director-staff-hours' as any)}
                />
              </View>
            )}

            {/* ── EXPORTS TAB ──────────────────────────────────────────────── */}
            {tab === 'exports' && (
              <View style={s.sectionStack}>
                <AdminSectionHeading
                  title="Reconciled Financial Exports"
                  subtitle={`All exports cover ${fmtDisplayDate(range.from)} — ${fmtDisplayDate(range.to)} (Sydney)`}
                  icon="download"
                />
                <AdminCard padded={false}>
                  {EXPORT_DEFS.map((exp, idx) => {
                    const busy = downloadingId === exp.id;
                    return (
                      <View key={exp.id} style={[s.exportRow, idx < EXPORT_DEFS.length - 1 && s.kvBorder]}>
                        <View style={[s.exportIcon, { backgroundColor: exp.color + '18' }]}>
                          <Feather name={exp.icon} size={18} color={exp.color} />
                        </View>
                        <View style={{ flex: 1, minWidth: 0 }}>
                          <Text style={s.kvLabel}>{exp.title}</Text>
                          <Text style={s.kvSub} numberOfLines={2}>{exp.desc}</Text>
                        </View>
                        <Pressable
                          onPress={() => handleDownload(exp)}
                          disabled={busy}
                          style={[
                            s.dlPill,
                            { borderColor: exp.color + '50', backgroundColor: exp.color + '14' },
                          ]}
                        >
                          {busy ? (
                            <ActivityIndicator size="small" color={exp.color} />
                          ) : (
                            <>
                              <Feather name="download" size={12} color={exp.color} />
                              <Text style={[s.dlPillText, { color: exp.color }]}>{exp.format}</Text>
                            </>
                          )}
                        </Pressable>
                      </View>
                    );
                  })}
                </AdminCard>
              </View>
            )}
          </>
        ) : null}
      </ScrollView>
    </DirectorStandaloneScreen>
  );
}

const s = StyleSheet.create({
  headerBottom: {
    paddingHorizontal: ADMIN_SPACING.lg,
    paddingBottom: ADMIN_SPACING.sm,
  },
  scrollContent: {
    paddingHorizontal: ADMIN_SPACING.lg,
    paddingTop: ADMIN_SPACING.sm,
    gap: ADMIN_SPACING.lg,
  },
  sectionStack: {
    gap: ADMIN_SPACING.lg,
  },
  kpiGrid: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  metricTile: {
    flex: 1,
    paddingVertical: 6,
    paddingHorizontal: 8,
    alignItems: 'center',
  },
  metricLabel: {
    fontSize: 10,
    fontWeight: '700',
    color: ADMIN_COLORS.inkMuted,
    textTransform: 'uppercase',
    letterSpacing: 0.7,
    marginBottom: 4,
  },
  metricValue: {
    fontSize: 19,
    fontWeight: '800',
    letterSpacing: -0.3,
  },
  metricSub: {
    fontSize: 11,
    color: ADMIN_COLORS.inkMuted,
    marginTop: 2,
  },
  kpiVertDiv: {
    width: StyleSheet.hairlineWidth,
    height: 44,
    backgroundColor: ADMIN_COLORS.borderSubtle,
  },
  kpiHorizDiv: {
    height: StyleSheet.hairlineWidth,
    backgroundColor: ADMIN_COLORS.borderSubtle,
    marginVertical: 10,
  },
  kvRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    paddingHorizontal: ADMIN_SPACING.lg,
    paddingVertical: 12,
  },
  kvBorder: {
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: ADMIN_COLORS.borderSubtle,
  },
  kvLabel: {
    fontSize: 14,
    fontWeight: '600',
    color: ADMIN_COLORS.ink,
  },
  kvSub: {
    fontSize: 12,
    color: ADMIN_COLORS.inkMuted,
    marginTop: 1,
  },
  kvValue: {
    fontSize: 14,
    fontWeight: '700',
    color: ADMIN_COLORS.ink,
  },
  barHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  infoNote: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    marginTop: 12,
    padding: 10,
    borderRadius: ADMIN_RADII.sm,
    backgroundColor: ADMIN_COLORS.brandSoft,
  },
  infoNoteText: {
    flex: 1,
    fontSize: 12,
    color: ADMIN_COLORS.ink,
    lineHeight: 17,
  },
  emptyInline: {
    fontSize: 13,
    color: ADMIN_COLORS.inkMuted,
    textAlign: 'center',
    paddingVertical: 10,
  },
  quickGrid: {
    flexDirection: 'row',
    gap: 10,
  },
  rulesTitle: {
    fontSize: 11,
    fontWeight: '700',
    color: ADMIN_COLORS.inkMuted,
    letterSpacing: 0.8,
    marginBottom: 6,
  },
  ruleLine: {
    fontSize: 12,
    color: ADMIN_COLORS.inkMuted,
    lineHeight: 18,
  },
  chipRow: {
    flexDirection: 'row',
    gap: 8,
    paddingVertical: 2,
  },
  chip: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: ADMIN_RADII.pill,
    borderWidth: 1,
    borderColor: ADMIN_COLORS.border,
    backgroundColor: ADMIN_COLORS.surface,
  },
  chipActive: {
    backgroundColor: ADMIN_COLORS.ink,
    borderColor: ADMIN_COLORS.ink,
  },
  chipText: {
    fontSize: 12,
    fontWeight: '600',
    color: ADMIN_COLORS.inkMuted,
  },
  chipTextActive: {
    color: '#fff',
  },
  txRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 12,
    paddingHorizontal: ADMIN_SPACING.lg,
    paddingVertical: 12,
  },
  splitDetail: {
    fontSize: 11,
    color: BLUE,
    fontWeight: '500',
  },
  exportRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: ADMIN_SPACING.lg,
    paddingVertical: 13,
  },
  exportIcon: {
    width: 40,
    height: 40,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  dlPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 10,
    borderWidth: 1,
    minWidth: 54,
    justifyContent: 'center',
  },
  dlPillText: {
    fontSize: 11,
    fontWeight: '700',
  },
});
