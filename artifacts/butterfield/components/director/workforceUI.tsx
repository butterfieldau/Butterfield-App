import { Feather } from '@expo/vector-icons';
import React, { type ComponentProps, type ReactNode } from 'react';
import { StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import Svg, { Circle } from 'react-native-svg';
import {
  Badge as KitBadge, Button as KitButton, Card as KitCard, Empty, HeaderButton,
  Stats, Tabs,
} from './kit';
import * as T from './kit/theme';

export type IconName = ComponentProps<typeof Feather>['name'];
export type Tone = 'blue' | 'green' | 'amber' | 'red' | 'neutral';

/** Shared max-width for workforce pages. */
export const PAGE: ViewStyle = { width: '100%', maxWidth: 1180, alignSelf: 'center', paddingHorizontal: 18 };

export function Segmented<K extends string>({ options, value, onChange }: {
  options: ReadonlyArray<{ key: K; label: string; icon?: IconName; count?: number }>;
  value: K;
  onChange: (key: K) => void;
}) {
  return <Tabs items={options.map(option => ({
    key: option.key,
    label: option.count == null ? option.label : `${option.label} ${option.count}`,
  }))} value={value} onChange={onChange} />;
}

export function Card({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  return <KitCard style={[{ padding: 16 }, style]}>{children}</KitCard>;
}

/** White rounded list card; retains existing row separators and accessibility. */
export function Group({ children }: { children: ReactNode }) {
  const rows = React.Children.toArray(children);
  return (
    <KitCard style={{ paddingVertical: 0, overflow: 'hidden' }}>
      {rows.map((child, index) => (
        <View key={index} style={index > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: T.DIVIDER }}>
          {child}
        </View>
      ))}
    </KitCard>
  );
}

export function SectionTitle({ title, meta, children }: { title: string; meta?: string; children?: ReactNode }) {
  return (
    <View style={s.sectionRow}>
      <Text accessibilityRole="header" style={s.sectionTitle}>{title}</Text>
      {children}
      {meta ? <Text style={s.sectionMeta}>{meta}</Text> : null}
    </View>
  );
}

export function Pill({ label, tone }: { label: string; tone: Tone }) {
  return <KitBadge label={label} tone={tone === 'neutral' ? 'navy' : tone} />;
}

const initialsOf = (name: string) =>
  name.split(' ').filter(Boolean).map(part => part[0]).join('').toUpperCase().slice(0, 2) || '?';

export function Avatar({ name, tint = 0, live = false, size = 40 }: { name: string; tint?: number; live?: boolean; size?: number }) {
  const tones: T.Tone[] = ['blue', 'green', 'amber', 'navy', 'red'];
  const tone = T.TONES[tones[Math.max(0, tint) % tones.length]!];
  return (
    <View style={{ width: size, height: size, borderRadius: size * 0.34, backgroundColor: tone[1], alignItems: 'center', justifyContent: 'center' }}>
      <Text style={{ color: tone[0], fontSize: size * 0.33, fontWeight: '700' }}>{initialsOf(name)}</Text>
      {live && <View style={s.liveDot} />}
    </View>
  );
}

export function StatTiles({ items }: { items: Array<{ icon: IconName; value: string; label: string; tone?: Tone }> }) {
  return <Stats items={items.map(item => ({ label: item.label, value: item.value }))} />;
}

export function Button({ label, icon, onPress, variant = 'primary', disabled, busy, accessibilityLabel, style }: {
  label: string;
  icon?: IconName;
  onPress: () => void;
  variant?: 'primary' | 'soft' | 'danger' | 'dangerSoft' | 'plain';
  disabled?: boolean;
  busy?: boolean;
  accessibilityLabel?: string;
  style?: StyleProp<ViewStyle>;
}) {
  const button = (
    <KitButton title={label} icon={icon} onPress={onPress} disabled={disabled} loading={busy}
      style={accessibilityLabel && accessibilityLabel !== label ? { width: '100%' } : style}
      kind={variant === 'primary' ? 'primary' : variant === 'danger' ? 'danger' : 'secondary'} />
  );
  return accessibilityLabel && accessibilityLabel !== label
    ? <View accessible accessibilityRole="button" accessibilityLabel={accessibilityLabel} style={style}>{button}</View>
    : button;
}

export function IconButton({ icon, onPress, label }: { icon: IconName; onPress: () => void; label: string; tone?: Tone }) {
  return <HeaderButton icon={icon} label={label} onPress={onPress} />;
}

export function ProgressRing({ progress, value, caption }: { progress: number; value: string; caption: string }) {
  const size = 148, stroke = 11, radius = (size - stroke) / 2, length = 2 * Math.PI * radius;
  const filled = Math.min(1, Math.max(0, progress));
  return (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
      <Svg width={size} height={size} style={StyleSheet.absoluteFill}>
        <Circle cx={size / 2} cy={size / 2} r={radius} stroke={T.BLUE_SOFT} strokeWidth={stroke} fill="none" />
        {filled > 0 && <Circle cx={size / 2} cy={size / 2} r={radius} stroke={filled === 1 ? T.GREEN : T.BLUE}
          strokeWidth={stroke} fill="none" strokeLinecap="round" strokeDasharray={`${length * filled} ${length}`}
          rotation={-90} origin={`${size / 2}, ${size / 2}`} />}
      </Svg>
      <Text style={s.ringValue}>{value}</Text>
      <Text style={s.ringCaption}>{caption}</Text>
    </View>
  );
}

export function EmptyCard({ icon, title, sub }: { icon: IconName; title: string; sub?: string }) {
  return <Empty icon={icon} title={title} text={sub} />;
}

const s = StyleSheet.create({
  sectionRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 6, paddingHorizontal: 2 },
  sectionTitle: { flex: 1, fontSize: 17, fontWeight: '700', color: T.NAVY, letterSpacing: -0.2 },
  sectionMeta: { fontSize: 13, fontWeight: '600', color: T.MUTED },
  liveDot: { position: 'absolute', bottom: -2, right: -2, width: 12, height: 12, borderRadius: 6, backgroundColor: T.GREEN_ON, borderWidth: 2, borderColor: T.CARD },
  ringValue: { fontSize: 32, fontWeight: '700', color: T.TEXT, letterSpacing: -1 },
  ringCaption: { fontSize: 12, color: T.MUTED, marginTop: 2 },
});
