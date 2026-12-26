import { Feather } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import React, { type ComponentProps, type ReactNode } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import Svg, { Circle } from 'react-native-svg';
import {
  AMBER, AMBER_SOFT, AVATAR_TINTS, BLUE, BLUE_SOFT, BORDER, CARD, GREEN, GREEN_SOFT,
  MUTED, NAVY, RED, RED_SOFT, SKY, TEXT, TRACK,
} from './workforceTheme';

export type IconName = ComponentProps<typeof Feather>['name'];

const initialsOf = (name: string) =>
  name.split(' ').filter(Boolean).map(part => part[0]).join('').toUpperCase().slice(0, 2) || '?';

/** Centres content and stops it stretching edge to edge on wide screens. */
export const PAGE: ViewStyle = { width: '100%', maxWidth: 880, alignSelf: 'center' };

export function Segmented<K extends string>({ options, value, onChange }: {
  options: ReadonlyArray<{ key: K; label: string; icon?: IconName; count?: number }>;
  value: K;
  onChange: (key: K) => void;
}) {
  return (
    <View style={s.segment} accessibilityRole="tablist">
      {options.map(option => {
        const active = option.key === value;
        return (
          <Pressable key={option.key} accessibilityRole="tab" accessibilityState={{ selected: active }}
            onPress={() => { onChange(option.key); Haptics.selectionAsync(); }}
            style={[s.segmentItem, active && s.segmentItemActive]}>
            {option.icon && <Feather name={option.icon} size={14} color={active ? BLUE : MUTED} />}
            <Text numberOfLines={1} style={[s.segmentText, active && { color: TEXT, fontWeight: '700' }]}>
              {option.label}{option.count != null ? ` ${option.count}` : ''}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

export function Card({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  return <View style={[s.card, style]}>{children}</View>;
}

/** A white rounded list with hairline dividers between rows. */
export function Group({ children }: { children: ReactNode }) {
  return (
    <View style={s.group}>
      {React.Children.toArray(children).map((child, i) => (
        <View key={i} style={i > 0 && s.divider}>{child}</View>
      ))}
    </View>
  );
}

export function SectionTitle({ title, meta, children }: { title: string; meta?: string; children?: ReactNode }) {
  return (
    <View style={s.sectionRow}>
      <Text style={s.sectionTitle}>{title}</Text>
      {children}
      {meta ? <Text style={s.sectionMeta}>{meta}</Text> : null}
    </View>
  );
}

const TONES = {
  blue: [BLUE_SOFT, BLUE], green: [GREEN_SOFT, GREEN], amber: [AMBER_SOFT, AMBER],
  red: [RED_SOFT, RED], neutral: [TRACK, MUTED],
} as const;
export type Tone = keyof typeof TONES;

export function Pill({ label, tone }: { label: string; tone: Tone }) {
  const [bg, fg] = TONES[tone];
  return (
    <View style={[s.pill, { backgroundColor: bg }]}>
      <View style={[s.pillDot, { backgroundColor: fg }]} />
      <Text style={[s.pillText, { color: fg }]}>{label}</Text>
    </View>
  );
}

export function Avatar({ name, tint = 0, live = false, size = 40 }: { name: string; tint?: number; live?: boolean; size?: number }) {
  const [bg, fg] = AVATAR_TINTS[Math.max(0, tint) % AVATAR_TINTS.length]!;
  return (
    <View style={{ width: size, height: size, borderRadius: size * 0.34, backgroundColor: bg, alignItems: 'center', justifyContent: 'center' }}>
      <Text style={{ color: fg, fontSize: size * 0.33, fontWeight: '700' }}>{initialsOf(name)}</Text>
      {live && <View style={s.liveDot} />}
    </View>
  );
}

export function StatTiles({ items }: { items: Array<{ icon: IconName; value: string; label: string; tone?: Tone }> }) {
  return (
    <View style={s.tiles}>
      {items.map(item => {
        const [bg, fg] = TONES[item.tone ?? 'blue'];
        return (
          <View key={item.label} style={s.tile}>
            <View style={[s.tileIcon, { backgroundColor: bg }]}><Feather name={item.icon} size={15} color={fg} /></View>
            <Text style={s.tileValue} numberOfLines={1} adjustsFontSizeToFit>{item.value}</Text>
            <Text style={s.tileLabel} numberOfLines={1}>{item.label}</Text>
          </View>
        );
      })}
    </View>
  );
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
  const [bg, fg] = {
    primary: [BLUE, '#fff'], soft: [BLUE_SOFT, BLUE], danger: [RED, '#fff'],
    dangerSoft: [RED_SOFT, RED], plain: [CARD, TEXT],
  }[variant];
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={{ disabled: !!disabled, busy: !!busy }}
      onPress={onPress} disabled={disabled || busy}
      style={({ pressed }) => [s.button, { backgroundColor: bg, opacity: disabled ? 0.45 : pressed ? 0.8 : 1 }, style]}>
      {busy ? <ActivityIndicator size="small" color={fg} /> : (
        <>
          {icon && <Feather name={icon} size={16} color={fg} />}
          <Text style={[s.buttonText, { color: fg }]}>{label}</Text>
        </>
      )}
    </Pressable>
  );
}

export function IconButton({ icon, onPress, label, tone = 'neutral' }: { icon: IconName; onPress: () => void; label: string; tone?: Tone }) {
  const [bg, fg] = TONES[tone];
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} hitSlop={6}
      style={({ pressed }) => [s.iconButton, { backgroundColor: bg, opacity: pressed ? 0.7 : 1 }]}>
      <Feather name={icon} size={16} color={fg} />
    </Pressable>
  );
}

export function ProgressRing({ progress, value, caption }: { progress: number; value: string; caption: string }) {
  const size = 148, stroke = 11, radius = (size - stroke) / 2, length = 2 * Math.PI * radius;
  const filled = Math.min(1, Math.max(0, progress));
  return (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
      <Svg width={size} height={size} style={StyleSheet.absoluteFill}>
        <Circle cx={size / 2} cy={size / 2} r={radius} stroke={BLUE_SOFT} strokeWidth={stroke} fill="none" />
        {filled > 0 && (
          <Circle cx={size / 2} cy={size / 2} r={radius} stroke={filled === 1 ? GREEN : SKY} strokeWidth={stroke} fill="none"
            strokeLinecap="round" strokeDasharray={`${length * filled} ${length}`} rotation={-90} origin={`${size / 2}, ${size / 2}`} />
        )}
      </Svg>
      <Text style={s.ringValue}>{value}</Text>
      <Text style={s.ringCaption}>{caption}</Text>
    </View>
  );
}

export function EmptyCard({ icon, title, sub }: { icon: IconName; title: string; sub?: string }) {
  return (
    <View style={[s.card, { alignItems: 'center', paddingVertical: 32, gap: 8 }]}>
      <View style={[s.tileIcon, { width: 44, height: 44, borderRadius: 14, backgroundColor: BLUE_SOFT }]}>
        <Feather name={icon} size={20} color={BLUE} />
      </View>
      <Text style={{ fontSize: 15, fontWeight: '700', color: TEXT }}>{title}</Text>
      {sub ? <Text style={{ fontSize: 13, color: MUTED, textAlign: 'center' }}>{sub}</Text> : null}
    </View>
  );
}

const s = StyleSheet.create({
  segment:           { flexDirection: 'row', backgroundColor: TRACK, borderRadius: 14, padding: 4 },
  segmentItem:       { flex: 1, minHeight: 38, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, borderRadius: 11 },
  segmentItemActive: { backgroundColor: CARD, shadowColor: NAVY, shadowOpacity: 0.1, shadowRadius: 6, shadowOffset: { width: 0, height: 2 }, elevation: 2 },
  segmentText:       { fontSize: 13, fontWeight: '600', color: MUTED },
  card:              { backgroundColor: CARD, borderRadius: 20, padding: 16 },
  group:             { backgroundColor: CARD, borderRadius: 18, overflow: 'hidden' },
  divider:           { borderTopWidth: 1, borderTopColor: BORDER },
  sectionRow:        { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 6, paddingHorizontal: 2 },
  sectionTitle:      { flex: 1, fontSize: 17, fontWeight: '800', color: TEXT, letterSpacing: -0.2 },
  sectionMeta:       { fontSize: 13, fontWeight: '600', color: MUTED },
  pill:              { flexDirection: 'row', alignItems: 'center', gap: 5, borderRadius: 99, paddingHorizontal: 9, paddingVertical: 4 },
  pillDot:           { width: 5, height: 5, borderRadius: 3 },
  pillText:          { fontSize: 11, fontWeight: '700' },
  liveDot:           { position: 'absolute', bottom: -2, right: -2, width: 12, height: 12, borderRadius: 6, backgroundColor: '#12B76A', borderWidth: 2, borderColor: CARD },
  tiles:             { flexDirection: 'row', gap: 10 },
  tile:              { flex: 1, minWidth: 0, backgroundColor: CARD, borderRadius: 18, padding: 12 },
  tileIcon:          { width: 30, height: 30, borderRadius: 10, alignItems: 'center', justifyContent: 'center', marginBottom: 10 },
  tileValue:         { fontSize: 20, fontWeight: '800', color: TEXT, letterSpacing: -0.4 },
  tileLabel:         { fontSize: 12, color: MUTED, marginTop: 1 },
  button:            { minHeight: 44, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 7, borderRadius: 14, paddingHorizontal: 16 },
  buttonText:        { fontSize: 14, fontWeight: '700' },
  iconButton:        { width: 36, height: 36, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  ringValue:         { fontSize: 32, fontWeight: '800', color: TEXT, letterSpacing: -1 },
  ringCaption:       { fontSize: 12, color: MUTED, marginTop: 2 },
});
