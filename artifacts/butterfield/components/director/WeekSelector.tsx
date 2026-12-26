import { Feather } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import React, { useState } from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import InlineCalendarPicker from '@/components/InlineCalendarPicker';
import { BLUE, CARD, MUTED, TEXT } from './workforceTheme';
import { Button, IconButton } from './workforceUI';

interface Props {
  weekOffset: number;
  /** YYYY-MM-DD of the Monday and Sunday shown. */
  startKey: string;
  endKey: string;
  /** YYYY-MM-DD highlighted when the calendar opens. */
  selectedKey: string;
  onChangeWeek: (offset: number) => void;
  onPickDate: (dateKey: string) => void;
  onThisWeek: () => void;
}

const fromKey = (key: string) => {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y, m - 1, d);
};
const toKey = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const short = (d: Date) => d.toLocaleDateString('en-AU', { day: 'numeric', month: 'short' });

export function WeekSelector({ weekOffset, startKey, endKey, selectedKey, onChangeWeek, onPickDate, onThisWeek }: Props) {
  const [open, setOpen] = useState(false);
  const start = fromKey(startKey);
  const end = fromKey(endKey);
  const year = end.getFullYear() === new Date().getFullYear() ? '' : ` ${end.getFullYear()}`;
  const weeks = Math.abs(weekOffset);
  const context = weekOffset === 0 ? 'Current week' : `${weeks} week${weeks === 1 ? '' : 's'} ${weekOffset > 0 ? 'ahead' : 'ago'}`;
  const step = (by: number) => { onChangeWeek(weekOffset + by); Haptics.selectionAsync(); };

  return (
    <View style={s.bar}>
      <IconButton icon="chevron-left" label="Previous week" onPress={() => step(-1)} />
      <Pressable accessibilityRole="button" accessibilityLabel="Choose a date" style={s.center}
        onPress={() => { setOpen(true); Haptics.selectionAsync(); }}>
        <View style={s.labelRow}>
          <Text style={s.label} numberOfLines={1}>{short(start)} – {short(end)}{year}</Text>
          <Feather name="chevron-down" size={15} color={MUTED} />
        </View>
        <Text style={[s.context, weekOffset === 0 && { color: BLUE }]}>{context}</Text>
      </Pressable>
      <IconButton icon="chevron-right" label="Next week" onPress={() => step(1)} />

      <Modal visible={open} transparent animationType="fade" onRequestClose={() => setOpen(false)}>
        <View style={s.overlay}>
          <Pressable style={StyleSheet.absoluteFill} accessibilityLabel="Close calendar" onPress={() => setOpen(false)} />
          {open && (
            <View style={s.sheet}>
              <Text style={s.title}>Choose a date</Text>
              <InlineCalendarPicker
                selectedDate={fromKey(selectedKey)}
                accentColor={BLUE}
                onSelectDate={date => { setOpen(false); onPickDate(toKey(date)); Haptics.selectionAsync(); }}
              />
              <View style={{ flexDirection: 'row', gap: 8 }}>
                <Button variant="soft" label="This week" style={{ flex: 1 }} onPress={() => { setOpen(false); onThisWeek(); }} />
                <Button variant="plain" label="Cancel" style={{ flex: 1 }} onPress={() => setOpen(false)} />
              </View>
            </View>
          )}
        </View>
      </Modal>
    </View>
  );
}

const s = StyleSheet.create({
  bar:      { flexDirection: 'row', alignItems: 'center', gap: 8, padding: 8, backgroundColor: CARD, borderRadius: 16 },
  center:   { flex: 1, alignItems: 'center' },
  labelRow: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  label:    { fontSize: 15, fontWeight: '800', color: TEXT },
  context:  { fontSize: 12, fontWeight: '600', color: MUTED, marginTop: 1 },
  overlay:  { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 20, backgroundColor: 'rgba(16,37,63,0.45)' },
  sheet:    { width: '100%', maxWidth: 380, backgroundColor: CARD, borderRadius: 22, padding: 16, gap: 12 },
  title:    { fontSize: 17, fontWeight: '800', color: TEXT },
});
