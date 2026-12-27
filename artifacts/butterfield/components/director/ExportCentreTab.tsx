import { Feather } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import React, { useCallback, useMemo, useState } from 'react';
import { Alert, Platform, ScrollView, Text, View } from 'react-native';
import { getFreshAccessToken as getToken } from '@/lib/api';
import { downloadExportFile } from './downloadExportFile';
import { Button, Card, Row, Section } from './kit';
import * as T from './kit/theme';
import { toYMD, fmtDisplayDate } from './reportHelpers';
import ReportDateRangePicker, {
  type DateRange, type RangePreset, getPresetRange,
} from './ReportDateRangePicker';

const API_BASE = Platform.OS === 'web' ? '/api' : process.env.EXPO_PUBLIC_DOMAIN
  ? `https://${process.env.EXPO_PUBLIC_DOMAIN}/api`
  : 'http://localhost:80/api';

// ── Export definitions ────────────────────────────────────────────────────────
type ExportKey = 'business' | 'register' | 'staff-hours' | 'wastage' | 'customers' | 'products' | 'wholesale' | 'loyalty';

interface ExportDef {
  key:     ExportKey;
  title:   string;
  desc:    string;
  icon:    React.ComponentProps<typeof Feather>['name'];
  tone:    T.Tone;
  format:  string;
}

const EXPORTS: ExportDef[] = [
  {
    key:    'business',
    title:  'Business Report',
    desc:   'Full P&L — orders, revenue, GST, refunds & discounts',
    icon:   'bar-chart-2',
    tone: 'blue',
    format: 'XLSX',
  },
  {
    key:    'register',
    title:  'Register Reports',
    desc:   'Daily session summaries with cash & card breakdown',
    icon:   'archive',
    tone: 'green',
    format: 'CSV',
  },
  {
    key:    'staff-hours',
    title:  'Staff Hours & Wages',
    desc:   'Clock-in / clock-out history with estimated wage costs',
    icon:   'clock',
    tone: 'navy',
    format: 'CSV',
  },
  {
    key:    'wastage',
    title:  'Wastage Log',
    desc:   'All logged wastage items with estimated cost breakdown',
    icon:   'trash-2',
    tone: 'amber',
    format: 'CSV',
  },
  {
    key:    'customers',
    title:  'Customer Data',
    desc:   'Customer list with loyalty tier and lifetime spend',
    icon:   'users',
    tone: 'blue',
    format: 'CSV',
  },
  {
    key:    'products',
    title:  'Sales by Product',
    desc:   'Product-level revenue and units sold for the period',
    icon:   'shopping-bag',
    tone: 'green',
    format: 'CSV',
  },
  {
    key:    'wholesale',
    title:  'Wholesale Orders',
    desc:   'All wholesale orders with PO reference and invoice status',
    icon:   'package',
    tone: 'green',
    format: 'CSV',
  },
  {
    key:    'loyalty',
    title:  'Loyalty Transactions',
    desc:   'Points earned, redeemed and rewards claimed per customer',
    icon:   'star',
    tone: 'amber',
    format: 'CSV',
  },
];

// ── Component ─────────────────────────────────────────────────────────────────
export default function ExportCentreTab({ onDownloadPress }: { onDownloadPress: () => void }) {
  const [preset,      setPreset]      = useState<RangePreset>('month');
  const [customRange, setCustomRange] = useState<DateRange>(() => getPresetRange('month'));
  const [downloading, setDownloading] = useState<ExportKey | null>(null);

  const range = useMemo<DateRange>(() =>
    preset === 'custom' ? customRange : getPresetRange(preset),
    [preset, customRange],
  );

  const handlePreset = useCallback((p: RangePreset) => {
    setPreset(p);
    if (p !== 'custom') setCustomRange(getPresetRange(p));
  }, []);

  const handleExport = useCallback(async (exp: ExportDef) => {
    setDownloading(exp.key);
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    try {
      const token    = await getToken();
      const extension = exp.key === 'business' ? 'xlsx' : 'csv';
      const url = exp.key === 'business'
        ? `${API_BASE}/director/reports/export?from=${range.from}&to=${range.to}`
        : `${API_BASE}/director/reports/export/${exp.key}?from=${range.from}&to=${range.to}`;
      const filename = `butterfield-${exp.key}-${range.from}-to-${range.to}.${extension}`;
      const mimeType = extension === 'csv'
        ? 'text/csv'
        : 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
      const result = await downloadExportFile({
        url, token, filename, mimeType, title: `Save ${exp.title}`,
      });
      if (!result.shared && result.uri) Alert.alert('File Saved', `Saved to: ${result.uri}`);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    } catch (e: any) {
      Alert.alert('Download Failed', e?.message ?? 'Could not download this report. Please try again.');
    } finally {
      setDownloading(null);
    }
  }, [range.from, range.to]);

  const dateLabel = `${fmtDisplayDate(range.from)} — ${fmtDisplayDate(range.to)}`;

  return (
    <ScrollView
      style={{ flex: 1 }}
      contentContainerStyle={{ paddingHorizontal: 18, paddingTop: 14, paddingBottom: 40, gap: 14 }}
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
      <View style={{ paddingHorizontal: 2 }}>
        <Text style={{ fontSize: 12, color: T.MUTED, fontWeight: '500' }}>{dateLabel}</Text>
      </View>

      {/* Export rows */}
      <Section title="Available exports">
        <Card>
          {EXPORTS.map((exp, i) => (
            <Row key={exp.title} first={i === 0} title={exp.title} subtitle={exp.desc} icon={exp.icon}
              tone={exp.tone} onPress={() => handleExport(exp)}
              badge={{ label: downloading === exp.key ? '…' : exp.format, tone: exp.tone }} />
          ))}
        </Card>
      </Section>

      {/* Scheduled reports CTA */}
      <Section title="Scheduled reports">
        <Card style={{ padding: 16, gap: 12 }}>
          <Text style={{ color: T.MUTED, fontSize: 13, lineHeight: 18 }}>
            Auto-email weekly or monthly reports to your accountant or business email.
          </Text>
          <Button title="Set up auto reports" icon="clock" onPress={() => Alert.alert('Coming Soon', 'Scheduled reports will be available in a future update.')} />
        </Card>
      </Section>
    </ScrollView>
  );
}
