import { Feather } from '@expo/vector-icons';
import * as FileSystem from 'expo-file-system';
import * as Haptics from 'expo-haptics';
import * as Sharing from 'expo-sharing';
import React, { useCallback, useMemo, useState } from 'react';
import {
  ActivityIndicator, Alert, Platform, Pressable,
  ScrollView, StyleSheet, Text, View,
} from 'react-native';
import { getFreshAccessToken as getToken } from '@/lib/api';
import {
  BG, CARD, BLUE, TEXT, MUTED, BORDER, GREEN, AMBER, PURPLE, PINK, TEAL,
  GLASS_SHADOW, RADIUS_MD, RADIUS_LG,
} from './directorColors';
import { toYMD, fmtDisplayDate } from './reportHelpers';
import ReportDateRangePicker, {
  type DateRange, type RangePreset, getPresetRange,
} from './ReportDateRangePicker';

const API_BASE = Platform.OS === 'web' ? '/api' : process.env.EXPO_PUBLIC_DOMAIN
  ? `https://${process.env.EXPO_PUBLIC_DOMAIN}/api`
  : 'http://localhost:80/api';

// ── Export definitions ────────────────────────────────────────────────────────
type ExportAction = 'excel' | 'csv_summary' | 'csv_transactions' | 'csv_products' | 'csv_payroll' | 'csv_wastage' | 'csv_wholesale';

interface ExportDef {
  title:   string;
  desc:    string;
  icon:    React.ComponentProps<typeof Feather>['name'];
  color:   string;
  format:  string;
  action:  ExportAction;
}

const EXPORTS: ExportDef[] = [
  {
    title:  'Business Report',
    desc:   'Full reconciled workbook — collected revenue, tenders, item sales, refunds, payroll & wastage',
    icon:   'bar-chart-2',
    color:  BLUE,
    format: 'XLSX',
    action: 'excel',
  },
  {
    title:  'Financial Summary (P&L)',
    desc:   'Collected revenue, GST, tenders, wholesale receivables, payroll & wastage summary',
    icon:   'file-text',
    color:  GREEN,
    format: 'CSV',
    action: 'csv_summary',
  },
  {
    title:  'Unified Transactions Ledger',
    desc:   'All POS, Retail App & Wholesale transactions with split-safe tender allocations',
    icon:   'list',
    color:  PINK,
    format: 'CSV',
    action: 'csv_transactions',
  },
  {
    title:  'Payroll Labour Costs',
    desc:   'Snapshotted payroll shift hours, rates, gross pay & superannuation',
    icon:   'clock',
    color:  PURPLE,
    format: 'CSV',
    action: 'csv_payroll',
  },
  {
    title:  'Wastage & Expense Log',
    desc:   'All logged wastage items with estimated cost breakdown',
    icon:   'trash-2',
    color:  AMBER,
    format: 'CSV',
    action: 'csv_wastage',
  },
  {
    title:  'Sales by Product',
    desc:   'Reconciled product-level line revenue, discounts, fees & units sold',
    icon:   'shopping-bag',
    color:  TEAL,
    format: 'CSV',
    action: 'csv_products',
  },
  {
    title:  'Wholesale Invoices & Orders',
    desc:   'Wholesale orders with invoice #, PO reference, due dates & payment status',
    icon:   'package',
    color:  '#059669',
    format: 'CSV',
    action: 'csv_wholesale',
  },
];

