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
import { Badge, Card, Empty, ErrorState, Hero, Loading, Notice, Stats } from '@/components/director/kit';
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

function fmtTime(iso: string): string {
  try {
    return new Intl.DateTimeFormat('en-AU', {
      timeZone: 'Australia/Sydney',
      hour: 'numeric',
      minute: '2-digit',
      hour12: true,
    }).format(new Date(iso));
  } catch { return ''; }
}

function fmtCents(cents: number): string {
  return `$${(cents / 100).toFixed(2)}`;
}

function getPaymentLabel(tx: PosTransaction): { label: string; tone: 'blue' | 'green' | 'amber' } {
  if (tx.splitPayments && Array.isArray(tx.splitPayments) && tx.splitPayments.length > 1) {
    return { label: 'Split', tone: 'blue' };
  }
  const pm = (tx.paymentMethod ?? 'eftpos').toLowerCase();
  return { label: pm.toUpperCase(), tone: pm === 'cash' ? 'green' : pm === 'other' ? 'amber' : 'blue' };
}

function summariseItems(items: any[]): string {
  if (!items || items.length === 0) return 'No items';
  const names = items.map((i: any) => {
    const qty = i.quantity ?? i.qty ?? 1;
    const name = i.name ?? i.productName ?? 'Item';
    return qty > 1 ? `${qty}× ${name}` : name;
  });
  if (names.length <= 3) return names.join(', ');
  return names.slice(0, 2).join(', ') + ` & ${names.length - 2} more`;
}

// ── Card component ────────────────────────────────────────────────────────────

function PosCard({ tx }: { tx: PosTransaction }) {
  const statusTone = tx.status === 'completed' ? 'green' : ['refunded', 'voided', 'cancelled'].includes(tx.status) ? 'red' : 'blue';
  const payMethod = getPaymentLabel(tx);
  const hasExtras = tx.tipCents > 0 || tx.surchargeCents > 0 || tx.discountCents > 0;

  return (
    <Card style={{ padding: 14, gap: 8 }}>
      <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 12 }}>
        <View style={{ flex: 1, gap: 2 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <Text style={{ fontSize: 15, fontWeight: '700', color: T.NAVY }}>{tx.orderNumber ?? tx.id.slice(0, 8).toUpperCase()}</Text>
            <Badge label={tx.status.charAt(0).toUpperCase() + tx.status.slice(1)} tone={statusTone} />
          </View>
          <Text style={{ fontSize: 12, color: T.MUTED }}>{fmtTime(tx.createdAt)}</Text>
        </View>
        <View style={{ alignItems: 'flex-end', gap: 4 }}>
          <Text style={{ fontSize: 17, fontWeight: '700', color: T.NAVY }}>{fmtCents(tx.totalCents)}</Text>
          <Badge label={payMethod.label} tone={payMethod.tone} />
        </View>
      </View>

      <View style={{ height: 1, backgroundColor: T.DIVIDER }} />

      <Text style={{ fontSize: 13, color: T.MUTED, lineHeight: 18 }} numberOfLines={2}>
        {summariseItems(tx.items)}
      </Text>

      {Array.isArray(tx.splitPayments) && tx.splitPayments.length > 0 && (
        <Text style={{ fontSize: 11, color: T.BLUE, fontWeight: '600' }}>
          {tx.splitPayments.map((sp: any) => `${sp?.method === 'cash' ? 'Cash' : sp?.method === 'other' ? 'Other' : 'EFTPOS'} ${fmtCents(Number(sp?.amountCents ?? 0))}`).join(' · ')}
        </Text>
      )}

      {hasExtras && (
        <View style={{ flexDirection: 'row', gap: 10, flexWrap: 'wrap' }}>
          {tx.discountCents > 0 && (
            <Text style={{ fontSize: 12, color: T.GREEN }}>−{fmtCents(tx.discountCents)} disc</Text>
          )}
          {tx.surchargeCents > 0 && (
            <Text style={{ fontSize: 12, color: T.MUTED }}>+{fmtCents(tx.surchargeCents)} surcharge</Text>
          )}
          {tx.tipCents > 0 && (
            <Text style={{ fontSize: 12, color: T.AMBER }}>+{fmtCents(tx.tipCents)} tip</Text>
          )}
        </View>
      )}

      {tx.operatorName || tx.notes ? (
        <View style={{ gap: 4 }}>
          {tx.operatorName ? (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
              <Feather name="user" size={11} color={T.MUTED} />
              <Text style={{ fontSize: 12, color: T.MUTED }}>{tx.operatorName}</Text>
            </View>
          ) : null}
          {tx.notes ? (
            <Text style={{ fontSize: 12, color: T.MUTED, fontStyle: 'italic' }} numberOfLines={1}>"{tx.notes}"</Text>
          ) : null}
        </View>
      ) : null}
    </Card>
  );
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
          renderItem={({ item }) => <PosCard tx={item} />}
          contentContainerStyle={{ padding: 16, gap: 10, paddingBottom: insets.bottom + 32 }}
          showsVerticalScrollIndicator={false}
          refreshControl={
            <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={T.BLUE} />
          }
          ListHeaderComponent={
            <View style={{ gap: 12 }}>
              <Hero label="Sales" value={fmtCents(dailyRevenue)} note={formatDayLabel(selectedDate)} />
              <Stats items={[{ label: 'Transactions', value: transactions.length }]} />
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
