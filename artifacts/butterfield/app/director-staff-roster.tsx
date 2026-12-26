import * as Haptics from 'expo-haptics';
import React, { useState } from 'react';
import {
  ActivityIndicator, Alert, RefreshControl, ScrollView, StyleSheet, Text, View,
} from 'react-native';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api, type RosterShift } from '@/lib/api';
import { DirectorStandaloneScreen } from '@/components/DirectorStandaloneScreen';
import { useRefreshControl } from '@/hooks/useRefreshControl';
import { Badge, Button, Card, Empty, Row, Stats, Touch } from '@/components/director/kit';
import * as T from '@/components/director/kit/theme';

const ROLE_TONES: Record<string, T.Tone> = {
  crew: 'blue', supervisor: 'amber', manager: 'navy', trainer: 'green',
};

function toMonday(d: Date): Date {
  const day = d.getDay();
  const diff = day === 0 ? -6 : 1 - day;
  const m = new Date(d);
  m.setDate(m.getDate() + diff);
  return m;
}

function addDays(d: Date, n: number): Date {
  const r = new Date(d);
  r.setDate(r.getDate() + n);
  return r;
}

function toYMD(d: Date) {
  return d.toISOString().slice(0, 10);
}

function fmtDateLong(ymd: string) {
  const d = new Date(ymd + 'T12:00:00');
  return d.toLocaleDateString('en-AU', { weekday: 'short', day: '2-digit', month: 'short', year: 'numeric' });
}

function fmtTime12(hhmm: string) {
  const [hStr, mStr] = hhmm.split(':');
  let h = parseInt(hStr ?? '0', 10);
  const m = mStr ?? '00';
  const ampm = h >= 12 ? 'pm' : 'am';
  if (h > 12) h -= 12;
  if (h === 0) h = 12;
  return `${h}:${m}${ampm}`;
}

function calcHours(start: string, end: string): number {
  const [sh, sm] = start.split(':').map(Number);
  const [eh, em] = end.split(':').map(Number);
  return ((eh! * 60 + em!) - (sh! * 60 + sm!)) / 60;
}

function ShiftCard({ shift, onConfirm, confirming }: { shift: RosterShift; onConfirm?: () => void; confirming?: boolean }) {
  const hrs = calcHours(shift.startTime, shift.endTime);
  const today = toYMD(new Date());
  const isToday = shift.date === today;
  const isPast  = shift.date < today;
  const canConfirm = !isPast && !shift.isConfirmed;

  return (
    <Card style={{ padding: 14, gap: 9, opacity: isPast ? 0.6 : 1 }}>
      <Row title={isToday ? 'Today' : fmtDateLong(shift.date)}
        subtitle={`${fmtTime12(shift.startTime)} – ${fmtTime12(shift.endTime)} · ${hrs.toFixed(1)}h`}
        icon="calendar" tone={ROLE_TONES[shift.role] ?? 'blue'}
        badge={isToday ? { label: 'Today', tone: 'blue' } : undefined}
        right={<Badge label={shift.role} tone={ROLE_TONES[shift.role] ?? 'blue'} />} />
      {shift.isConfirmed ? <Badge label="Confirmed" tone="green" /> : !isPast ? <Badge label="Pending confirmation" tone="amber" /> : null}
      {shift.notes ? <Text style={{ fontSize: 12, color: T.MUTED, fontStyle: 'italic' }}>{shift.notes}</Text> : null}
      {canConfirm && onConfirm ? <Button title={confirming ? 'Confirming…' : 'Confirm shift'} icon="check"
        onPress={onConfirm} loading={confirming} disabled={confirming} /> : null}
    </Card>
  );
}

