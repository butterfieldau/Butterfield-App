import * as Haptics from 'expo-haptics';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View, type ViewStyle } from 'react-native';
import { formatTime12, parseTimeInput } from '@/lib/timeInput';
import { BG, BLUE, BLUE_SOFT, BORDER, CARD, MUTED, RED, TEXT } from './workforceTheme';
import { Button } from './workforceUI';

const ROW = 36;
const HOURS = ['12', '1', '2', '3', '4', '5', '6', '7', '8', '9', '10', '11'];
const MINUTES = Array.from({ length: 60 }, (_, i) => String(i).padStart(2, '0'));
const PERIODS = ['am', 'pm'];
// CSS snapping for the web; native uses snapToInterval.
const webSnap = (style: object) => (Platform.OS === 'web' ? (style as ViewStyle) : null);

function Wheel({ label, items, index, onChange }: {
  label: string; items: string[]; index: number; onChange: (index: number) => void;
}) {
  const ref = useRef<ScrollView>(null);
  const settled = useRef(index);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const jump = useCallback((i: number) => ref.current?.scrollTo({ y: i * ROW, animated: false }), []);

  useEffect(() => {
    if (settled.current === index) return;
    settled.current = index;
    jump(index);
  }, [index, jump]);
  useEffect(() => () => { if (timer.current) clearTimeout(timer.current); }, []);

  const select = (i: number) => {
    if (i === settled.current) return;
    settled.current = i;
    onChange(i);
    Haptics.selectionAsync();
  };

  return (
    <ScrollView
      ref={ref}
      accessibilityLabel={label}
      style={[{ height: ROW * 5, flex: 1 }, webSnap({ scrollSnapType: 'y mandatory' })]}
      contentContainerStyle={{ paddingVertical: ROW * 2 }}
      showsVerticalScrollIndicator={false}
      nestedScrollEnabled
      snapToInterval={ROW}
      decelerationRate="fast"
      scrollEventThrottle={16}
      onContentSizeChange={() => jump(settled.current)}
      onScroll={event => {
        const y = event.nativeEvent.contentOffset.y;
        if (timer.current) clearTimeout(timer.current);
        timer.current = setTimeout(() => select(Math.max(0, Math.min(items.length - 1, Math.round(y / ROW)))), 120);
      }}
    >
      {items.map((item, i) => (
        <Pressable key={item} accessibilityRole="button" accessibilityLabel={`${label} ${item}`}
          onPress={() => { jump(i); select(i); }} style={[s.wheelRow, webSnap({ scrollSnapAlign: 'center' })]}>
          <Text style={[s.wheelText, i === index && s.wheelTextActive]}>{item}</Text>
        </Pressable>
      ))}
    </ScrollView>
  );
}

function Wheels({ value, onChange }: { value: string; onChange: (hhmm: string) => void }) {
  const [hour = 0, minute = 0] = value.split(':').map(Number);
  // Keep the latest value, as the three wheels can settle close together.
  const latest = useRef({ hour, minute });
  latest.current = { hour, minute };
  const set = (next: Partial<{ hour: number; minute: number }>) => {
    latest.current = { ...latest.current, ...next };
    onChange(`${String(latest.current.hour).padStart(2, '0')}:${String(latest.current.minute).padStart(2, '0')}`);
  };
  return (
    <View style={s.wheels}>
      <View pointerEvents="none" style={s.band} />
      <Wheel label="Hour" items={HOURS} index={hour % 12} onChange={i => set({ hour: i + (latest.current.hour >= 12 ? 12 : 0) })} />
      <Wheel label="Minute" items={MINUTES} index={minute} onChange={i => set({ minute: i })} />
      <Wheel label="AM or PM" items={PERIODS} index={hour >= 12 ? 1 : 0} onChange={i => set({ hour: (latest.current.hour % 12) + i * 12 })} />
    </View>
  );
}

function TimeBox({ label, value, active, onActivate, onChange, onInvalid }: {
  label: string; value: string; active: boolean;
  onActivate: () => void; onChange: (hhmm: string) => void; onInvalid: (invalid: boolean) => void;
}) {
  const [draft, setDraft] = useState<string | null>(null);
  const base = useRef(value);
  const invalid = !!draft && !parseTimeInput(draft, base.current);
  useEffect(() => { onInvalid(invalid); }, [invalid, onInvalid]);
  return (
    <View style={[s.box, active && s.boxActive, invalid && { borderColor: RED }]}>
      <Text style={s.boxLabel}>{label}</Text>
      <TextInput
        accessibilityLabel={`${label} time`}
        value={draft ?? formatTime12(value)}
        onFocus={() => { base.current = value; onActivate(); }}
        onBlur={() => setDraft(null)}
        onChangeText={text => {
          setDraft(text);
          const parsed = parseTimeInput(text, base.current);
          if (parsed) onChange(parsed);
        }}
        selectTextOnFocus
        keyboardType={Platform.OS === 'ios' ? 'numbers-and-punctuation' : 'default'}
        returnKeyType="done"
        autoCorrect={false}
        autoCapitalize="none"
        maxLength={9}
        style={s.input}
      />
    </View>
  );
}

