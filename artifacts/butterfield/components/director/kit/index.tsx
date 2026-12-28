// Director design kit: the React Native version of the approved mockup kit.
// Screens are composed from these pieces; colours come only from ./theme.
import { Feather } from '@expo/vector-icons';
import { Image } from 'expo-image';
import * as Haptics from 'expo-haptics';
import { router } from 'expo-router';
import React, { useState, type ComponentProps, type ReactNode } from 'react';
import {
  ActivityIndicator, Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, View,
  useWindowDimensions, type StyleProp, type TextInputProps, type ViewStyle,
} from 'react-native';
import { SquashSwitch as Switch } from '@/components/SquashSwitch';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as T from './theme';

export * from './theme';
export type IconName = ComponentProps<typeof Feather>['name'];

/** Marks an element for the browser portal stylesheet; ignored by native. */
const portal = (data: Record<string, string>) => ({ dataSet: data }) as object;
export const useWide = () => useWindowDimensions().width >= 1100;

/** Press target with feedback and an accessible name. */
export function Touch({ children, onPress, label, style, disabled, role = 'button', selected }: {
  children: ReactNode; onPress?: () => void; label?: string; style?: StyleProp<ViewStyle>;
  disabled?: boolean; role?: 'button' | 'tab' | 'checkbox'; selected?: boolean;
}) {
  return (
    <Pressable accessibilityRole={role} accessibilityLabel={label} disabled={disabled || !onPress}
      accessibilityState={{ disabled: !!disabled, selected, checked: role === 'checkbox' ? selected : undefined }}
      onPress={() => { Haptics.selectionAsync(); onPress?.(); }}
      style={({ pressed }) => [style, pressed && { opacity: 0.65 }, disabled && { opacity: 0.45 }]}>
      {children}
    </Pressable>
  );
}

/** Scrolling page body with the standard padding; two columns on wide screens via <Columns>. */
export function Body({ children, refreshControl, contentStyle }: {
  children: ReactNode; refreshControl?: ComponentProps<typeof ScrollView>['refreshControl']; contentStyle?: StyleProp<ViewStyle>;
}) {
  return (
    <ScrollView style={{ flex: 1, backgroundColor: T.BG }} refreshControl={refreshControl}
      keyboardShouldPersistTaps="handled" contentContainerStyle={[s.body, contentStyle]}>
      {children}
    </ScrollView>
  );
}
export function Columns({ children }: { children: ReactNode }) {
  const wide = useWide();
  const list = React.Children.toArray(children);
  if (!wide) return <View style={{ gap: 14 }}>{list}</View>;
  return (
    <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 20 }}>
      {[0, 1].map(col => <View key={col} style={{ flex: 1, minWidth: 0, gap: 14 }}>{list.filter((_, i) => i % 2 === col)}</View>)}
    </View>
  );
}