export default function DirectorStaffRosterScreen() {
  const qc = useQueryClient();
  const [weekStart, setWeekStart] = useState(() => toYMD(toMonday(new Date())));
  const [confirmingId, setConfirmingId] = useState<string | null>(null);

  const { data, isLoading, refetch } = useQuery({
    queryKey: ['staff-roster-mine', weekStart],
    queryFn: () => api.staff.rosterMine({ weekStart }),
    staleTime: 30_000,
  });
  const { refreshing, onRefresh } = useRefreshControl(refetch);

  const confirmMut = useMutation({
    mutationFn: (id: string) => api.staff.rosterConfirm(id),
    onMutate: (id) => setConfirmingId(id),
    onSettled: () => setConfirmingId(null),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['staff-roster-mine'] });
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    },
    onError: (e: any) => Alert.alert('Error', e?.message ?? 'Could not confirm shift'),
  });

  const shifts = data?.data ?? [];

  const prevWeek = () => setWeekStart(toYMD(addDays(new Date(weekStart + 'T12:00:00'), -7)));
  const nextWeek = () => setWeekStart(toYMD(addDays(new Date(weekStart + 'T12:00:00'), 7)));

  const weekLabel = (() => {
    const end = addDays(new Date(weekStart + 'T12:00:00'), 6);
    const s = new Date(weekStart + 'T12:00:00');
    return `${s.toLocaleDateString('en-AU', { day: '2-digit', month: 'short' })} – ${end.toLocaleDateString('en-AU', { day: '2-digit', month: 'short', year: 'numeric' })}`;
  })();

  const totalHours = shifts.reduce((acc, s) => acc + calcHours(s.startTime, s.endTime), 0);

  const today = toYMD(new Date());
  const upcomingShifts = shifts.filter(s => s.date >= today);
  const nextShift = upcomingShifts[0];

  return (
    <DirectorStandaloneScreen title="My Roster" subtitle={`${shifts.length} shift${shifts.length !== 1 ? 's' : ''} this week`}>

      {/* Next shift banner */}
      {nextShift && (
        <View style={{ paddingHorizontal: 18, paddingTop: 12 }}>
          <Card style={{ padding: 16 }}>
            <Row title="Next shift" subtitle={`${nextShift.date === today ? 'Today' : fmtDateLong(nextShift.date)} · ${fmtTime12(nextShift.startTime)} – ${fmtTime12(nextShift.endTime)} (${calcHours(nextShift.startTime, nextShift.endTime).toFixed(1)}h)`}
              icon="calendar" tone={ROLE_TONES[nextShift.role] ?? 'blue'}
              badge={{ label: nextShift.isConfirmed ? 'Confirmed' : 'Pending', tone: nextShift.isConfirmed ? 'green' : 'amber' }} />
          </Card>
        </View>
      )}

      {/* Week nav */}
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 18, paddingTop: 12 }}>
        <Touch onPress={prevWeek} label="Previous week"><Text style={s.navText}>‹</Text></Touch>
        <View style={{ flex: 1, alignItems: 'center' }}>
          <Text style={s.weekLabel}>{weekLabel}</Text>
          <Text style={s.weekSub}>{shifts.length} shift{shifts.length !== 1 ? 's' : ''} · {totalHours.toFixed(1)}h</Text>
        </View>
        <Touch onPress={nextWeek} label="Next week"><Text style={s.navText}>›</Text></Touch>
      </View>

      {isLoading ? <ActivityIndicator color={T.BLUE} size="large" /> : shifts.length === 0 ? (
        <Empty icon="calendar" title="No shifts this week" text="Your roster for this week hasn't been published yet." />
      ) : (
        <ScrollView
          style={{ flex: 1 }}
          contentContainerStyle={{ width: '100%', maxWidth: 1180, alignSelf: 'center', padding: 18, gap: 12, paddingBottom: 40 }}
          showsVerticalScrollIndicator={false}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={T.NAVY} />}
        >
          {/* Summary card */}
          <Stats items={[
            { label: 'Shifts', value: shifts.length },
            { label: 'Total hours', value: `${totalHours.toFixed(1)}h` },
            { label: 'Upcoming', value: upcomingShifts.length },
            { label: 'Confirmed', value: shifts.filter(s => s.isConfirmed).length },
          ]} />

          {shifts.map(shift => (
            <ShiftCard
              key={shift.id}
              shift={shift}
              onConfirm={() => confirmMut.mutate(shift.id)}
              confirming={confirmingId === shift.id}
            />
          ))}
        </ScrollView>
      )}
    </DirectorStandaloneScreen>
  );
}

const s = StyleSheet.create({
  navText: { width: 40, height: 40, textAlign: 'center', textAlignVertical: 'center', borderRadius: 14, backgroundColor: T.CARD, color: T.BLUE, fontSize: 24, fontWeight: '700', overflow: 'hidden' },
  weekLabel: { fontSize: 15, fontWeight: '700', color: T.NAVY },
  weekSub: { fontSize: 12, color: T.MUTED, marginTop: 1 },
});
