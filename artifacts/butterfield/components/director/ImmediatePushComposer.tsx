import React, { useRef, useState } from 'react';
import { ActivityIndicator, Modal, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useSendPushNotification, type SendPushNotification200 } from '@workspace/api-client-react';
import { api } from '@/lib/api';
import { BLUE, BORDER, CARD, MUTED, RED, TEXT } from './directorColors';
import { styles } from './settingsStyles';

const AUDIENCES = [
  { value: 'customer', label: 'All customers' },
  { value: 'wholesale', label: 'Wholesale customers' },
  { value: 'staff', label: 'Staff' },
] as const;
type Audience = typeof AUDIENCES[number]['value'];
type Draft = { title: string; body: string; targetRole: Audience };

export default function ImmediatePushComposer() {
  const qc = useQueryClient();
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [audience, setAudience] = useState<Audience>('customer');
  const [review, setReview] = useState<Draft | null>(null);
  const [error, setError] = useState('');
  const [result, setResult] = useState<SendPushNotification200 | null>(null);
  const sending = useRef(false);
  const send = useSendPushNotification({ mutation: { retry: false } });
  const history = useQuery({
    queryKey: ['notification-logs'],
    queryFn: () => api.notifications.logs(),
    staleTime: 0,
    refetchInterval: 30_000,
  });
  const recent = (history.data?.data ?? []).filter(log => log.type === 'director_broadcast').slice(0, 5);

  const prepare = () => {
    setError('');
    setResult(null);
    if (!title.trim() || !body.trim()) {
      setError('Enter a title and message before sending.');
      return;
    }
    setReview({ title: title.trim(), body: body.trim(), targetRole: audience });
  };

  const confirm = async () => {
    if (!review || sending.current) return;
    sending.current = true;
    try {
      const response = await send.mutateAsync({ data: { ...review, type: 'director_broadcast' } });
      setResult(response);
      setReview(null);
      // Do not encourage retrying a partial broadcast: that would duplicate
      // notifications already accepted by Expo.
      if (response.successCount > 0) { setTitle(''); setBody(''); }
    } catch (err) {
      setReview(null);
      setError(`${err instanceof Error ? err.message : 'The send request failed.'} Check recent sends before trying again to avoid duplicates.`);
    } finally {
      sending.current = false;
      void qc.invalidateQueries({ queryKey: ['notification-logs'] });
    }
  };

  const audienceLabel = (value: string | null | undefined) =>
    AUDIENCES.find(item => item.value === value)?.label ?? value ?? 'Selected user';

  return (
    <View style={s.section}>
      <View style={styles.card}>
        <Text style={styles.rowTitle}>Send a push notification now</Text>
        <Text style={styles.rowSub}>Sends to phones with notifications enabled. This does not create a home-feed announcement.</Text>
        <Text style={styles.fieldLabel}>Audience</Text>
        <View style={s.audiences}>
          {AUDIENCES.map(item => (
            <Pressable key={item.value} accessibilityRole="radio" accessibilityState={{ checked: audience === item.value }}
              disabled={send.isPending} onPress={() => setAudience(item.value)}
              style={[s.audience, audience === item.value && s.selected]}>
              <Text style={audience === item.value ? s.selectedText : s.text}>{item.label}</Text>
            </Pressable>
          ))}
        </View>
        <Text style={styles.fieldLabel}>Title</Text>
        <TextInput accessibilityLabel="Push notification title" placeholder="Notification title"
          placeholderTextColor={MUTED} value={title} onChangeText={setTitle} maxLength={120}
          editable={!send.isPending} style={[styles.input, s.input]} />
        <Text style={styles.fieldLabel}>Message</Text>
        <TextInput accessibilityLabel="Push notification message" placeholder="What would you like to tell them?"
          placeholderTextColor={MUTED} value={body} onChangeText={setBody} maxLength={1000}
          editable={!send.isPending} multiline textAlignVertical="top" style={[styles.input, s.input, s.message]} />
        <Text style={s.hint}>{body.length}/1,000 characters</Text>
        {error ? <Text accessibilityRole="alert" style={s.error}>{error}</Text> : null}
        {result ? (
          <Text accessibilityRole="alert" style={s.text}>
            {result.successCount === 0 && result.failureCount === 0
              ? 'No eligible devices found for this audience. No push notifications were sent.'
              : `${result.successCount} device notification${result.successCount === 1 ? '' : 's'} accepted by the push service; ${result.failureCount} failed. Acceptance does not guarantee delivery to the phone.${result.failureCount && result.successCount ? ' Do not resend to the whole audience: some devices already received this message.' : ''}`}
          </Text>
        ) : null}
        <Pressable accessibilityRole="button" disabled={send.isPending} onPress={prepare} style={[s.button, send.isPending && s.disabled]}>
          {send.isPending ? <ActivityIndicator color={CARD} /> : <Text style={s.selectedText}>Review & send push</Text>}
        </Pressable>
      </View>

      <View style={styles.card}>
        <Text style={styles.rowTitle}>Recent push sends</Text>
        {history.isLoading ? <ActivityIndicator color={BLUE} /> : null}
        {history.isError ? (
          <Pressable onPress={() => void history.refetch()}><Text style={s.error}>Could not load send history. Tap to retry.</Text></Pressable>
        ) : recent.length === 0 && !history.isLoading ? <Text style={s.hint}>No recent immediate pushes.</Text> : null}
        {recent.map(log => (
          <View key={log.id} style={s.historyRow}>
            <Text style={s.text}>{log.title}</Text>
            <Text style={s.hint}>{audienceLabel(log.targetRole)} · {new Date(log.sentAt).toLocaleString()}</Text>
            <Text style={s.hint}>{log.successCount} accepted · {log.failureCount} failed{!log.successCount && !log.failureCount ? ' · No eligible devices' : ''}</Text>
          </View>
        ))}
        <Text style={s.hint}>Counts are devices, not people. Only notification-enabled, registered devices can receive pushes.</Text>
      </View>

      <Modal visible={review !== null} transparent animationType="fade" onRequestClose={() => { if (!send.isPending) setReview(null); }}>
        <View style={s.overlay}>
          <View style={s.dialog}>
            <Text style={styles.rowTitle}>Send this push now?</Text>
            <Text style={s.text}>Audience: {audienceLabel(review?.targetRole)}</Text>
            <Text style={styles.rowTitle}>{review?.title}</Text>
            <Text style={s.text} numberOfLines={12}>{review?.body}</Text>
            <Text style={s.hint}>This sends immediately and cannot be recalled.</Text>
            <Pressable accessibilityRole="button" disabled={send.isPending} onPress={() => void confirm()} style={[s.button, send.isPending && s.disabled]}>
              {send.isPending ? <ActivityIndicator color={CARD} /> : <Text style={s.selectedText}>Send push now</Text>}
            </Pressable>
            <Pressable accessibilityRole="button" disabled={send.isPending} onPress={() => setReview(null)} style={s.cancel}>
              <Text style={s.text}>Cancel</Text>
            </Pressable>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const s = StyleSheet.create({
  section: { gap: 12, marginBottom: 22 },
  audiences: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  audience: { borderRadius: 12, padding: 10, borderWidth: 1, borderColor: BORDER },
  selected: { backgroundColor: BLUE, borderColor: BLUE },
  selectedText: { color: CARD, fontWeight: '600' },
  text: { color: TEXT, fontSize: 14, lineHeight: 20 },
  input: { color: TEXT, borderColor: BORDER },
  message: { minHeight: 100 },
  hint: { color: MUTED, fontSize: 12, lineHeight: 18 },
  error: { color: RED, fontSize: 13, lineHeight: 19 },
  button: { backgroundColor: BLUE, borderRadius: 12, padding: 14, alignItems: 'center' },
  disabled: { opacity: 0.5 },
  historyRow: { gap: 3, borderTopWidth: 1, borderTopColor: BORDER, paddingTop: 10 },
  overlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.55)', alignItems: 'center', justifyContent: 'center', padding: 20 },
  dialog: { width: '100%', maxWidth: 500, borderRadius: 18, padding: 20, gap: 14, backgroundColor: CARD },
  cancel: { padding: 12, alignItems: 'center' },
});
