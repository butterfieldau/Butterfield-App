import { Feather } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import React, { useState, type ComponentProps, type ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import { fmtAUD } from './dashboardHelpers';
import { AMBER, AMBER_SOFT, BLUE, BLUE_SOFT, BORDER, CARD, GREEN, GREEN_SOFT, MUTED, NAVY, RED, RED_SOFT, TEXT } from './workforceTheme';

export type IconName = ComponentProps<typeof Feather>['name'];
export const tones = {
  blue: [BLUE, BLUE_SOFT], green: [GREEN, GREEN_SOFT], amber: [AMBER, AMBER_SOFT],
  red: [RED, RED_SOFT], navy: [NAVY, '#E8EDF5'],
} as const;

/** Marks an element for the browser portal stylesheet; ignored by native. */
export const portalData = (data: Record<string, string>) => ({ dataSet: data }) as object;

export function Surface({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  return <View {...portalData({ portalCard: 'true' })} style={[s.surface, style]}>{children}</View>;
}

/** A pressable row or tile with press feedback. */
export function Touch({ children, onPress, label, style }: {
  children: ReactNode; onPress: () => void; label?: string; style?: StyleProp<ViewStyle>;
}) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label}
      onPress={() => { Haptics.selectionAsync(); onPress(); }}
      style={({ pressed }) => [style, pressed && { opacity: 0.65 }]}>
      {children}
    </Pressable>
  );
}

export function Heading({ title, action, onPress }: { title: string; action?: string; onPress?: () => void }) {
  return (
    <View style={s.headingRow}>
      <Text accessibilityRole="header" style={s.heading}>{title}</Text>
      {action && onPress ? (
        <Touch onPress={onPress} style={s.headingAction}>
          <Text style={s.link}>{action}</Text>
          <Feather name="chevron-right" size={14} color={BLUE} />
        </Touch>
      ) : null}
    </View>
  );
}

export function Delta({ pct, onDark = false }: { pct: number | null | undefined; onDark?: boolean }) {
  if (pct == null) return null;
  const up = pct >= 0;
  const color = up ? (onDark ? '#7CE0B9' : GREEN) : (onDark ? '#F7C984' : RED);
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 2 }}>
      <Feather name={up ? 'arrow-up-right' : 'arrow-down-right'} size={13} color={color} />
      <Text style={{ fontSize: 12, fontWeight: '700', color }}>{Math.abs(Math.round(pct))}%</Text>
    </View>
  );
}

export function IconTile({ icon, color, background, size = 36 }: { icon: IconName; color: string; background: string; size?: number }) {
  return (
    <View style={{ width: size, height: size, borderRadius: size * 0.36, backgroundColor: background, alignItems: 'center', justifyContent: 'center' }}>
      <Feather name={icon} size={size * 0.45} color={color} />
    </View>
  );
}

type Hour = { hour: number; revenueCents: number };
const ALL_HOURS = Array.from({ length: 24 }, (_, i) => i);
const hourLabel = (h: number) => (h === 0 ? '12a' : h === 12 ? '12p' : h > 12 ? `${h - 12}p` : `${h}a`);
const valueAt = (list: Hour[], h: number) => list.find(x => x.hour === h)?.revenueCents ?? 0;
const sydneyHour = () => Number(new Intl.DateTimeFormat('en-AU', { timeZone: 'Australia/Sydney', hour: 'numeric', hourCycle: 'h23' })
  .formatToParts(new Date()).find(p => p.type === 'hour')?.value ?? 0);

/** Trading hours 6am–11pm, widened so sales outside them are never hidden. */
function chartHours(...lists: Hour[][]) {
  const sold = lists.flat().filter(x => x.revenueCents > 0).map(x => x.hour);
  const first = Math.min(6, ...sold);
  return ALL_HOURS.slice(first);
}

/** Small bars for the revenue card, up to the current hour. */
export function RevenueTrend({ hours }: { hours: Hour[] }) {
  const now = sydneyHour();
  const values = chartHours(hours).filter(h => h <= now).map(h => valueAt(hours, h));
  const max = Math.max(...values, 1);
  return (
    <View style={s.trend}>
      {values.map((v, i) => (
        <View key={i} style={{ flex: 1, maxWidth: 10, height: Math.max(3, (v / max) * 42), borderRadius: 2,
          backgroundColor: i === values.length - 1 ? '#7CE0FA' : 'rgba(124,224,250,0.32)' }} />
      ))}
    </View>
  );
}

