import { Feather } from '@expo/vector-icons';
import * as FileSystem from 'expo-file-system';
import * as Haptics from 'expo-haptics';
import * as Sharing from 'expo-sharing';
import React, { useCallback, useMemo, useState } from 'react';
import { Alert, Platform, ScrollView, Text, View } from 'react-native';
import { getFreshAccessToken as getToken } from '@/lib/api';
import { Badge, Button, Card, Row, Section } from './kit';
import * as T from './kit/theme';
import { toYMD, fmtDisplayDate } from './reportHelpers';
import ReportDateRangePicker, {
  type DateRange, type RangePreset, getPresetRange,
} from './ReportDateRangePicker';

const API_BASE = Platform.OS === 'web' ? '/api' : process.env.EXPO_PUBLIC_DOMAIN
  ? `https://${process.env.EXPO_PUBLIC_DOMAIN}/api`
  : 'http://localhost:80/api';

// ── Export definitions ────────────────────────────────────────────────────────
type ExportAction = 'excel' | 'soon';

interface ExportDef {
  title:   string;
  desc:    string;
  icon:    React.ComponentProps<typeof Feather>['name'];
  tone:    T.Tone;
  format:  string;
  action:  ExportAction;
}

const EXPORTS: ExportDef[] = [
  {
    title:  'Business Report',
    desc:   'Full P&L — orders, revenue, GST, refunds & discounts',
    icon:   'bar-chart-2',
    tone: 'blue',
    format: 'XLSX',
    action: 'excel',
  },
  {
    title:  'Register Reports',
    desc:   'Daily session summaries with cash & card breakdown',
    icon:   'archive',
    tone: 'green',
    format: 'CSV',
    action: 'soon',
  },
  {
    title:  'Staff Hours & Wages',
    desc:   'Clock-in / clock-out history with estimated wage costs',
    icon:   'clock',
    tone: 'navy',
    format: 'CSV',
    action: 'soon',
  },
  {
    title:  'Wastage Log',
    desc:   'All logged wastage items with estimated cost breakdown',
    icon:   'trash-2',
    tone: 'amber',
    format: 'CSV',
    action: 'soon',
  },
  {
    title:  'Customer Data',
    desc:   'Customer list with loyalty tier and lifetime spend',
    icon:   'users',
    tone: 'blue',
    format: 'CSV',
    action: 'soon',
  },
  {
    title:  'Sales by Product',
    desc:   'Product-level revenue and units sold for the period',
    icon:   'shopping-bag',
    tone: 'green',
    format: 'CSV',
    action: 'soon',
  },
  {
    title:  'Wholesale Orders',
    desc:   'All wholesale orders with PO reference and invoice status',
    icon:   'package',
    tone: 'green',
    format: 'CSV',
    action: 'soon',
  },
  {
    title:  'Loyalty Transactions',
    desc:   'Points earned, redeemed and rewards claimed per customer',
    icon:   'star',
    tone: 'amber',
    format: 'CSV',
    action: 'soon',
  },
];

// ── Component ─────────────────────────────────────────────────────────────────
export default function ExportCentreTab({ onDownloadPress }: { onDownloadPress: () => void }) {
  const [preset,      setPreset]      = useState<RangePreset>('month');
  const [customRange, setCustomRange] = useState<DateRange>(() => getPresetRange('month'));
  const [downloading, setDownloading] = useState(false);

  const range = useMemo<DateRange>(() =>
    preset === 'custom' ? customRange : getPresetRange(preset),
    [preset, customRange],
  );

  const handlePreset = useCallback((p: RangePreset) => {
    setPreset(p);
    if (p !== 'custom') setCustomRange(getPresetRange(p));
  }, []);

  const handleExcel = useCallback(async () => {
    setDownloading(true);
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    try {
      const token    = await getToken();
      const url      = `${API_BASE}/director/reports/export?from=${range.from}&to=${range.to}`;
      const filename = `butterfield-report-${range.from}-to-${range.to}.xlsx`;

      if (Platform.OS === 'web') {
        const res = await fetch(url, { headers: { Authorization: `Bearer ${token ?? ''}` } });
        if (!res.ok) throw new Error(await res.text());
        const blob   = await res.blob();
        const objUrl = URL.createObjectURL(blob);
        const a      = document.createElement('a');
        a.href = objUrl; a.download = filename;
        document.body.appendChild(a); a.click(); document.body.removeChild(a);
        URL.revokeObjectURL(objUrl);
      } else {
        const res = await fetch(url, { headers: { Authorization: `Bearer ${token ?? ''}` } });
        if (!res.ok) throw new Error(await res.text());
        const buf    = await res.arrayBuffer();
        const bytes  = new Uint8Array(buf);
        const binary = Array.from(bytes).map(b => String.fromCharCode(b)).join('');
        const cacheDir = ((FileSystem as any).cacheDirectory ?? '') as string;
        const fileUri  = cacheDir + filename;
        await FileSystem.writeAsStringAsync(fileUri, btoa(binary), { encoding: 'base64' as any });
        if (await Sharing.isAvailableAsync()) {
          await Sharing.shareAsync(fileUri, {
            mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
            dialogTitle: 'Save Butterfield Report',
            UTI: 'com.microsoft.excel.xlsx',
          });
        } else {
          Alert.alert('File Saved', `Saved to: ${fileUri}`);
        }
      }
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    } catch (e: any) {
      Alert.alert('Download Failed', e?.message ?? 'Unknown error. Please try again.');
    } finally {
      setDownloading(false);
    }
  }, [range.from, range.to]);

  const handleExport = useCallback((exp: ExportDef) => {
    if (exp.action === 'excel') {
      handleExcel();
      return;
    }
    Haptics.selectionAsync();
    Alert.alert(
      exp.title,
      'This export is coming soon. Check back in a future update.',
      [{ text: 'OK' }],
    );
  }, [handleExcel]);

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
        <Card style={{ paddingHorizontal: 16 }}>
          {EXPORTS.map((exp, i) => (
            <Row key={exp.title} first={i === 0} title={exp.title} subtitle={exp.desc} icon={exp.icon}
              tone={exp.tone} onPress={() => handleExport(exp)}
              right={<Badge label={downloading && exp.action === 'excel' ? '…' : exp.format} tone={exp.tone} />} />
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
