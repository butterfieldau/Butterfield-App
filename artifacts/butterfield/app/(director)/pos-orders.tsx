import { Feather } from '@expo/vector-icons';
import DateTimePicker, { type DateTimePickerEvent } from '@react-native-community/datetimepicker';
import { useFocusEffect } from 'expo-router';
import React, { useCallback, useMemo, useState } from 'react';
import {
  FlatList,
  Modal,
  Platform,
  Pressable,
  RefreshControl,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import type { PosTransaction } from '@/lib/api';
import InlineCalendarPicker from '@/components/InlineCalendarPicker';
import { DirectorStandaloneScreen } from '@/components/DirectorStandaloneScreen';
import PosTransactionCard from '@/components/director/PosTransactionCard';
import { Empty, ErrorState, Loading, Notice, Stats } from '@/components/director/kit';
import * as T from '@/components/director/kit/theme';


// ── Sydney-aware date helpers ─────────────────────────────────────────────────

/** Returns YYYY-MM-DD string for a Date in Australia/Sydney timezone. */
function sydneyDateStr(d: Date = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Australia/Sydney' }).format(d);
}

/** Shift a YYYY-MM-DD string by N days (handles DST correctly via noon UTC). */
function shiftDate(dateStr: string, days: number): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  const date = new Date(Date.UTC(y, m - 1, d, 2, 0, 0)); // 02:00 UTC is always "that day" in Sydney
  date.setUTCDate(date.getUTCDate() + days);
  return sydneyDateStr(date);
}

/** Parse a YYYY-MM-DD string to a JS Date at midnight Sydney time (for DateTimePicker value). */
function dateStrToLocal(dateStr: string): Date {
  const [y, m, d] = dateStr.split('-').map(Number);
  return new Date(y, m - 1, d, 12, 0, 0); // noon device-local — DateTimePicker just needs the calendar date
}

function formatDayLabel(dateStr: string): string {
  const today = sydneyDateStr();
  const yesterday = shiftDate(today, -1);
  if (dateStr === today) return 'Today';
  if (dateStr === yesterday) return 'Yesterday';
  const [y, m, d] = dateStr.split('-').map(Number);
  const date = new Date(Date.UTC(y, m - 1, d, 2, 0, 0));
  return date.toLocaleDateString('en-AU', {
    timeZone: 'Australia/Sydney',
    weekday: 'short', day: 'numeric', month: 'short', year: 'numeric',
  });
}

function fmtCents(cents: number): string {
  return `$${(cents / 100).toFixed(2)}`;
}

// ── Screen ────────────────────────────────────────────────────────────────────

