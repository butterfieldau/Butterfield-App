import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  getGetDirectorAppSpecialsQueryKey, useGetDirectorAppSpecials,
  useSendPushNotification, type AppSpecial, type SendPushNotification200,
} from '@workspace/api-client-react';
import { api, type DirectorCatalogProduct } from '@/lib/api';
import { useAuth } from '@/context/AuthContext';
import { IMMEDIATE_PUSH_MUTATION_OPTIONS } from '@/lib/immediatePushPolicy';
import { ImmediatePushOptionPicker } from './ImmediatePushOptionPicker';
import { ImmediatePushPreview } from './ImmediatePushPreview';
import { BLUE, BORDER, CARD, MUTED, NAVY, RED, TEXT } from './directorColors';
import { styles } from './settingsStyles';

const AUDIENCES = [
  { value: 'all', label: 'All registered devices', note: 'Customers, wholesale and staff' },
  { value: 'customer', label: 'All customers', note: 'Customer accounts only' },
  { value: 'wholesale', label: 'Wholesale customers', note: 'Wholesale accounts only' },
  { value: 'staff', label: 'Staff', note: 'Staff accounts only' },
] as const;
type Audience = typeof AUDIENCES[number]['value'];
type DestinationKind = 'home' | 'product' | 'special';
type Destination = { kind: 'home' } | { kind: 'product' | 'special'; id: string };
type Draft = {
  title: string;
  body: string;
  targetRole: Audience;
  destination: Destination;
  destinationLabel: string;
};

const destinationTitle = (kind: DestinationKind) => ({
  home: 'Open app',
  product: 'Product',
  special: 'Live special',
}[kind]);