/** Start and finish times: type into a box, or scroll the wheels for the highlighted one. */
export function ShiftTimes({ start, end, onStart, onEnd, onInvalid }: {
  start: string; end: string;
  onStart: (hhmm: string) => void; onEnd: (hhmm: string) => void;
  onInvalid: (invalid: boolean) => void;
}) {
  const [active, setActive] = useState<'start' | 'end'>('start');
  const [bad, setBad] = useState({ start: false, end: false });
  const startInvalid = useCallback((v: boolean) => setBad(b => (b.start === v ? b : { ...b, start: v })), []);
  const endInvalid = useCallback((v: boolean) => setBad(b => (b.end === v ? b : { ...b, end: v })), []);
  useEffect(() => { onInvalid(bad.start || bad.end); }, [bad, onInvalid]);
  return (
    <View style={{ gap: 10 }}>
      <View style={{ flexDirection: 'row', gap: 10 }}>
        <TimeBox label="Start" value={start} active={active === 'start'} onActivate={() => setActive('start')} onChange={onStart} onInvalid={startInvalid} />
        <TimeBox label="Finish" value={end} active={active === 'end'} onActivate={() => setActive('end')} onChange={onEnd} onInvalid={endInvalid} />
      </View>
      {(bad.start || bad.end) && <Text style={s.error}>Enter a time like 7:30 am or 1430.</Text>}
      {/* Separate wheels per box, so switching never carries a scroll position across. */}
      <Wheels key={active} value={active === 'start' ? start : end} onChange={active === 'start' ? onStart : onEnd} />
    </View>
  );
}

/** The same entry as a pop-up, for editing one time (used by Bulk add). */
export function TimeSheet({ visible, initialHHMM, title = 'Select time', onConfirm, onClose }: {
  visible: boolean; initialHHMM: string; title?: string;
  onConfirm: (hhmm: string) => void; onClose: () => void;
}) {
  if (!visible) return null;
  return <TimeSheetBody initialHHMM={initialHHMM} title={title} onConfirm={onConfirm} onClose={onClose} />;
}

function TimeSheetBody({ initialHHMM, title, onConfirm, onClose }: {
  initialHHMM: string; title: string; onConfirm: (hhmm: string) => void; onClose: () => void;
}) {
  const [value, setValue] = useState(initialHHMM);
  const [invalid, setInvalid] = useState(false);
  return (
    <View style={[StyleSheet.absoluteFill, s.overlay]}>
      <Pressable style={StyleSheet.absoluteFill} accessibilityLabel="Close time picker" onPress={onClose} />
      <View style={s.sheet}>
        <Text style={s.sheetTitle}>{title}</Text>
        <View style={{ flexDirection: 'row' }}>
          <TimeBox label="Time" value={value} active onActivate={() => {}} onChange={setValue} onInvalid={setInvalid} />
        </View>
        <Wheels value={value} onChange={setValue} />
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <Button variant="soft" label="Cancel" style={{ flex: 1 }} onPress={onClose} />
          <Button label="Done" style={{ flex: 1 }} disabled={invalid} onPress={() => { onConfirm(value); onClose(); }} />
        </View>
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  box:             { flexGrow: 1, flexBasis: 0, minWidth: 0, backgroundColor: BG, borderRadius: 14, borderWidth: 2, borderColor: BG, paddingHorizontal: 12, paddingVertical: 8 },
  boxActive:       { borderColor: BLUE, backgroundColor: BLUE_SOFT },
  boxLabel:        { fontSize: 12, fontWeight: '600', color: MUTED },
  input:           { fontSize: 22, fontWeight: '800', color: TEXT, padding: 0, width: '100%' },
  error:           { fontSize: 12, fontWeight: '600', color: RED },
  wheels:          { flexDirection: 'row', borderTopWidth: 1, borderTopColor: BORDER },
  band:            { position: 'absolute', left: 0, right: 0, top: ROW * 2 + 1, height: ROW, borderRadius: 10, backgroundColor: BG },
  wheelRow:        { height: ROW, alignItems: 'center', justifyContent: 'center' },
  wheelText:       { fontSize: 17, color: MUTED },
  wheelTextActive: { fontSize: 20, fontWeight: '800', color: TEXT },
  overlay:         { zIndex: 100, alignItems: 'center', justifyContent: 'center', padding: 20, backgroundColor: 'rgba(16,37,63,0.45)' },
  sheet:           { width: '100%', maxWidth: 340, backgroundColor: CARD, borderRadius: 22, padding: 16, gap: 12 },
  sheetTitle:      { fontSize: 17, fontWeight: '800', color: TEXT },
});