export function HourlyChart({ hours, lastWeek, totalCents, lastWeekCents, onOpenHour }: {
  hours: Hour[]; lastWeek: Hour[]; totalCents: number; lastWeekCents: number; onOpenHour: (hour: number) => void;
}) {
  const [selected, setSelected] = useState<number | null>(null);
  const shown = chartHours(hours, lastWeek);
  const max = Math.max(1, ...shown.map(h => Math.max(valueAt(hours, h), valueAt(lastWeek, h))));
  const peak = shown.reduce((best, h) => (valueAt(hours, h) > valueAt(hours, best) ? h : best), shown[0]!);
  const height = (cents: number) => (cents > 0 ? Math.max(3, (cents / max) * 96) : 2);
  return (
    <Surface style={{ padding: 16 }}>
      <View style={{ flexDirection: 'row', gap: 16 }}>
        <View style={{ flex: 1 }}>
          <Text style={s.overline}>REVENUE SO FAR</Text>
          <Text style={s.figure}>{fmtAUD(totalCents)}</Text>
        </View>
        <View style={{ flex: 1 }}>
          <Text style={s.overline}>SAME TIME LAST WEEK</Text>
          <Text style={[s.figure, { color: MUTED }]}>{fmtAUD(lastWeekCents)}</Text>
        </View>
      </View>
      <View style={s.chart}>
        {shown.map(h => (
          <Pressable key={h} accessibilityRole="button" accessibilityLabel={`Revenue at ${hourLabel(h)}`}
            onPress={() => { Haptics.selectionAsync(); setSelected(selected === h ? null : h); }}
            style={[s.column, selected === h && { backgroundColor: BLUE_SOFT }]}>
            <View style={[s.bar, { height: height(valueAt(lastWeek, h)), backgroundColor: '#CFD9E2' }]} />
            <View style={[s.bar, { height: height(valueAt(hours, h)), backgroundColor: BLUE }]} />
          </Pressable>
        ))}
      </View>
      <View style={{ flexDirection: 'row' }}>
        {shown.map(h => <View key={h} style={{ flex: 1, alignItems: 'center', overflow: 'visible' }}>
          {h % 3 === 0 && <Text style={s.axis}>{hourLabel(h)}</Text>}
        </View>)}
      </View>
      {selected !== null ? (
        <View style={s.chartFooter}>
          <Text style={s.legend}>{hourLabel(selected)}: {fmtAUD(valueAt(hours, selected))} · last week {fmtAUD(valueAt(lastWeek, selected))}</Text>
          <Touch onPress={() => onOpenHour(selected)}><Text style={s.link}>View orders</Text></Touch>
        </View>
      ) : (
        <View style={s.chartFooter}>
          <View style={{ flexDirection: 'row', gap: 12 }}>
            {[['Today', BLUE], ['Last week', '#CFD9E2']].map(([name, color]) => (
              <View key={name} style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
                <View style={{ width: 8, height: 8, borderRadius: 2, backgroundColor: color }} />
                <Text style={s.legend}>{name}</Text>
              </View>
            ))}
          </View>
          {valueAt(hours, peak) > 0 && <Text style={[s.legend, { color: GREEN, fontWeight: '700' }]}>Peak {hourLabel(peak)}</Text>}
        </View>
      )}
    </Surface>
  );
}

const s = StyleSheet.create({
  surface: { backgroundColor: CARD, borderRadius: 22, shadowColor: NAVY, shadowOpacity: 0.05, shadowRadius: 14, shadowOffset: { width: 0, height: 6 }, elevation: 1 },
  headingRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 28, marginBottom: 12, paddingHorizontal: 2 },
  heading: { fontSize: 19, fontWeight: '700', color: NAVY, letterSpacing: -0.5 },
  headingAction: { flexDirection: 'row', alignItems: 'center', gap: 2, paddingVertical: 4 },
  link: { fontSize: 13, fontWeight: '600', color: BLUE },
  trend: { width: 116, height: 42, flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'flex-end', gap: 3 },
  overline: { fontSize: 10, fontWeight: '700', color: MUTED, letterSpacing: 0.8 },
  figure: { fontSize: 22, fontWeight: '700', color: TEXT, letterSpacing: -0.8, marginTop: 4 },
  chart: { flexDirection: 'row', alignItems: 'flex-end', height: 108, marginTop: 14, marginBottom: 6, borderBottomWidth: 1, borderBottomColor: BORDER },
  column: { flex: 1, height: '100%', flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'center', gap: 1, borderRadius: 4 },
  bar: { width: '36%', maxWidth: 12, borderTopLeftRadius: 3, borderTopRightRadius: 3 },
  axis: { fontSize: 10, color: MUTED, width: 28, textAlign: 'center' },
  chartFooter: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, justifyContent: 'space-between', alignItems: 'center', marginTop: 12, paddingTop: 12, borderTopWidth: 1, borderTopColor: BORDER },
  legend: { fontSize: 11, color: MUTED, fontWeight: '500' },
});
