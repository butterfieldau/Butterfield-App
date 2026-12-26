import { Feather } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import React, { useMemo, useState } from 'react';
import { Modal, Pressable, ScrollView, Text, View } from 'react-native';
import InlineCalendarPicker from '@/components/InlineCalendarPicker';
import { toYMD } from './reportHelpers';
import { Dropdown, Toolbar } from './kit';
import { BLUE, BG, CARD, BORDER, TEXT, MUTED } from './kit/theme';

export type RangePreset = 'today' | 'week' | 'month' | 'custom';
export interface DateRange { from: string; to: string }

export function getPresetRange(preset: RangePreset): DateRange {
  const today = new Date();
  const ymd = toYMD;
  switch (preset) {
    case 'today':
      return { from: ymd(today), to: ymd(today) };
    case 'week': {
      const d = new Date(today); d.setDate(d.getDate() - 6);
      return { from: ymd(d), to: ymd(today) };
    }
    case 'month': {
      const d = new Date(today.getFullYear(), today.getMonth(), 1);
      return { from: ymd(d), to: ymd(today) };
    }
    default:
      return { from: ymd(today), to: ymd(today) };
  }
}

interface DateRangePickerProps {
  preset: RangePreset;
  range: DateRange;
  onPreset: (p: RangePreset) => void;
  onCustomChange: (r: DateRange) => void;
  /** Extra filters shown beside the period dropdown. */
  children?: React.ReactNode;
}

export default function ReportDateRangePicker({ preset, range, onPreset, onCustomChange, children }: DateRangePickerProps) {
  const [showFromCal, setShowFromCal] = useState(false);
  const [showToCal,   setShowToCal]   = useState(false);

  const PRESETS: { key: RangePreset; label: string }[] = [
    { key: 'today', label: 'Today' },
    { key: 'week',  label: '7 Days' },
    { key: 'month', label: 'Month' },
    { key: 'custom',label: 'Custom' },
  ];

  const today    = useMemo(() => { const d = new Date(); d.setHours(0,0,0,0); return d; }, []);
  const fromDate = useMemo(() => range.from ? new Date(range.from + 'T12:00:00') : null, [range.from]);
  const toDate   = useMemo(() => range.to   ? new Date(range.to   + 'T12:00:00') : null, [range.to]);

  function toISO(d: Date): string {
    return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
  }
  function fmtLabel(iso: string): string {
    const [y, m, d] = iso.split('-');
    return `${d}/${m}/${y}`;
  }

  return (
    <View style={{ gap: 10 }}>
      <Toolbar>
        <Dropdown label="Period" items={PRESETS} value={preset} onChange={key => { Haptics.selectionAsync(); onPreset(key); }} />
        {children}
      </Toolbar>

      {preset === 'custom' && (
        <>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <Pressable style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: BG, borderRadius: 13, paddingHorizontal: 10, paddingVertical: 9, borderWidth: 1, borderColor: BORDER }} onPress={() => { Haptics.selectionAsync(); setShowFromCal(true); }}>
              <Feather name="calendar" size={13} color={BLUE} />
              <Text style={{ flex: 1, fontSize: 13, fontWeight: '500', color: range.from ? TEXT : MUTED }}>
                {range.from ? fmtLabel(range.from) : 'From date'}
              </Text>
            </Pressable>
            <Text style={{ fontSize: 14, color: MUTED, fontWeight: '600' }}>→</Text>
            <Pressable style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: BG, borderRadius: 13, paddingHorizontal: 10, paddingVertical: 9, borderWidth: 1, borderColor: BORDER }} onPress={() => { Haptics.selectionAsync(); setShowToCal(true); }}>
              <Feather name="calendar" size={13} color={BLUE} />
              <Text style={{ flex: 1, fontSize: 13, fontWeight: '500', color: range.to ? TEXT : MUTED }}>
                {range.to ? fmtLabel(range.to) : 'To date'}
              </Text>
            </Pressable>
          </View>

          <Modal visible={showFromCal} animationType="slide" presentationStyle="pageSheet" onRequestClose={() => setShowFromCal(false)}>
            <View style={{ flex: 1, backgroundColor: BG }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', padding: 16, borderBottomWidth: 1, borderBottomColor: BORDER, backgroundColor: CARD }}>
                <Pressable onPress={() => setShowFromCal(false)} style={{ width: 36, height: 36, borderRadius: 18, backgroundColor: BG, alignItems: 'center', justifyContent: 'center' }}>
                  <Feather name="x" size={20} color={TEXT} />
                </Pressable>
                <Text style={{ flex: 1, textAlign: 'center', fontSize: 17, fontWeight: '700', color: TEXT }}>Start Date</Text>
                <View style={{ width: 36 }} />
              </View>
              <ScrollView contentContainerStyle={{ padding: 20 }} showsVerticalScrollIndicator={false}>
                <InlineCalendarPicker
                  selectedDate={fromDate}
                  onSelectDate={d => { onCustomChange({ ...range, from: toISO(d) }); setShowFromCal(false); Haptics.selectionAsync(); }}
                  accentColor={BLUE}
                  maxDate={today}
                />
              </ScrollView>
            </View>
          </Modal>

          <Modal visible={showToCal} animationType="slide" presentationStyle="pageSheet" onRequestClose={() => setShowToCal(false)}>
            <View style={{ flex: 1, backgroundColor: BG }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', padding: 16, borderBottomWidth: 1, borderBottomColor: BORDER, backgroundColor: CARD }}>
                <Pressable onPress={() => setShowToCal(false)} style={{ width: 36, height: 36, borderRadius: 18, backgroundColor: BG, alignItems: 'center', justifyContent: 'center' }}>
                  <Feather name="x" size={20} color={TEXT} />
                </Pressable>
                <Text style={{ flex: 1, textAlign: 'center', fontSize: 17, fontWeight: '700', color: TEXT }}>End Date</Text>
                <View style={{ width: 36 }} />
              </View>
              <ScrollView contentContainerStyle={{ padding: 20 }} showsVerticalScrollIndicator={false}>
                <InlineCalendarPicker
                  selectedDate={toDate}
                  onSelectDate={d => { onCustomChange({ ...range, to: toISO(d) }); setShowToCal(false); Haptics.selectionAsync(); }}
                  accentColor={BLUE}
                  maxDate={today}
                />
              </ScrollView>
            </View>
          </Modal>
        </>
      )}
    </View>
  );
}