export default function PosOrdersScreen() {
  const insets = useSafeAreaInsets();
  const qc = useQueryClient();
  const [refreshing, setRefreshing] = useState(false);
  const [selectedDate, setSelectedDate] = useState<string>(sydneyDateStr());
  const [showPicker, setShowPicker] = useState(false);

  const todayStr = sydneyDateStr();
  const isToday = selectedDate === todayStr;

  const { data, isLoading, error } = useQuery({
    queryKey: ['director-pos-orders', selectedDate],
    queryFn: () => api.director.posOrders({ date: selectedDate }),
    staleTime: 30_000,
  });

  useFocusEffect(useCallback(() => {
    qc.invalidateQueries({ queryKey: ['director-pos-orders', selectedDate] });
  }, [qc, selectedDate]));

  const transactions: PosTransaction[] = useMemo(
    () => data?.data ?? [],
    [data],
  );

  const dailyRevenue = useMemo(
    () => transactions
      .filter(tx => tx.status !== 'cancelled' && tx.status !== 'voided' && tx.status !== 'refunded')
      .reduce((sum, tx) => sum + tx.totalCents, 0),
    [transactions],
  );

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    await qc.invalidateQueries({ queryKey: ['director-pos-orders', selectedDate] });
    setRefreshing(false);
  }, [qc, selectedDate]);

  function goBack() {
    setSelectedDate(prev => shiftDate(prev, -1));
  }

  function goForward() {
    if (!isToday) setSelectedDate(prev => shiftDate(prev, 1));
  }

  function onPickerChange(event: DateTimePickerEvent, date?: Date) {
    if (Platform.OS === 'android') setShowPicker(false);
    if (event.type === 'set' && date) {
      setSelectedDate(sydneyDateStr(date));
    }
    if (event.type === 'dismissed') setShowPicker(false);
  }

  return (
    <DirectorStandaloneScreen title="POS Transactions" subtitle="Terminal sales history — read only">
      {/* Day navigation strip */}
      <View style={s.dayNav}>
        <Pressable onPress={goBack} style={s.dayArrow} hitSlop={12}>
          <Feather name="chevron-left" size={22} color={T.NAVY} />
        </Pressable>

        <Pressable style={s.dayLabelWrap} onPress={() => setShowPicker(true)}>
          <Feather name="calendar" size={13} color={T.MUTED} style={{ marginRight: 5 }} />
          <Text style={s.dayLabel}>{formatDayLabel(selectedDate)}</Text>
          <Feather name="chevron-down" size={13} color={T.MUTED} style={{ marginLeft: 4 }} />
        </Pressable>

        <Pressable
          onPress={goForward}
          style={[s.dayArrow, isToday && s.dayArrowDisabled]}
          disabled={isToday}
          hitSlop={12}
        >
          <Feather name="chevron-right" size={22} color={isToday ? T.BORDER : T.TEXT} />
        </Pressable>
      </View>

      {/* Native date picker — iOS inline / Android modal */}
      {showPicker && Platform.OS === 'ios' && (
        <Modal
          transparent
          animationType="slide"
          onRequestClose={() => setShowPicker(false)}
        >
          <Pressable style={s.pickerOverlay} onPress={() => setShowPicker(false)}>
            <View style={s.pickerSheet}>
              <View style={s.pickerHeader}>
                <Text style={s.pickerTitle}>Select Date</Text>
                <Pressable onPress={() => setShowPicker(false)}>
                  <Text style={s.pickerDone}>Done</Text>
                </Pressable>
              </View>
              <InlineCalendarPicker
                selectedDate={dateStrToLocal(selectedDate)}
                onSelectDate={d => {
                  setSelectedDate(sydneyDateStr(d));
                  setShowPicker(false);
                }}
                accentColor={T.BLUE}
                maxDate={dateStrToLocal(todayStr)}
              />
            </View>
          </Pressable>
        </Modal>
      )}
      {showPicker && Platform.OS === 'android' && (
        <DateTimePicker
          value={dateStrToLocal(selectedDate)}
          mode="date"
          display="default"
          maximumDate={dateStrToLocal(todayStr)}
          onChange={onPickerChange}
        />
      )}

      {/* Info banner */}
      <View style={{ paddingHorizontal: 18, paddingBottom: 10 }}>
        <Notice tone="blue" icon="info" text="POS transactions are managed from the POS terminal. Status updates and refunds must be processed there." />
      </View>

      {isLoading && !refreshing ? (
        <Loading />
      ) : error ? (
        <ErrorState message="Failed to load POS transactions" onRetry={onRefresh} />
      ) : transactions.length === 0 ? (
        <Empty icon="monitor" title={isToday ? 'No POS transactions yet today' : 'No transactions on this day'}
          text={isToday ? 'Transactions processed at the terminal will appear here.' : 'Use the arrows or tap the date to navigate to another day.'} />
      ) : (
        <FlatList
          data={transactions}
          keyExtractor={(item) => item.id}
          renderItem={({ item }) => <PosTransactionCard tx={item} />}
          contentContainerStyle={{ padding: 16, paddingBottom: insets.bottom + 32 }}
          showsVerticalScrollIndicator={false}
          refreshControl={
            <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={T.BLUE} />
          }
          ListHeaderComponent={
            <View style={{ gap: 12 }}>
              <Stats items={[{ label: 'Sales', value: fmtCents(dailyRevenue) }, { label: 'Transactions', value: transactions.length }]} />
            </View>
          }
        />
      )}
    </DirectorStandaloneScreen>
  );
}

// ── Styles ────────────────────────────────────────────────────────────────────

const s = StyleSheet.create({
  dayNav: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: T.CARD,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: T.BORDER,
    paddingHorizontal: 8,
    paddingVertical: 10,
  },
  dayArrow:         { padding: 6 },
  dayArrowDisabled: { opacity: 0.35 },
  dayLabelWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
    justifyContent: 'center',
    paddingVertical: 4,
    paddingHorizontal: 8,
  },
  dayLabel: {
    fontSize: 15,
    fontWeight: '600',
    color: T.TEXT,
  },

  pickerOverlay: {
    flex: 1,
    backgroundColor: `${T.NAVY}80`,
    justifyContent: 'flex-end',
  },
  pickerSheet: {
    backgroundColor: T.CARD,
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    paddingBottom: 32,
  },
  pickerHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingVertical: 14,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: T.BORDER,
  },
  pickerTitle: { fontSize: 16, fontWeight: '600', color: T.TEXT },
  pickerDone:  { fontSize: 16, fontWeight: '600', color: T.BLUE },
});
