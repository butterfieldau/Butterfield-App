import React, { useRef, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useQueryClient } from '@tanstack/react-query';
import { useApproveDirectorTimesheets } from '@workspace/api-client-react';
import type { DirectorShift } from '@/lib/api';
import { pendingApprovalShifts } from '@/lib/timesheetApprovalSelection';
import { GREEN, MUTED, RED } from './workforceTheme';
import { Button } from './workforceUI';

export default function BulkTimesheetApprovalActions({ shifts, personId }: {
  shifts: DirectorShift[]; personId: string;
}) {
  const qc = useQueryClient();
  const busy = useRef(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const mutation = useApproveDirectorTimesheets({
    mutation: {
      retry: false, networkMode: 'always',
      onSuccess: () => qc.invalidateQueries({ queryKey: ['director-timesheets'] }),
    },
  });
  const pending = pendingApprovalShifts(shifts, personId);

  async function approve() {
    if (busy.current || !pending.length) return;
    busy.current = true;
    setError('');
    setMessage('');
    try {
      const result = await mutation.mutateAsync({ data: { ids: pending.map(shift => shift.id) } });
      setMessage(`${result.approvedCount} timesheet${result.approvedCount === 1 ? '' : 's'} approved.${
        result.skippedCount ? ` ${result.skippedCount} already approved or no longer eligible.` : ''
      }`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Timesheets could not be approved. Please try again.');
    } finally {
      busy.current = false;
    }
  }

  if (!pending.length && !message && !error) return null;

  return <View style={s.wrap}>
    {pending.length > 0 && (
      <Button icon="check-circle" label={`Approve ${pending.length} pending`} busy={mutation.isPending} onPress={approve}
        accessibilityLabel={personId === 'all' ? 'Approve all pending timesheets in selected period' : 'Approve all pending timesheets for selected person'} />
    )}
    {message ? <Text accessibilityLiveRegion="polite" style={[s.note, { color: GREEN }]}>{message}</Text> : null}
    {error ? <Text accessibilityRole="alert" style={[s.note, { color: RED }]}>{error}</Text> : null}
  </View>;
}

const s = StyleSheet.create({
  wrap: { gap: 6 },
  note: { color: MUTED, fontSize: 12, textAlign: 'center' },
});
