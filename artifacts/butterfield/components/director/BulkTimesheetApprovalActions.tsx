import React, { useRef, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { useQueryClient } from '@tanstack/react-query';
import { useApproveDirectorTimesheets } from '@workspace/api-client-react';
import type { DirectorShift } from '@/lib/api';
import { pendingApprovalPeople, pendingApprovalShifts } from '@/lib/timesheetApprovalSelection';
import { BLUE, BORDER, CARD, GREEN, MUTED, RED, TEXT } from './directorColors';

export default function BulkTimesheetApprovalActions({ shifts, personId, rangeLabel }: {
  shifts: DirectorShift[]; personId: string; rangeLabel: string;
}) {
  const qc = useQueryClient();
  const busy = useRef(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [activeLabel, setActiveLabel] = useState('');
  const mutation = useApproveDirectorTimesheets({
    mutation: {
      retry: false, networkMode: 'always',
      onSuccess: () => qc.invalidateQueries({ queryKey: ['director-timesheets'] }),
    },
  });
  const pending = pendingApprovalShifts(shifts, personId);
  const people = pendingApprovalPeople(pending);

  async function approve(ids: string[], label: string) {
    if (busy.current || !ids.length) return;
    busy.current = true;
    setError('');
    setMessage('');
    setActiveLabel(label);
    try {
      const result = await mutation.mutateAsync({ data: { ids } });
      setMessage(`${result.approvedCount} timesheet${result.approvedCount === 1 ? '' : 's'} approved.${
        result.skippedCount ? ` ${result.skippedCount} already approved or no longer eligible.` : ''
      }`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Timesheets could not be approved. Please try again.');
    } finally {
      busy.current = false;
      setActiveLabel('');
    }
  }

  const approvalButton = (ids: string[], label: string, accessibilityLabel: string) => (
    <Pressable accessibilityRole="button" accessibilityLabel={accessibilityLabel}
      accessibilityState={{ disabled: mutation.isPending || ids.length === 0, busy: mutation.isPending && activeLabel === label }}
      disabled={mutation.isPending || ids.length === 0}
      onPress={() => approve(ids, accessibilityLabel)}
      style={[s.button, (mutation.isPending || !ids.length) && { opacity: 0.5 }]}>
      {mutation.isPending && activeLabel === accessibilityLabel
        ? <ActivityIndicator size="small" color="#fff" />
        : <Text style={s.buttonText}>{label}</Text>}
    </Pressable>
  );

  return <View style={s.card}>
    <View style={s.row}>
      <View style={{ flex: 1, minWidth: 160, gap: 4 }}>
        <Text style={s.heading}>Timesheet approvals</Text>
        <Text style={s.detail}>{rangeLabel} · {pending.length} pending</Text>
      </View>
      {approvalButton(pending.map(shift => shift.id), personId === 'all' ? 'Approve all' : 'Approve all for this person',
        personId === 'all' ? 'Approve all pending timesheets in selected period' : 'Approve all pending timesheets for selected person')}
    </View>
    <Text style={s.detail}>Only completed, pending timesheets in this date range are approved. Clocked-in and approved shifts are unchanged.</Text>
    {personId === 'all' && people.map(person => (
      <View key={person.id} style={[s.row, s.person]}>
        <View style={{ flex: 1, minWidth: 140, gap: 4 }}>
          <Text style={s.name}>{person.name}</Text>
          <Text style={s.detail}>{person.ids.length} pending</Text>
        </View>
        {approvalButton(person.ids, `Approve all (${person.ids.length})`, `Approve all pending timesheets for ${person.name}`)}
      </View>
    ))}
    {message ? <Text accessibilityLiveRegion="polite" style={{ color: GREEN }}>{message}</Text> : null}
    {error ? <Text accessibilityRole="alert" style={{ color: RED }}>{error}</Text> : null}
  </View>;
}

const s = StyleSheet.create({
  card: { backgroundColor: CARD, borderRadius: 16, borderWidth: 1, borderColor: BORDER, padding: 16, gap: 12 },
  row: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 12 },
  person: { borderTopWidth: 1, borderTopColor: BORDER, paddingTop: 12 },
  heading: { color: TEXT, fontSize: 16, fontWeight: '700' },
  name: { color: TEXT, fontSize: 14, fontWeight: '600' },
  detail: { color: MUTED, fontSize: 12, lineHeight: 18 },
  button: { backgroundColor: BLUE, paddingHorizontal: 16, paddingVertical: 12, borderRadius: 10, minHeight: 44, justifyContent: 'center' },
  buttonText: { color: '#fff', fontSize: 13, fontWeight: '600' },
});
