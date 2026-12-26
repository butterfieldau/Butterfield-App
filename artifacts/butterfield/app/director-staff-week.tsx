import { Feather } from '@expo/vector-icons';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useLocalSearchParams } from 'expo-router';
import React, { useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { TimesheetModal } from './(director)/timesheets';
import { DirectorStandaloneScreen } from '@/components/DirectorStandaloneScreen';
import { StaffProfileModal } from '@/components/director/StaffProfileModal';
import { TimesheetsAccess } from '@/components/director/TimesheetsAccess';
import { WeekSelector } from '@/components/director/WeekSelector';
import { BG, BLUE, CARD, MUTED, NAVY, TEXT } from '@/components/director/workforceTheme';
import { Button, EmptyCard, Group, PAGE, Pill, SectionTitle, StatTiles } from '@/components/director/workforceUI';
import { useAuth } from '@/context/AuthContext';
import { api, type DirectorShift, type RosterShift } from '@/lib/api';
import { formatTime12 } from '@/lib/timeInput';

const DAY_MS = 86_400_000;
const sydneyKey = (value: string | Date) => new Date(value).toLocaleDateString('en-CA', { timeZone: 'Australia/Sydney' });
const utc = (key: string) => new Date(`${key}T00:00:00.000Z`);
const addDays = (key: string, days: number) => new Date(utc(key).getTime() + days * DAY_MS).toISOString().slice(0, 10);
const mondayOf = (key: string) => addDays(key, -((utc(key).getUTCDay() + 6) % 7));
const dayLabel = (key: string) => utc(key).toLocaleDateString('en-AU', { weekday: 'long', day: 'numeric', month: 'short', timeZone: 'UTC' });
const clock = (iso: string) => new Date(iso).toLocaleTimeString('en-AU', { hour: 'numeric', minute: '2-digit', hour12: true, timeZone: 'Australia/Sydney' });
const localNoon = (key: string) => { const [y, m, d] = key.split('-').map(Number); return new Date(y!, m! - 1, d!, 12); };
const rosterMinutes = (shift: RosterShift) => {
  const [sh = 0, sm = 0] = shift.startTime.split(':').map(Number);
  const [eh = 0, em = 0] = shift.endTime.split(':').map(Number);
  return Math.max(0, eh * 60 + em - (sh * 60 + sm));
};
const workedMinutes = (shift: DirectorShift) => shift.clockOut
  ? Math.max(0, Math.round((new Date(shift.clockOut).getTime() - new Date(shift.clockIn).getTime()) / 60000) - (shift.unpaidBreakMins ?? 0))
  : 0;
const hours = (minutes: number) => `${Math.round(minutes / 6) / 10}h`;

type Editing =
  | { mode: 'add'; dateKey: string }
  | { mode: 'edit'; target: 'roster'; roster: RosterShift }
  | { mode: 'edit'; target: 'timesheet'; shift: DirectorShift };

function StaffWeek() {
  const params = useLocalSearchParams<{ staffId: string; date?: string }>();
  const staffId = params.staffId;
  const { user } = useAuth();
  const isManager = user?.role === 'manager';
  const qc = useQueryClient();
  const today = sydneyKey(new Date());
  const [dateKey, setDateKey] = useState(params.date ?? today);
  const [editing, setEditing] = useState<Editing | null>(null);
  const [showProfile, setShowProfile] = useState(false);

  const weekStart = mondayOf(dateKey);
  const weekEnd = addDays(weekStart, 6);
  const weekOffset = Math.round((utc(weekStart).getTime() - utc(mondayOf(today)).getTime()) / (7 * DAY_MS));

  const roster = useQuery({ queryKey: ['director-roster', weekStart], queryFn: () => api.director.roster(weekStart), staleTime: 30_000 });
  const attendance = useQuery({ queryKey: ['director-timesheets', weekStart], queryFn: () => api.director.timesheets(weekStart), staleTime: 30_000 });
  const staff = useQuery({ queryKey: ['director-staff-list'], queryFn: () => api.director.staffList(), staleTime: 60_000 });

  const staffList = staff.data?.data ?? [];
  const person = staffList.find(s => s.id === staffId);
  const shifts = (roster.data?.data ?? []).filter(s => s.userId === staffId).sort((a, b) => a.startTime.localeCompare(b.startTime));
  const worked = (attendance.data?.data ?? [])
    .filter(s => s.userId === staffId && sydneyKey(s.clockIn) >= weekStart && sydneyKey(s.clockIn) <= weekEnd)
    .sort((a, b) => a.clockIn.localeCompare(b.clockIn));
  const estimate = roster.data?.rosterEstimatesByUser?.[staffId];
  const name = person?.name ?? shifts[0]?.userName ?? worked[0]?.name ?? 'Staff member';
  const position = person?.position;
  const loading = roster.isLoading || attendance.isLoading || staff.isLoading;
  const failed = roster.isError || attendance.isError || staff.isError;
  const defaultAddKey = today >= weekStart && today <= weekEnd ? today : weekStart;
  const add = (key: string) => setEditing({ mode: 'add', dateKey: key });

  return (
    <DirectorStandaloneScreen
      title={name}
      subtitle={position ? `${position.charAt(0).toUpperCase()}${position.slice(1)}` : 'Weekly roster'}
      largeTitle
      backgroundColor={BG}
      headerRight={
        <Pressable accessibilityRole="button" accessibilityLabel="Add roster shift" style={s.round} onPress={() => add(defaultAddKey)}>
          <Feather name="plus" size={22} color={TEXT} />
        </Pressable>
      }
    >
      <ScrollView contentContainerStyle={[PAGE, s.page]} showsVerticalScrollIndicator={false}>
        <WeekSelector
          weekOffset={weekOffset} startKey={weekStart} endKey={weekEnd} selectedKey={dateKey}
          onChangeWeek={offset => setDateKey(addDays(weekStart, (offset - weekOffset) * 7))}
          onPickDate={setDateKey}
          onThisWeek={() => setDateKey(today)}
        />

        {failed ? (
          <>
            <EmptyCard icon="wifi-off" title="This week could not be loaded" sub="Check the connection and try again." />
            <Button label="Try again" onPress={() => { void roster.refetch(); void attendance.refetch(); void staff.refetch(); }} />
          </>
        ) : loading ? (
          <ActivityIndicator color={BLUE} style={{ paddingVertical: 40 }} />
        ) : (
          <>
            <StatTiles items={[
              { icon: 'calendar', value: hours(shifts.reduce((a, x) => a + rosterMinutes(x), 0)), label: 'Rostered' },
              { icon: 'clock', value: hours(worked.reduce((a, x) => a + workedMinutes(x), 0)), label: 'Worked', tone: 'green' },
              ...(estimate != null ? [{ icon: 'dollar-sign' as const, value: `$${(estimate / 100).toFixed(2)}`, label: 'Est. pay', tone: 'amber' as const }] : []),
            ]} />

            <SectionTitle title="Roster" meta={`${shifts.length} ${shifts.length === 1 ? 'shift' : 'shifts'}`} />
            <Group>
              {Array.from({ length: 7 }, (_, i) => addDays(weekStart, i)).flatMap(key => {
                const day = shifts.filter(x => x.date === key);
                if (!day.length) {
                  return [(
                    <Pressable key={key} style={s.row} accessibilityRole="button" accessibilityLabel={`Add shift on ${dayLabel(key)}`} onPress={() => add(key)}>
                      <View style={{ flex: 1 }}>
                        <Text style={[s.title, { color: MUTED }]}>{dayLabel(key)}</Text>
                        <Text style={s.sub}>Not rostered</Text>
                      </View>
                      <Feather name="plus-circle" size={19} color={BLUE} />
                    </Pressable>
                  )];
                }
                return day.map(shift => (
                  <Pressable key={shift.id} style={s.row} accessibilityRole="button" accessibilityLabel={`Edit or remove shift on ${dayLabel(key)}`}
                    onPress={() => setEditing({ mode: 'edit', target: 'roster', roster: shift })}>
                    <View style={{ flex: 1 }}>
                      <Text style={s.title}>{dayLabel(key)}</Text>
                      <Text style={s.sub}>{formatTime12(shift.startTime)} – {formatTime12(shift.endTime)} · {hours(rosterMinutes(shift))}</Text>
                    </View>
                    <Pill label={shift.isConfirmed ? 'Confirmed' : 'Rostered'} tone={shift.isConfirmed ? 'green' : 'blue'} />
                    <Feather name="chevron-right" size={17} color={MUTED} />
                  </Pressable>
                ));
              })}
            </Group>

            <SectionTitle title="Timesheets" meta={`${worked.length} recorded`} />
            {worked.length === 0 ? (
              <EmptyCard icon="clock" title="No hours recorded" sub="Clock-ins for this week appear here." />
            ) : (
              <Group>
                {worked.map(shift => (
                  <Pressable key={shift.id} style={s.row} accessibilityRole="button" accessibilityLabel={`Open timesheet for ${dayLabel(sydneyKey(shift.clockIn))}`}
                    onPress={() => setEditing({ mode: 'edit', target: 'timesheet', shift })}>
                    <View style={{ flex: 1 }}>
                      <Text style={s.title}>{dayLabel(sydneyKey(shift.clockIn))}</Text>
                      <Text style={s.sub}>{clock(shift.clockIn)} – {shift.clockOut ? `${clock(shift.clockOut)} · ${hours(workedMinutes(shift))}` : 'now'}</Text>
                    </View>
                    <Pill label={!shift.clockOut ? 'Live' : shift.approvedAt ? 'Approved' : 'Pending'} tone={!shift.clockOut ? 'blue' : shift.approvedAt ? 'green' : 'amber'} />
                    <Feather name="chevron-right" size={17} color={MUTED} />
                  </Pressable>
                ))}
              </Group>
            )}
          </>
        )}
      </ScrollView>

      {!isManager && (
        <View style={[PAGE, s.footer]}>
          <Button label="View profile" icon="user" onPress={() => setShowProfile(true)} />
        </View>
      )}

      {showProfile && (
        <StaffProfileModal
          visible
          userId={staffId}
          onClose={() => setShowProfile(false)}
          onRefresh={() => { void qc.invalidateQueries({ queryKey: ['director-roster-staff'] }); }}
          onDelete={() => { setShowProfile(false); void qc.invalidateQueries({ queryKey: ['director-roster'] }); void qc.invalidateQueries({ queryKey: ['director-roster-staff'] }); }}
        />
      )}

      <TimesheetModal
        mode={editing?.mode ?? 'add'}
        target={editing?.mode === 'edit' ? editing.target : 'roster'}
        rosterShift={editing?.mode === 'edit' && editing.target === 'roster' ? editing.roster : null}
        shift={editing?.mode === 'edit' && editing.target === 'timesheet' ? editing.shift : null}
        initialStaff={person ?? null}
        initialDate={editing?.mode === 'add' ? localNoon(editing.dateKey) : null}
        staffList={staffList}
        isManager={isManager}
        visible={!!editing}
        onClose={() => setEditing(null)}
        onSaved={savedDate => { setEditing(null); if (savedDate) setDateKey(sydneyKey(savedDate)); }}
      />
    </DirectorStandaloneScreen>
  );
}

export default function DirectorStaffWeekRoute() {
  return <TimesheetsAccess><StaffWeek /></TimesheetsAccess>;
}

const s = StyleSheet.create({
  page:   { padding: 16, paddingBottom: 32, gap: 12 },
  round:  { width: 42, height: 42, borderRadius: 21, backgroundColor: CARD, alignItems: 'center', justifyContent: 'center', shadowColor: NAVY, shadowOpacity: 0.1, shadowRadius: 8, shadowOffset: { width: 0, height: 3 }, elevation: 2 },
  row:    { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 14, minHeight: 62, backgroundColor: CARD },
  title:  { fontSize: 14, fontWeight: '700', color: TEXT },
  sub:    { fontSize: 12, color: MUTED, marginTop: 2 },
  footer: { paddingHorizontal: 16, paddingVertical: 10 },
});
