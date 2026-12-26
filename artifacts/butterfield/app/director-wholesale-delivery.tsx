import * as Haptics from 'expo-haptics';
import React, { useEffect, useState } from 'react';
import { router } from 'expo-router';
import {
  ActivityIndicator, Alert, Text, View,
} from 'react-native';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { DirectorStandaloneScreen } from '@/components/DirectorStandaloneScreen';
import { api, type WholesaleDeliverySlot } from '@/lib/api';
import { Body, Button, Dropdown, FormCard, HeaderButton, Notice, Tabs, TextField, ToggleField } from '@/components/director/kit';
import * as T from '@/components/director/kit/theme';
import { useAuth } from '@/context/AuthContext';

const DAY_LABELS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const DAY_FULL   = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

const CUTOFF_HOURS = [12, 13, 14, 15, 16, 17, 18, 19, 20];

function formatHour(h: number) {
  if (h === 12) return '12pm';
  if (h > 12) return `${h - 12}pm`;
  return `${h}am`;
}

function SlotCard({
  slot,
  onChange,
}: {
  slot: WholesaleDeliverySlot;
  onChange: (updated: WholesaleDeliverySlot) => void;
}) {
  return (
    <FormCard title={`${slot.deliveryLabel} delivery window`}>
      <Text style={{ fontSize: 12, fontWeight: '600', color: T.MUTED }}>Cutoff day</Text>
      <Dropdown items={DAY_LABELS.map((label, key) => ({ key: String(key), label }))} value={String(slot.cutoffDow)}
        onChange={(key) => { const cutoffDow = Number(key); onChange({ ...slot, cutoffDow, cutoffDayLabel: DAY_FULL[cutoffDow] }); }} />
      <Text style={{ fontSize: 12, fontWeight: '600', color: T.MUTED }}>Cutoff time</Text>
      <Dropdown items={CUTOFF_HOURS.map((hour) => ({ key: String(hour), label: formatHour(hour) }))} value={String(slot.cutoffHour)}
        onChange={(key) => onChange({ ...slot, cutoffHour: Number(key) })} />
      <TextField label="Delivery opens" value={slot.windowOpen} onChangeText={(windowOpen) => onChange({ ...slot, windowOpen })} placeholder="8:00am" autoCapitalize="none" />
      <TextField label="Delivery closes" value={slot.windowClose} onChangeText={(windowClose) => onChange({ ...slot, windowClose })} placeholder="5:00pm" autoCapitalize="none" />
      <Notice tone="blue" icon="info" text={`Order by ${DAY_FULL[slot.cutoffDow]} at ${formatHour(slot.cutoffHour)} → delivered ${slot.deliveryLabel} ${slot.windowOpen}–${slot.windowClose}`} />
      <Notice tone="navy" icon="bell" text={`Reminder fires ${DAY_FULL[slot.cutoffDow]} at ${formatHour(slot.cutoffHour - 3)} (3 h before cutoff)`} />
    </FormCard>
  );
}

export default function DirectorWholesaleDeliveryScreen() {
  const qc = useQueryClient();
  const { user } = useAuth();
  const canSeeRetail = user?.role === 'director' || user?.role === 'master' || user?.role === 'manager';
  const canSeeWholesale = user?.role === 'director' || user?.role === 'master';

  const { data, isLoading } = useQuery({
    queryKey: ['director-wholesale-delivery-settings'],
    queryFn: () => api.director.wholesaleDeliverySettings(),
    retry: 1,
  });

  const [slots, setSlots] = useState<WholesaleDeliverySlot[]>([]);
  const [reminderEnabled, setReminderEnabled] = useState(true);
  const [isDirty, setIsDirty] = useState(false);

  useEffect(() => {
    if (data?.data) {
      setSlots(data.data.slots ?? []);
      setReminderEnabled(data.data.cutoffReminderEnabled ?? true);
      setIsDirty(false);
    }
  }, [data]);

  const saveMutation = useMutation({
    mutationFn: () =>
      api.director.updateWholesaleDeliverySettings({
        slots,
        cutoffReminderEnabled: reminderEnabled,
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['director-wholesale-delivery-settings'] });
      qc.invalidateQueries({ queryKey: ['wholesale-delivery-schedule'] });
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      Alert.alert('Saved', 'Delivery settings updated.');
      setIsDirty(false);
    },
    onError: (e: any) => {
      Alert.alert('Error', e?.message ?? 'Could not save settings.');
    },
  });

  function updateSlot(index: number, updated: WholesaleDeliverySlot) {
    setSlots((prev) => prev.map((s, i) => (i === index ? updated : s)));
    setIsDirty(true);
  }

  return (
    <DirectorStandaloneScreen
      title="Delivery"
      subtitle="Wholesale windows and reminders"
      headerRight={<HeaderButton icon="check" label="Save delivery changes" onPress={() => { if (isDirty && !saveMutation.isPending) saveMutation.mutate(); }} />}
      headerBottom={<DeliveryRouteTabs active="wholesale" canSeeRetail={canSeeRetail} canSeeWholesale={canSeeWholesale} />}
    >
      {isLoading ? (
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
          <ActivityIndicator color={T.BLUE} />
        </View>
      ) : (
        <Body>
          {slots.map((slot, idx) => (
            <SlotCard key={slot.deliveryLabel} slot={slot} onChange={(updated) => updateSlot(idx, updated)} />
          ))}
          <FormCard title="Push notifications">
            <ToggleField label="Cutoff reminders" value={reminderEnabled}
              onChange={(v) => { Haptics.selectionAsync(); setReminderEnabled(v); setIsDirty(true); }} />
            <Text style={{ fontSize: 12, color: T.MUTED }}>
              Send a push notification to all wholesale users 3 hours before each order cutoff.
            </Text>
            {reminderEnabled && slots.length > 0 ? (
              <View style={{ gap: 6 }}>
                {slots.map((slot) => <Notice key={slot.deliveryLabel} tone="blue" icon="bell"
                  text={`${DAY_FULL[slot.cutoffDow]} at ${formatHour(slot.cutoffHour - 3)} → ${slot.deliveryLabel} delivery reminder`} />)}
              </View>
            ) : null}
          </FormCard>
          <Button title={saveMutation.isPending ? 'Saving…' : isDirty ? 'Save changes' : 'No changes'}
            disabled={saveMutation.isPending || !isDirty}
            onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium); saveMutation.mutate(); }} />
        </Body>
      )}
    </DirectorStandaloneScreen>
  );
}

function DeliveryRouteTabs({ active, canSeeRetail, canSeeWholesale }: {
  active: 'retail' | 'wholesale'; canSeeRetail: boolean; canSeeWholesale: boolean;
}) {
  const items = [
    ...(canSeeRetail ? [{ key: 'retail' as const, label: 'Retail' }] : []),
    ...(canSeeWholesale ? [{ key: 'wholesale' as const, label: 'Wholesale' }] : []),
  ];
  if (items.length === 0) return null;
  return <View style={{ paddingHorizontal: 18, paddingBottom: 8 }}>
    <Tabs items={items} value={active} onChange={(key) => router.replace((key === 'retail' ? '/director-settings-delivery' : '/director-wholesale-delivery') as any)} />
  </View>;
}