export default function ImmediatePushComposer() {
  const qc = useQueryClient();
  const { user } = useAuth();
  const canBroadcastAll = user?.role === 'director' || user?.role === 'master';
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [audience, setAudience] = useState<Audience>(canBroadcastAll ? 'all' : 'customer');
  const [destinationKind, setDestinationKind] = useState<DestinationKind>('home');
  const [productId, setProductId] = useState('');
  const [specialId, setSpecialId] = useState('');
  const [productSearch, setProductSearch] = useState('');
  const [specialSearch, setSpecialSearch] = useState('');
  const [review, setReview] = useState<Draft | null>(null);
  const [error, setError] = useState('');
  const [checkingTarget, setCheckingTarget] = useState(false);
  const [result, setResult] = useState<SendPushNotification200 | null>(null);
  const sending = useRef(false);
  const reviewing = useRef(false);
  // Never let an immediate broadcast pause in React Query's offline queue and
  // send later without a fresh confirmation. An offline fetch must fail now.
  const send = useSendPushNotification({ mutation: IMMEDIATE_PUSH_MUTATION_OPTIONS });

  useEffect(() => {
    setAudience(canBroadcastAll ? 'all' : 'customer');
  }, [canBroadcastAll]);

  // These catalogue requests stay dormant until their corresponding destination is selected.
  const products = useQuery({
    queryKey: ['director-products', 'push-destination'],
    queryFn: () => api.director.products(),
    enabled: destinationKind === 'product',
    staleTime: 0,
  });
  const specials = useGetDirectorAppSpecials({
    query: {
      enabled: destinationKind === 'special',
      queryKey: getGetDirectorAppSpecialsQueryKey(),
      staleTime: 0,
    } as any,
  });
  const history = useQuery({
    queryKey: ['notification-logs'],
    queryFn: () => api.notifications.logs(),
    staleTime: 0,
    refetchInterval: 30_000,
  });

  const availableProducts = useMemo(
    () => (products.data?.data ?? []).filter(item => item.isActive !== false && item.isSoldOut !== true),
    [products.data],
  );
  const availableSpecials = useMemo(() => {
    const response = specials.data as { enabled?: boolean; data?: AppSpecial[] } | undefined;
    return response?.enabled
      ? (response.data ?? []).filter((item): item is AppSpecial & { id: string } => item.status === 'live' && Boolean(item.id))
      : [];
  }, [specials.data]);
  const selectedProduct = availableProducts.find(item => item.id === productId);
  const selectedSpecial = availableSpecials.find(item => item.id === specialId);
  const recent = (history.data?.data ?? []).filter(log => log.type === 'director_broadcast').slice(0, 5);

  const selectAudience = (value: Audience) => {
    if (value === 'all' && !canBroadcastAll) return;
    setAudience(value);
    setResult(null);
  };

  const selectDestination = (kind: DestinationKind) => {
    setDestinationKind(kind);
    setError('');
    setResult(null);
  };

  const prepare = async () => {
    if (reviewing.current || send.isPending) return;
    reviewing.current = true;
    setError('');
    setResult(null);
    if (!title.trim() || !body.trim()) {
      setError('Enter both a title and a message before review.');
      reviewing.current = false;
      return;
    }
    if (audience === 'all' && !canBroadcastAll) {
      setError('Only directors and master accounts can send to all registered devices.');
      reviewing.current = false;
      return;
    }
    let destination: Destination;
    let destinationLabel: string;
    try {
      if (destinationKind === 'home') {
        destination = { kind: 'home' };
        destinationLabel = destinationTitle('home');
      } else {
        if ((destinationKind === 'product' && (products.isLoading || products.isFetching)) ||
            (destinationKind === 'special' && (specials.isLoading || specials.isFetching))) {
          setError(`Wait for ${destinationKind === 'product' ? 'the product list' : 'live specials'} to finish loading before review.`);
          return;
        }
        setCheckingTarget(true);
        let freshProduct: DirectorCatalogProduct | undefined;
        let freshSpecial: (AppSpecial & { id: string }) | undefined;
        if (destinationKind === 'product') {
          const current = await products.refetch();
          if (current.isError) {
            setError('The product list could not be checked. Retry it before review.');
            return;
          }
          freshProduct = (current.data?.data ?? []).find(item =>
            item.id === productId && item.isActive !== false && item.isSoldOut !== true);
          if (!freshProduct) {
            setProductId('');
            setError(productId ? 'That product is no longer active or available. Choose another product.' : 'Choose an active, available product destination.');
            return;
          }
          destination = { kind: 'product', id: freshProduct.id };
          destinationLabel = freshProduct.name;
        } else {
          const current = await specials.refetch();
          if (current.isError) {
            setError('Live specials could not be checked. Retry before review.');
            return;
          }
          const response = current.data as { enabled?: boolean; data?: AppSpecial[] } | undefined;
          freshSpecial = response?.enabled
            ? response.data?.find((item): item is AppSpecial & { id: string } => item.status === 'live' && item.id === specialId)
            : undefined;
          if (!freshSpecial) {
            setSpecialId('');
            setError(specialId ? 'That special is no longer live and enabled. Choose another special.' : 'Choose an enabled live special destination.');
            return;
          }
          destination = { kind: 'special', id: freshSpecial.id };
          destinationLabel = freshSpecial.name;
        }
      }
      setReview({
        title: title.trim(),
        body: body.trim(),
        targetRole: audience,
        destination,
        destinationLabel,
      });
    } finally {
      setCheckingTarget(false);
      reviewing.current = false;
    }
  };

  const confirm = async () => {
    if (!review || sending.current) return;
    sending.current = true;
    setError('');
    try {
      const payload = {
        type: 'director_broadcast',
        title: review.title,
        body: review.body,
        targetRole: review.targetRole,
        destination: review.destination,
      };
      const response = await send.mutateAsync({ data: payload as any });
      setResult(response);
      setReview(null);
      // Partial acceptance must not invite a duplicate send to the whole audience.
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
        <View style={s.eyebrow}><View style={s.liveDot} /><Text style={s.eyebrowText}>IMMEDIATE PUSH</Text></View>
        <Text style={styles.rowTitle}>Send a push notification</Text>
        <Text style={styles.rowSub}>A one-time phone notification, separate from editable home-feed announcements.</Text>

        <Text style={styles.fieldLabel}>Audience</Text>
        <View accessibilityRole="radiogroup" style={s.audiences}>
          {AUDIENCES.filter(item => item.value !== 'all' || canBroadcastAll).map(item => {
            const checked = audience === item.value;
            return (
              <Pressable key={item.value} accessibilityRole="radio" accessibilityState={{ checked }}
                data-testid={`radio-audience-${item.value}`} disabled={send.isPending || checkingTarget}
                onPress={() => selectAudience(item.value)}
                style={[s.audience, checked && s.audienceSelected]}>
                <View style={[s.radio, checked && s.radioSelected]}>{checked ? <View style={s.radioDot} /> : null}</View>
                <View style={s.audienceCopy}>
                  <Text style={[s.audienceTitle, checked && s.audienceTitleSelected]}>{item.label}</Text>
                  <Text style={s.audienceNote}>{item.note}</Text>
                </View>
              </Pressable>
            );
          })}
        </View>
        {audience === 'all' && canBroadcastAll ? (
          <View style={s.notice}><Text style={s.noticeText}>All includes staff and wholesale devices. Promotional opt-outs are honoured; only registered devices with push enabled are eligible.</Text></View>
        ) : null}

        <Text style={styles.fieldLabel}>Notification</Text>
        <TextInput accessibilityLabel="Push notification title" data-testid="input-push-title"
          placeholder="A concise title" placeholderTextColor={MUTED} value={title} onChangeText={setTitle}
          maxLength={120} editable={!send.isPending && !checkingTarget} style={[styles.input, s.input]} />
        <Text style={s.counter}>{title.length}/120 characters</Text>
        <TextInput accessibilityLabel="Push notification message" data-testid="input-push-message"
          placeholder="Write the message customers will see" placeholderTextColor={MUTED}
          value={body} onChangeText={setBody} maxLength={1000} editable={!send.isPending && !checkingTarget}
          multiline textAlignVertical="top" style={[styles.input, s.input, s.message]} />
        <Text style={s.counter}>{body.length}/1,000 characters</Text>

        <Text style={styles.fieldLabel}>When someone taps</Text>
        <View accessibilityRole="radiogroup" style={s.destinationChoices}>
          {(['home', 'product', 'special'] as DestinationKind[]).map(kind => {
            const active = destinationKind === kind;
            return (
              <Pressable key={kind} accessibilityRole="radio" accessibilityState={{ checked: active }}
                data-testid={`radio-destination-${kind}`} disabled={send.isPending || checkingTarget}
                onPress={() => selectDestination(kind)}
                style={[s.destinationChoice, active && s.destinationChoiceActive]}>
                <Text style={[s.destinationChoiceText, active && s.destinationChoiceTextActive]}>{destinationTitle(kind)}</Text>
              </Pressable>
            );
          })}
        </View>

        {destinationKind === 'product' ? (
          <ImmediatePushOptionPicker title="Choose an active, available product" testPrefix="products"
            options={availableProducts.map(item => ({ id: item.id, title: item.name, detail: item.category ?? undefined }))}
            selectedId={productId} search={productSearch} onSearch={setProductSearch}
            onSelect={id => { setProductId(id); setError(''); }}
            loading={products.isLoading || products.isFetching} error={products.isError}
            emptyText="No active, available products to choose." errorText="Could not load the product catalogue."
            retry={() => void products.refetch()} disabled={checkingTarget || send.isPending} />
        ) : null}

        {destinationKind === 'special' ? (
          <ImmediatePushOptionPicker title="Choose an enabled live special" testPrefix="specials"
            options={availableSpecials.map(item => ({ id: item.id, title: item.name }))}
            selectedId={specialId} search={specialSearch} onSearch={setSpecialSearch}
            onSelect={id => { setSpecialId(id); setError(''); }}
            loading={specials.isLoading || specials.isFetching} error={specials.isError}
            emptyText="No enabled live specials are available." errorText="Could not load live specials."
            retry={() => void specials.refetch()} disabled={checkingTarget || send.isPending} />
        ) : null}

        <Text style={styles.fieldLabel}>Preview</Text>
        <ImmediatePushPreview title={title} body={body} destination={destinationKind === 'home'
          ? 'APP HOME' : destinationKind === 'product'
            ? selectedProduct?.name ?? 'CHOOSE A PRODUCT'
            : selectedSpecial?.name ?? 'CHOOSE A LIVE SPECIAL'} />
        <Text style={s.hint}>Text and destination are customisable. The phone controls the notification’s appearance.</Text>

        {error ? <Text accessibilityRole="alert" data-testid="status-push-error" style={s.error}>{error}</Text> : null}
        {result ? (
          <View accessibilityRole="alert" data-testid="status-push-result" style={s.result}>
            <Text style={s.resultTitle}>{result.successCount === 0 && result.failureCount === 0 ? 'No eligible devices' : 'Push request complete'}</Text>
            <Text style={s.text}>{result.successCount === 0 && result.failureCount === 0
              ? 'No eligible devices were found for this audience; no pushes were accepted.'
              : `${result.successCount} device notification${result.successCount === 1 ? '' : 's'} accepted by the push service; ${result.failureCount} failed. Acceptance does not guarantee delivery to a phone.${result.failureCount && result.successCount ? ' Do not resend to the whole audience: some devices already accepted this message.' : ''}`}</Text>
          </View>
        ) : null}
          <Pressable accessibilityRole="button" data-testid="button-review-push" disabled={send.isPending || checkingTarget}
          onPress={prepare} style={[s.button, send.isPending && s.disabled]}>
          {checkingTarget ? <ActivityIndicator color={CARD} /> : <Text style={s.buttonText}>Review push</Text>}
        </Pressable>
      </View>

      <View style={styles.card}>
        <Text style={styles.rowTitle}>Recent push sends</Text>
        {history.isLoading ? <View style={s.historyLoading}><View style={s.skeleton} /><View style={s.skeletonShort} /></View> : null}
        {history.isError ? (
          <Pressable accessibilityRole="button" data-testid="button-retry-push-history" onPress={() => void history.refetch()}>
            <Text style={s.error}>Could not load send history. Tap to retry.</Text>
          </Pressable>
        ) : null}
        {!history.isLoading && !history.isError && recent.length === 0 ? <Text style={s.hint}>No recent immediate pushes.</Text> : null}
        {recent.map(log => (
          <View key={log.id} style={s.historyRow} data-testid={`row-push-history-${log.id}`}>
            <Text style={s.text}>{log.title}</Text>
            <Text style={s.hint}>{audienceLabel(log.targetRole)} · {new Date(log.sentAt).toLocaleString()}</Text>
            <Text style={s.hint}>{log.successCount} accepted · {log.failureCount} failed{!log.successCount && !log.failureCount ? ' · No eligible devices' : ''}</Text>
          </View>
        ))}
        <Text style={s.hint}>Counts are devices, not people. Provider acceptance is not guaranteed delivery.</Text>
      </View>

      <Modal visible={review !== null} transparent animationType="fade"
        onRequestClose={() => { if (!send.isPending) setReview(null); }}>
        <View style={s.overlay}>
          <View style={s.dialog}>
            <ScrollView style={s.dialogScroll} contentContainerStyle={s.dialogContent} keyboardShouldPersistTaps="handled">
              <Text style={s.dialogEyebrow}>FINAL REVIEW</Text>
              <Text style={styles.rowTitle}>Send this push now?</Text>
              <View style={s.reviewRow}><Text style={s.reviewLabel}>Audience</Text><Text style={s.reviewValue}>{audienceLabel(review?.targetRole)}</Text></View>
              <View style={s.reviewRow}><Text style={s.reviewLabel}>Opens</Text><Text style={s.reviewValue}>{review?.destinationLabel}</Text></View>
              <View style={s.reviewCopy}>
                <Text style={s.reviewTitle}>{review?.title}</Text>
                <Text style={s.text}>{review?.body}</Text>
              </View>
              {review?.targetRole === 'all' ? <Text style={s.noticeText}>Includes staff and wholesale devices. Promotional opt-outs are honoured.</Text> : null}
              <Text style={s.hint}>This sends immediately and cannot be recalled. Success means accepted by the push service, not guaranteed delivery.</Text>
            </ScrollView>
            <Pressable accessibilityRole="button" data-testid="button-confirm-push" disabled={send.isPending}
              onPress={() => void confirm()} style={[s.button, send.isPending && s.disabled]}>
              {send.isPending ? <ActivityIndicator color={CARD} /> : <Text style={s.buttonText}>Send push now</Text>}
            </Pressable>
            <Pressable accessibilityRole="button" data-testid="button-cancel-push-review" disabled={send.isPending}
              onPress={() => setReview(null)} style={[s.cancel, send.isPending && s.disabled]}>
              <Text style={s.cancelText}>{send.isPending ? 'Sending…' : 'Cancel'}</Text>
            </Pressable>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const s = StyleSheet.create({
  section: { gap: 12, marginBottom: 22 },
  eyebrow: { flexDirection: 'row', alignItems: 'center', gap: 7, marginBottom: 2 },
  liveDot: { width: 7, height: 7, borderRadius: 4, backgroundColor: '#24845B' },
  eyebrowText: { color: NAVY, fontSize: 10, fontWeight: '700', letterSpacing: 1.15 },
  audiences: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  audience: { flexGrow: 1, flexBasis: 180, minHeight: 60, flexDirection: 'row', alignItems: 'center', gap: 10, borderRadius: 12, padding: 11, borderWidth: 1, borderColor: BORDER, backgroundColor: '#FBFCFE' },
  audienceSelected: { borderColor: BLUE, backgroundColor: '#F0F7FF' },
  audienceCopy: { flex: 1, gap: 2 },
  audienceTitle: { color: TEXT, fontSize: 13, fontWeight: '600' },
  audienceTitleSelected: { color: NAVY },
  audienceNote: { color: MUTED, fontSize: 11, lineHeight: 15 },
  radio: { width: 18, height: 18, borderRadius: 9, borderWidth: 1.5, borderColor: '#AAB4C2', alignItems: 'center', justifyContent: 'center' },
  radioSelected: { borderColor: BLUE },
  radioDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: BLUE },
  notice: { backgroundColor: '#F1F6FC', borderWidth: 1, borderColor: '#D6E4F3', borderRadius: 10, padding: 11 },
  noticeText: { color: '#38516D', fontSize: 12, lineHeight: 18 },
  input: { color: TEXT, borderColor: BORDER, backgroundColor: '#FBFCFE' },
  counter: { alignSelf: 'flex-end', color: MUTED, fontSize: 11, marginTop: -7 },
  message: { minHeight: 106 },
  hint: { color: MUTED, fontSize: 12, lineHeight: 18 },
  destinationChoices: { flexDirection: 'row', flexWrap: 'wrap', gap: 7 },
  destinationChoice: { borderRadius: 9, borderWidth: 1, borderColor: BORDER, paddingVertical: 9, paddingHorizontal: 13, backgroundColor: '#FBFCFE' },
  destinationChoiceActive: { backgroundColor: NAVY, borderColor: NAVY },
  destinationChoiceText: { fontSize: 12, fontWeight: '600', color: TEXT },
  destinationChoiceTextActive: { color: CARD },
  error: { color: RED, fontSize: 13, lineHeight: 19 },
  button: { minHeight: 46, backgroundColor: NAVY, borderRadius: 10, paddingHorizontal: 16, paddingVertical: 13, alignItems: 'center', justifyContent: 'center' },
  buttonText: { color: CARD, fontWeight: '600', fontSize: 14 },
  disabled: { opacity: 0.52 },
  result: { gap: 4, borderRadius: 10, padding: 12, borderWidth: 1, borderColor: '#D6E4F3', backgroundColor: '#F1F6FC' },
  resultTitle: { color: NAVY, fontSize: 13, fontWeight: '700' },
  text: { color: TEXT, fontSize: 14, lineHeight: 20 },
  historyLoading: { gap: 8, paddingVertical: 4 },
  skeleton: { width: '72%', height: 12, borderRadius: 6, backgroundColor: '#E8EDF3' },
  skeletonShort: { width: '43%', height: 10, borderRadius: 5, backgroundColor: '#EEF1F5' },
  historyRow: { gap: 3, borderTopWidth: 1, borderTopColor: BORDER, paddingTop: 10 },
  overlay: { flex: 1, backgroundColor: 'rgba(15,28,46,0.48)', alignItems: 'center', justifyContent: 'center', padding: 18 },
  dialog: { width: '100%', maxWidth: 520, maxHeight: '90%', borderRadius: 16, padding: 20, gap: 12, backgroundColor: CARD, borderWidth: 1, borderColor: '#DCE3EB' },
  dialogScroll: { flexShrink: 1 },
  dialogContent: { gap: 12 },
  dialogEyebrow: { color: MUTED, fontSize: 10, fontWeight: '700', letterSpacing: 1 },
  reviewRow: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: 12 },
  reviewLabel: { color: MUTED, fontSize: 12 },
  reviewValue: { flex: 1, color: NAVY, fontSize: 12, fontWeight: '600', textAlign: 'right' },
  reviewCopy: { backgroundColor: '#F7F9FC', borderRadius: 10, padding: 13, gap: 7 },
  reviewTitle: { color: NAVY, fontSize: 15, fontWeight: '700' },
  cancel: { padding: 9, alignItems: 'center' },
  cancelText: { color: NAVY, fontSize: 13, fontWeight: '600' },
});