// ── Component ─────────────────────────────────────────────────────────────────
export default function ExportCentreTab({ onDownloadPress }: { onDownloadPress: () => void }) {
  const [preset,      setPreset]      = useState<RangePreset>('month');
  const [customRange, setCustomRange] = useState<DateRange>(() => getPresetRange('month'));
  const [downloadingAction, setDownloadingAction] = useState<ExportAction | null>(null);

  const range = useMemo<DateRange>(() =>
    preset === 'custom' ? customRange : getPresetRange(preset),
    [preset, customRange],
  );

  const handlePreset = useCallback((p: RangePreset) => {
    setPreset(p);
    if (p !== 'custom') setCustomRange(getPresetRange(p));
  }, []);

  const handleExport = useCallback(async (exp: ExportDef) => {
    setDownloadingAction(exp.action);
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    try {
      const token = await getToken();
      const isExcel = exp.action === 'excel';
      const csvType = exp.action.replace(/^csv_/, '');
      const url = isExcel
        ? `${API_BASE}/director/reports/export?from=${range.from}&to=${range.to}`
        : `${API_BASE}/director/finance/export/csv?type=${encodeURIComponent(csvType)}&from=${range.from}&to=${range.to}`;
      const filename = isExcel
        ? `butterfield-report-${range.from}-to-${range.to}.xlsx`
        : `butterfield-${csvType}-${range.from}-to-${range.to}.csv`;

      const res = await fetch(url, { headers: { Authorization: `Bearer ${token ?? ''}` } });
      if (!res.ok) throw new Error(await res.text());

      if (Platform.OS === 'web') {
        const blob   = await res.blob();
        const objUrl = URL.createObjectURL(blob);
        const a      = document.createElement('a');
        a.href = objUrl; a.download = filename;
        document.body.appendChild(a); a.click(); document.body.removeChild(a);
        URL.revokeObjectURL(objUrl);
      } else {
        const cacheDir = ((FileSystem as any).cacheDirectory ?? '') as string;
        const fileUri  = cacheDir + filename;
        if (isExcel) {
          const buf    = await res.arrayBuffer();
          const bytes  = new Uint8Array(buf);
          const binary = Array.from(bytes).map(b => String.fromCharCode(b)).join('');
          await FileSystem.writeAsStringAsync(fileUri, btoa(binary), { encoding: 'base64' as any });
        } else {
          const text = await res.text();
          await FileSystem.writeAsStringAsync(fileUri, text, { encoding: 'utf8' as any });
        }
        if (await Sharing.isAvailableAsync()) {
          await Sharing.shareAsync(fileUri, {
            mimeType: isExcel
              ? 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
              : 'text/csv',
            dialogTitle: `Save ${exp.title}`,
          });
        } else {
          Alert.alert('File Saved', `Saved to: ${fileUri}`);
        }
      }
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    } catch (e: any) {
      Alert.alert('Download Failed', e?.message ?? 'Unknown error. Please try again.');
    } finally {
      setDownloadingAction(null);
    }
  }, [range.from, range.to]);

  const dateLabel = `${fmtDisplayDate(range.from)} — ${fmtDisplayDate(range.to)}`;

  return (
    <ScrollView
      style={{ flex: 1 }}
      contentContainerStyle={{ paddingBottom: 56 }}
      showsVerticalScrollIndicator={false}
    >
      {/* Date range */}
      <ReportDateRangePicker
        preset={preset}
        range={range}
        onPreset={handlePreset}
        onCustomChange={setCustomRange}
      />

      {/* Selected range badge */}
      <View style={e.rangeRow}>
        <Feather name="calendar" size={13} color={MUTED} />
        <Text style={e.rangeText}>{dateLabel}</Text>
      </View>

      {/* Export rows */}
      <View style={e.listWrap}>
        <Text style={e.sectionLabel}>AVAILABLE EXPORTS</Text>
        <View style={[e.card, GLASS_SHADOW]}>
          {EXPORTS.map((exp, i) => (
            <React.Fragment key={exp.title}>
              {i > 0 && <View style={e.divider} />}
              <View style={e.row}>
                <View style={[e.iconBox, { backgroundColor: exp.color + '18' }]}>
                  <Feather name={exp.icon} size={20} color={exp.color} />
                </View>
                <View style={e.rowBody}>
                  <Text style={e.rowTitle}>{exp.title}</Text>
                  <Text style={e.rowDesc} numberOfLines={2}>{exp.desc}</Text>
                </View>
                <Pressable
                  onPress={() => handleExport(exp)}
                  disabled={downloadingAction !== null}
                  style={[e.dlBtn, { borderColor: exp.color + '40', backgroundColor: exp.color + '12' }]}
                >
                  {downloadingAction === exp.action ? (
                    <ActivityIndicator size="small" color={exp.color} />
                  ) : (
                    <>
                      <Feather name="download" size={11} color={exp.color} />
                      <Text style={[e.dlBtnText, { color: exp.color }]}>{exp.format}</Text>
                    </>
                  )}
                </Pressable>
              </View>
            </React.Fragment>
          ))}
        </View>
      </View>

      {/* Scheduled reports CTA */}
      <View style={e.ctaWrap}>
        <View style={e.ctaCard}>
          <View style={e.ctaIcon}>
            <Feather name="mail" size={20} color={BLUE} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={e.ctaTitle}>Scheduled Reports</Text>
            <Text style={e.ctaDesc}>
              Auto-email weekly or monthly reports to your accountant or business email.
            </Text>
          </View>
        </View>
        <Pressable
          onPress={() => Alert.alert('Coming Soon', 'Scheduled reports will be available in a future update.')}
          style={e.ctaBtn}
        >
          <Feather name="clock" size={15} color="#fff" />
          <Text style={e.ctaBtnText}>Set Up Auto Reports</Text>
        </Pressable>
      </View>
    </ScrollView>
  );
}

const e = StyleSheet.create({
  rangeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 16,
    paddingVertical: 10,
  },
  rangeText: { fontSize: 12, color: MUTED, fontWeight: '500' },

  listWrap:    { paddingHorizontal: 16, paddingTop: 4 },
  sectionLabel:{
    fontSize: 11, fontWeight: '700', color: MUTED,
    letterSpacing: 1.1, marginBottom: 10, textTransform: 'uppercase',
  },
  card: {
    backgroundColor: CARD,
    borderRadius: RADIUS_LG,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: BORDER,
    overflow: 'hidden',
  },
  divider: { height: StyleSheet.hairlineWidth, backgroundColor: BORDER },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 14,
    paddingVertical: 14,
  },
  iconBox: {
    width: 44,
    height: 44,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  rowBody: { flex: 1, gap: 2 },
  rowTitle: { fontSize: 14, fontWeight: '600', color: TEXT },
  rowDesc:  { fontSize: 12, color: MUTED, lineHeight: 17 },
  dlBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 10,
    borderWidth: 1,
    minWidth: 52,
    justifyContent: 'center',
  },
  dlBtnText: { fontSize: 11, fontWeight: '700' },

  ctaWrap: { marginHorizontal: 16, marginTop: 16 },
  ctaCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: BLUE + '0D',
    borderRadius: RADIUS_MD,
    borderWidth: 1,
    borderColor: BLUE + '30',
    padding: 14,
    marginBottom: 10,
  },
  ctaIcon: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: BLUE + '18',
    alignItems: 'center',
    justifyContent: 'center',
  },
  ctaTitle: { fontSize: 14, fontWeight: '600', color: BLUE, marginBottom: 2 },
  ctaDesc:  { fontSize: 12, color: MUTED, lineHeight: 17 },
  ctaBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: BLUE,
    borderRadius: RADIUS_MD,
    paddingVertical: 13,
  },
  ctaBtnText: { fontSize: 14, fontWeight: '700', color: '#fff' },
});