export function Card({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  return <View {...portal({ portalCard: 'true' })} style={[s.card, style]}>{children}</View>;
}

export function Section({ title, action, onAction, children }: {
  title?: string; action?: string; onAction?: () => void; children: ReactNode;
}) {
  return (
    <View style={{ gap: 8 }}>
      {title ? (
        <View style={s.sectionHead}>
          <Text accessibilityRole="header" style={s.sectionTitle}>{title}</Text>
          {action ? <Touch onPress={onAction} label={action}><Text style={s.link}>{action}</Text></Touch> : null}
        </View>
      ) : null}
      {children}
    </View>
  );
}

export function Button({ title, onPress, kind = 'primary', icon, loading, disabled, style }: {
  title: string; onPress: () => void; kind?: 'primary' | 'secondary' | 'danger'; icon?: IconName;
  loading?: boolean; disabled?: boolean; style?: StyleProp<ViewStyle>;
}) {
  const color = kind === 'primary' ? '#FFFFFF' : kind === 'danger' ? T.RED : T.NAVY;
  return (
    <Touch onPress={onPress} label={title} disabled={disabled || loading}
      style={[s.button, kind === 'primary' && { backgroundColor: T.NAVY },
        kind === 'secondary' && { backgroundColor: T.CARD, borderWidth: 1, borderColor: '#DCE3EB' },
        kind === 'danger' && { backgroundColor: T.RED_SOFT }, style]}>
      {loading ? <ActivityIndicator color={color} /> : (
        <>
          {icon ? <Feather name={icon} size={16} color={color} /> : null}
          <Text style={[s.buttonText, { color }]} numberOfLines={2}>{title}</Text>
        </>
      )}
    </Touch>
  );
}
/** A wrapping row of equal-width buttons. */
export function Actions({ children }: { children: ReactNode }) {
  return <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
    {React.Children.toArray(children).map((child, i) => <View key={i} style={{ flexGrow: 1, flexBasis: 100 }}>{child}</View>)}
  </View>;
}
/** Sticky bottom action bar. */
export function Footer({ children }: { children: ReactNode }) {
  return <View style={s.footer}><Actions>{children}</Actions></View>;
}
/** Round header button, e.g. add or calendar. */
export function HeaderButton({ icon, label, onPress }: { icon: IconName; label: string; onPress: () => void }) {
  return <Touch onPress={onPress} label={label} style={s.headerButton}><Feather name={icon} size={19} color={T.BLUE} /></Touch>;
}

export function Badge({ label, tone = 'blue' }: { label: string; tone?: T.Tone }) {
  return <View style={[s.badge, { backgroundColor: T.TONES[tone][1] }]}><Text style={[s.badgeText, { color: T.TONES[tone][0] }]}>{label}</Text></View>;
}

/** Segmented page tabs. */
export function Tabs<K extends string>({ items, value, onChange }: {
  items: ReadonlyArray<{ key: K; label: string }>; value: K; onChange: (key: K) => void;
}) {
  return (
    <View style={s.tabs} accessibilityRole="tablist">
      {items.map(t => (
        <Touch key={t.key} role="tab" selected={t.key === value} label={t.label} onPress={() => onChange(t.key)}
          style={[s.tab, t.key === value && s.tabOn]}>
          <Text numberOfLines={1} adjustsFontSizeToFit style={[s.tabText, t.key === value && { color: T.NAVY }]}>{t.label}</Text>
        </Touch>
      ))}
    </View>
  );
}

/** A row of compact filters: search icon, dropdowns and small actions side by side. */
export function Toolbar({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  return <View style={[s.toolbar, style]}>{children}</View>;
}

/** Single-choice filter: shows the current value and opens a list to change it. */
export function Dropdown<K extends string>({ items, value, onChange, label, placeholder = 'Choose', style }: {
  items: ReadonlyArray<{ key: K; label: string }>; value: K; onChange: (key: K) => void;
  label?: string; placeholder?: string; style?: StyleProp<ViewStyle>;
}) {
  const [open, setOpen] = useState(false);
  const insets = useSafeAreaInsets();
  const current = items.find(item => item.key === value)?.label ?? placeholder;
  return (
    <>
      <Pressable accessibilityRole="button" accessibilityLabel={label ? `${label}: ${current}` : current}
        accessibilityState={{ expanded: open }} onPress={() => { Haptics.selectionAsync(); setOpen(true); }}
        style={({ pressed }) => [s.dropdown, style, pressed && { opacity: 0.65 }]}>
        <Text style={s.dropdownText} numberOfLines={1}>
          {label ? <Text style={s.dropdownLabel}>{label}: </Text> : null}{current}
        </Text>
        <Feather name="chevron-down" size={15} color={T.BLUE} />
      </Pressable>
      {open ? (
        <Modal transparent visible animationType="fade" onRequestClose={() => setOpen(false)}>
          <View style={s.sheetWrap}>
            <Pressable accessibilityLabel="Close list" style={StyleSheet.absoluteFill} onPress={() => setOpen(false)} />
            <View style={[s.sheet, { paddingBottom: insets.bottom + 10 }]}>
              {label ? <Text style={s.sheetTitle}>{label}</Text> : null}
              <ScrollView style={{ flexGrow: 0 }}>
                {items.map(item => {
                  const on = item.key === value;
                  return (
                    <Pressable key={item.key} accessibilityRole="button" accessibilityLabel={item.label} accessibilityState={{ selected: on }}
                      onPress={() => { Haptics.selectionAsync(); setOpen(false); onChange(item.key); }}
                      style={({ pressed }) => [s.option, pressed && { opacity: 0.6 }]}>
                      <Text style={[s.optionText, on && { color: T.BLUE, fontWeight: '700' }]}>{item.label}</Text>
                      {on ? <Feather name="check" size={18} color={T.BLUE} /> : null}
                    </Pressable>
                  );
                })}
              </ScrollView>
            </View>
          </View>
        </Modal>
      ) : null}
    </>
  );
}

/** A search icon that opens into a search field; it stays open while there is text. */
export function SearchBox({ value, onChangeText, placeholder, testID }: {
  value: string; onChangeText: (v: string) => void; placeholder: string; testID?: string;
}) {
  const [open, setOpen] = useState(false);
  if (!open && !value) {
    return (
      <Pressable testID={testID ? `${testID}-toggle` : undefined} accessibilityRole="button" accessibilityLabel={placeholder}
        onPress={() => { Haptics.selectionAsync(); setOpen(true); }} style={({ pressed }) => [s.searchIcon, pressed && { opacity: 0.65 }]}>
        <Feather name="search" size={18} color={T.BLUE} />
      </Pressable>
    );
  }
  return (
    <View style={s.search}>
      <Feather name="search" size={17} color={T.FAINT} />
      <TextInput autoFocus={!value} testID={testID} value={value} onChangeText={onChangeText} placeholder={placeholder}
        placeholderTextColor={T.FAINT} accessibilityLabel={placeholder} autoCorrect={false} autoCapitalize="none"
        returnKeyType="search" style={s.searchInput} />
      <Touch onPress={() => { onChangeText(''); setOpen(false); }} label="Close search" style={{ padding: 4 }}>
        <Feather name="x" size={17} color={T.MUTED} />
      </Touch>
    </View>
  );
}

export function Stats({ items }: { items: ReadonlyArray<{ label: string; value: string | number; note?: string; onPress?: () => void }> }) {
  const per = items.length === 2 || items.length === 4 ? '50%' : '33.33%';
  return (
    <Card style={{ flexDirection: 'row', flexWrap: 'wrap', overflow: 'hidden' }}>
      {items.map(it => (
        <Touch key={it.label} label={it.label} onPress={it.onPress} style={[s.stat, { width: per }]}>
          <Text style={s.statLabel} numberOfLines={1}>{it.label}</Text>
          <Text style={s.statValue} numberOfLines={1} adjustsFontSizeToFit>{it.value}</Text>
          {it.note ? <Text style={s.statNote} numberOfLines={1}>{it.note}</Text> : null}
        </Touch>
      ))}
    </Card>
  );
}

/** Navy headline figure with optional secondary pairs. */
export function Hero({ label, value, note, pairs }: {
  label: string; value: string; note?: string; pairs?: ReadonlyArray<{ label: string; value: string }>;
}) {
  return (
    <View style={s.hero}>
      <Text style={s.heroLabel}>{label.toUpperCase()}</Text>
      <Text style={s.heroValue} numberOfLines={1} adjustsFontSizeToFit>{value}</Text>
      {note ? <Text style={s.heroNote}>{note}</Text> : null}
      {pairs ? (
        <View style={s.heroPairs}>
          {pairs.map(p => <View key={p.label} style={{ flex: 1 }}>
            <Text style={s.heroPairLabel}>{p.label.toUpperCase()}</Text><Text style={s.heroPairValue}>{p.value}</Text>
          </View>)}
        </View>
      ) : null}
    </View>
  );
}

export type RowProps = {
  title: string; subtitle?: string; value?: string; badge?: { label: string; tone?: T.Tone };
  icon?: IconName; tone?: T.Tone; avatar?: string; onPress?: () => void; onLongPress?: () => void;
  avatarImage?: string | null;
  toggle?: { value: boolean; onChange: (v: boolean) => void; disabled?: boolean };
  checked?: boolean; first?: boolean; right?: ReactNode; chevron?: boolean;
};
/** The one list row used everywhere. */
export function Row({ title, subtitle, value, badge, icon, tone = 'blue', avatar, avatarImage, onPress, onLongPress, toggle, checked, first, right, chevron }: RowProps) {
  const inner = (
    <>
      {checked !== undefined ? (
        <View style={[s.check, checked && { backgroundColor: T.GREEN_ON, borderColor: T.GREEN_ON }]}>
          {checked ? <Feather name="check" size={14} color="#FFFFFF" /> : null}
        </View>
      ) : null}
      {icon ? <View style={[s.rowIcon, { backgroundColor: T.TONES[tone][1] }]}><Feather name={icon} size={17} color={T.TONES[tone][0]} /></View> : null}
      {avatarImage ? (
        <View style={[s.avatar, { overflow: 'hidden' }]}>
          <Image source={{ uri: avatarImage }} contentFit="cover"
            style={{ position: 'absolute', top: 0, right: 0, bottom: 0, left: 0 }} />
        </View>
      ) : avatar ? <View style={s.avatar}><Text style={s.avatarText}>{avatar}</Text></View> : null}
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={s.rowTitle} numberOfLines={2}>{title}</Text>
        {subtitle ? <Text style={s.rowSub} numberOfLines={2}>{subtitle}</Text> : null}
      </View>
      {value || badge ? (
        <View style={{ alignItems: 'flex-end', gap: 4, maxWidth: '42%' }}>
          {value ? <Text style={s.rowValue}>{value}</Text> : null}
          {badge ? <Badge {...badge} /> : null}
        </View>
      ) : null}
    </>
  );
  const chevronShown = (chevron ?? !!onPress) && !toggle && checked === undefined;
  return (
    <View style={[s.row, !first && s.rowDivider]}>
      {onPress || onLongPress ? (
        <Pressable accessibilityRole={checked !== undefined ? 'checkbox' : 'button'} accessibilityLabel={[title, subtitle, value, badge?.label].filter(Boolean).join(', ')}
          accessibilityState={checked !== undefined ? { checked } : undefined}
          onPress={onPress ? () => { Haptics.selectionAsync(); onPress(); } : undefined} onLongPress={onLongPress}
          style={({ pressed }) => [s.rowMain, pressed && { opacity: 0.65 }]}>
          {inner}
          {chevronShown ? <Feather name="chevron-right" size={16} color="#A2ADBA" /> : null}
        </Pressable>
      ) : <View style={s.rowMain}>{inner}</View>}
      {right}
      {toggle ? (
        <View style={s.switchCenter}>
          <Switch accessibilityLabel={title} value={toggle.value} onValueChange={toggle.onChange} disabled={toggle.disabled} trackColor={{ true: T.GREEN_ON, false: '#D5DCE5' }} />
        </View>
      ) : null}
    </View>
  );
}
/** A titled card of rows. */
export function List<I>({ title, action, onAction, data, keyOf, row, empty }: {
  title?: string; action?: string; onAction?: () => void; data: ReadonlyArray<I>;
  keyOf: (item: I, i: number) => string; row: (item: I, i: number) => RowProps; empty?: string;
}) {
  return (
    <Section title={title} action={action} onAction={onAction}>
      <Card>
        {data.length === 0 ? <Text style={s.emptyRow}>{empty ?? 'Nothing here yet.'}</Text>
          : data.map((item, i) => <Row key={keyOf(item, i)} {...row(item, i)} first={i === 0} />)}
      </Card>
    </Section>
  );
}

export function FormCard({ title, children }: { title?: string; children: ReactNode }) {
  return <Section title={title}><Card style={{ padding: 16, gap: 12 }}>{children}</Card></Section>;
}
export function TextField({ label, style, ...props }: { label: string } & TextInputProps) {
  return (
    <View style={{ gap: 6 }}>
      <Text style={s.fieldLabel}>{label}</Text>
      <TextInput accessibilityLabel={label} placeholderTextColor={T.FAINT} {...props}
        style={[s.input, props.multiline && { minHeight: 84, textAlignVertical: 'top' }, style]} />
    </View>
  );
}
export function SelectField({ label, value, onPress }: { label: string; value: string; onPress: () => void }) {
  return (
    <View style={{ gap: 6 }}>
      <Text style={s.fieldLabel}>{label}</Text>
      <Touch onPress={onPress} label={`${label}: ${value}`} style={[s.input, s.select]}>
        <Text style={{ fontSize: 14, color: T.TEXT, flex: 1 }}>{value}</Text>
        <Feather name="chevron-down" size={16} color={T.MUTED} />
      </Touch>
    </View>
  );
}
export function ToggleField({ label, value, onChange, disabled }: { label: string; value: boolean; onChange: (v: boolean) => void; disabled?: boolean }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
      <Text style={{ fontSize: 14, fontWeight: '600', color: T.TEXT, flex: 1 }}>{label}</Text>
      <Switch accessibilityLabel={label} value={value} onValueChange={onChange} disabled={disabled} trackColor={{ true: T.GREEN_ON, false: '#D5DCE5' }} />
    </View>
  );
}

export function Notice({ text, tone = 'amber', icon = 'alert-circle' }: { text: string; tone?: T.Tone; icon?: IconName }) {
  return (
    <View style={[s.notice, { backgroundColor: T.TONES[tone][1] }]}>
      <Feather name={icon} size={16} color={T.TONES[tone][0]} />
      <Text style={{ flex: 1, fontSize: 13, fontWeight: '600', color: T.TONES[tone][0] }}>{text}</Text>
    </View>
  );
}
export function Empty({ icon = 'inbox', title, text, action, onAction }: {
  icon?: IconName; title: string; text?: string; action?: string; onAction?: () => void;
}) {
  return (
    <Card style={{ alignItems: 'center', paddingVertical: 32, paddingHorizontal: 24, gap: 6 }}>
      <View style={[s.emptyIcon, { backgroundColor: T.BLUE_SOFT }]}><Feather name={icon} size={24} color={T.BLUE} /></View>
      <Text style={{ fontSize: 16, fontWeight: '700', color: T.NAVY, textAlign: 'center' }}>{title}</Text>
      {text ? <Text style={{ fontSize: 13, color: T.MUTED, textAlign: 'center' }}>{text}</Text> : null}
      {action && onAction ? <Button title={action} onPress={onAction} style={{ marginTop: 8, paddingHorizontal: 24 }} /> : null}
    </Card>
  );
}
export function Loading() { return <View style={{ padding: 40 }}><ActivityIndicator color={T.BLUE} /></View>; }
export function ErrorState({ message = 'Could not load this page.', onRetry }: { message?: string; onRetry: () => void }) {
  return <Empty icon="wifi-off" title={message} text="Check the connection and try again." action="Try again" onAction={onRetry} />;
}

const s = StyleSheet.create({
  body: { paddingHorizontal: 18, paddingTop: 14, paddingBottom: 40, gap: 14, width: '100%', maxWidth: 1180, alignSelf: 'center' },
  card: { backgroundColor: T.CARD, borderRadius: T.RADIUS.card, ...T.SHADOW },
  sectionHead: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', gap: 8, marginTop: 4 },
  sectionTitle: { fontSize: 17, fontWeight: '700', color: T.NAVY, letterSpacing: -0.4, flex: 1 },
  link: { fontSize: 13, fontWeight: '600', color: T.BLUE },
  button: { minHeight: 48, borderRadius: T.RADIUS.button, paddingHorizontal: 14, flexDirection: 'row', gap: 7, alignItems: 'center', justifyContent: 'center' },
  buttonText: { fontSize: 14, fontWeight: '600', textAlign: 'center', flexShrink: 1 },
  footer: { paddingHorizontal: 18, paddingTop: 10, paddingBottom: 12, backgroundColor: T.BG, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: T.BORDER },
  headerButton: { width: 44, height: 44, borderRadius: 16, backgroundColor: T.CARD, alignItems: 'center', justifyContent: 'center', ...T.SHADOW },
  badge: { borderRadius: T.RADIUS.pill, paddingHorizontal: 9, paddingVertical: 4, alignSelf: 'flex-end' },
  badgeText: { fontSize: 11, fontWeight: '700' },
  tabs: { flexDirection: 'row', gap: 4, backgroundColor: T.TRACK, borderRadius: 16, padding: 4 },
  tab: { flex: 1, minWidth: 0, borderRadius: 12, paddingVertical: 9, paddingHorizontal: 1, alignItems: 'center' },
  tabOn: { backgroundColor: T.CARD, ...T.SHADOW },
  tabText: { fontSize: 12, fontWeight: '600', color: T.MUTED },
  toolbar: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 },
  dropdown: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 6, minHeight: 44, maxWidth: '100%', alignSelf: 'flex-start', borderRadius: 14, borderWidth: 1, borderColor: '#DCE3EB', backgroundColor: T.CARD, paddingHorizontal: 12 },
  dropdownText: { fontSize: 13, fontWeight: '700', color: T.NAVY, flexShrink: 1 },
  dropdownLabel: { fontWeight: '500', color: T.MUTED },
  sheetWrap: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(16,37,63,0.35)' },
  sheet: { backgroundColor: T.CARD, borderTopLeftRadius: 24, borderTopRightRadius: 24, paddingTop: 10, paddingHorizontal: 8, maxHeight: '70%', width: '100%', maxWidth: 560, alignSelf: 'center' },
  sheetTitle: { fontSize: 12, fontWeight: '700', color: T.MUTED, paddingHorizontal: 14, paddingVertical: 8 },
  option: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10, minHeight: 48, paddingHorizontal: 14 },
  optionText: { fontSize: 15, fontWeight: '500', color: T.TEXT, flex: 1 },
  searchIcon: { width: 44, height: 44, borderRadius: 14, borderWidth: 1, borderColor: '#DCE3EB', backgroundColor: T.CARD, alignItems: 'center', justifyContent: 'center' },
  search: { flexDirection: 'row', alignItems: 'center', gap: 8, flexBasis: '100%', flexGrow: 1, backgroundColor: T.CARD, borderRadius: 14, borderWidth: 1, borderColor: T.BLUE, paddingHorizontal: 12, minHeight: 44 },
  searchInput: { flex: 1, minWidth: 0, fontSize: 14, color: T.TEXT, paddingVertical: 10 },
  stat: { paddingHorizontal: 10, paddingVertical: 12, borderRightWidth: 1, borderBottomWidth: 1, borderColor: T.DIVIDER, marginRight: -1, marginBottom: -1 },
  statLabel: { fontSize: 11, fontWeight: '600', color: '#66768A' },
  statValue: { fontSize: 19, fontWeight: '700', color: T.NAVY, letterSpacing: -0.8, marginTop: 4 },
  statNote: { fontSize: 11, color: T.FAINT, marginTop: 2 },
  hero: { backgroundColor: T.NAVY, borderRadius: T.RADIUS.hero, paddingHorizontal: 20, paddingVertical: 18 },
  heroLabel: { fontSize: 10, fontWeight: '700', letterSpacing: 1.2, color: '#C1D2E3' },
  heroValue: { fontSize: 34, fontWeight: '700', letterSpacing: -1.6, color: '#FFFFFF', marginTop: 6 },
  heroNote: { fontSize: 12, color: '#C1D2E3', marginTop: 4 },
  heroPairs: { flexDirection: 'row', gap: 12, marginTop: 16, paddingTop: 12, borderTopWidth: 1, borderTopColor: 'rgba(255,255,255,0.15)' },
  heroPairLabel: { fontSize: 9, fontWeight: '700', letterSpacing: 1, color: '#B9C9D9' },
  heroPairValue: { fontSize: 17, fontWeight: '700', color: '#FFFFFF', marginTop: 3 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingRight: 16 },
  switchCenter: { alignSelf: 'stretch', justifyContent: 'center' },
  rowDivider: { borderTopWidth: 1, borderTopColor: T.DIVIDER },
  rowMain: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: 12, paddingLeft: 16, paddingVertical: 12 },
  rowIcon: { width: 40, height: 40, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  avatar: { width: 40, height: 40, borderRadius: 20, backgroundColor: T.NAVY_SOFT, alignItems: 'center', justifyContent: 'center' },
  avatarText: { fontSize: 12, fontWeight: '700', color: T.NAVY },
  rowTitle: { fontSize: 14, fontWeight: '600', color: T.TEXT },
  rowSub: { fontSize: 12, color: T.MUTED, marginTop: 2 },
  rowValue: { fontSize: 14, fontWeight: '600', color: T.TEXT },
  check: { width: 24, height: 24, borderRadius: 12, borderWidth: 1.5, borderColor: '#C9D3DE', alignItems: 'center', justifyContent: 'center' },
  fieldLabel: { fontSize: 12, fontWeight: '600', color: '#66768A' },
  emptyRow: { padding: 18, fontSize: 13, color: T.MUTED, textAlign: 'center' },
  emptyIcon: { width: 56, height: 56, borderRadius: 20, alignItems: 'center', justifyContent: 'center', marginBottom: 6 },
  input: { borderWidth: 1, borderColor: '#DCE3EB', backgroundColor: T.RAISED, borderRadius: T.RADIUS.control, paddingHorizontal: 12, minHeight: 44, paddingVertical: 10, fontSize: 14, color: T.TEXT },
  select: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  notice: { flexDirection: 'row', alignItems: 'flex-start', gap: 10, borderRadius: 18, paddingHorizontal: 16, paddingVertical: 12 },
});

/** Header back button for tab screens reached from the More menu. */
export function BackButton({ fallback = '/(director)/more' }: { fallback?: string }) {
  return <HeaderButton icon="chevron-left" label="Go back"
    onPress={() => (router.canGoBack() ? router.back() : router.replace(fallback as any))} />;
}
