import * as Haptics from 'expo-haptics';
import { router } from '@/lib/directorRouter';
import React, { useCallback, useState } from 'react';
import {
  Alert, RefreshControl,
} from 'react-native';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useLocalSearchParams } from 'expo-router';
import { DirectorTabScreen } from '@/components/DirectorTabScreen';
import { api } from '@/lib/api';
import { Body, Section, FormCard, ToggleField, TextField, Row, Actions, Button, Notice, Loading, HeaderButton } from '@/components/director/kit';
import * as T from '@/components/director/kit/theme';

// ─── Screen ───────────────────────────────────────────────────────────────────
export default function DirectorSettingsScreen() {
  const { tab: _tabParam } = useLocalSearchParams<{ tab?: string }>();
  const qc = useQueryClient();

  // ── Data ──
  const { data: settingsData, isLoading: loadingSettings, refetch: refetchSettings } = useQuery({
    queryKey: ['director-settings'],
    queryFn: () => api.director.settings(),
  });
  const { data: deliveryData, isLoading: loadingDelivery, refetch: refetchDelivery } = useQuery({
    queryKey: ['director-delivery-settings'],
    queryFn: () => api.director.deliverySettings(),
  });
  const { data: managersData, refetch: refetchManagers } = useQuery({
    queryKey: ['director-managers'],
    queryFn: () => api.director.managers.list(),
  });
  const { data: announcementsData, refetch: refetchAnn } = useQuery({
    queryKey: ['director-announcements'],
    queryFn: () => api.director.allAnnouncements(),
  });

  const [refreshing, setRefreshing] = useState(false);
  const [togglingStore, setTogglingStore] = useState(false);
  const [togglingDelivery, setTogglingDelivery] = useState(false);
  const [editingSpecial, setEditingSpecial] = useState(false);
  const [specialDraft, setSpecialDraft] = useState('');

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    await Promise.all([refetchSettings(), refetchDelivery(), refetchManagers(), refetchAnn()]);
    setRefreshing(false);
  }, [refetchSettings, refetchDelivery, refetchManagers, refetchAnn]);

  const settings = settingsData?.data ?? {};
  const delivery = deliveryData?.data;
  const managerCount = managersData?.data?.length ?? 0;
  const announcements = announcementsData?.data ?? [];
  void managerCount;
  void announcements;

  const storeOpen = settings.store_open === 'true';
  const dailySpecial = settings.daily_special ?? '';

  // ── Toggles ──
  const toggleStoreOpen = async (val: boolean) => {
    setTogglingStore(true);
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    try {
      await api.director.updateSettings({ store_open: val ? 'true' : 'false' });
      await qc.invalidateQueries({ queryKey: ['director-settings'] });
    } catch {
      Alert.alert('Error', 'Could not update store status.');
    } finally {
      setTogglingStore(false);
    }
  };

  const toggleDelivery = async (val: boolean) => {
    if (!delivery) return;
    setTogglingDelivery(true);
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    try {
      await api.director.updateDeliverySettings({ enabled: val } as any);
      await qc.invalidateQueries({ queryKey: ['director-delivery-settings'] });
    } catch {
      Alert.alert('Error', 'Could not update delivery status.');
    } finally {
      setTogglingDelivery(false);
    }
  };

  // ── Daily special inline edit ──
  const promptEditSpecial = () => {
    setSpecialDraft(dailySpecial);
    setEditingSpecial(true);
  };

  const saveSpecial = async () => {
    setEditingSpecial(false);
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    try {
      await api.director.updateSettings({ daily_special: specialDraft.trim() });
      await qc.invalidateQueries({ queryKey: ['director-settings'] });
    } catch {
      Alert.alert('Error', 'Could not save daily special.');
    }
  };

  const isLoading = loadingSettings && loadingDelivery;

  const canGoBack = router.canGoBack();
  const backBtn = canGoBack ? (
    <HeaderButton icon="arrow-left" label="Go back" onPress={() => { Haptics.selectionAsync(); router.back(); }} />
  ) : undefined;

  if (isLoading) {
    return (
      <DirectorTabScreen title="Settings" headerLeft={backBtn}>
        <Loading />
      </DirectorTabScreen>
    );
  }

  return (
    <DirectorTabScreen title="Settings" headerLeft={backBtn}>
      <Body
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={T.BLUE} />
        }
      >
        <Section title="Business">
          <FormCard>
          <ToggleField label="Store Open" value={storeOpen} onChange={toggleStoreOpen} disabled={togglingStore} />
          {editingSpecial ? (
            <>
              <TextField
                label="Daily Special"
                value={specialDraft}
                onChangeText={setSpecialDraft}
                placeholder="Today's special…"
                autoFocus
                returnKeyType="done"
                onSubmitEditing={saveSpecial}
              />
              <Actions>
                <Button title="Save" onPress={saveSpecial} />
                <Button title="Cancel" kind="secondary" onPress={() => setEditingSpecial(false)} />
              </Actions>
            </>
          ) : (
            <Row title="Daily Special" subtitle={dailySpecial || 'Not set'} icon="sun" onPress={promptEditSpecial} />
          )}
          <Notice text="Controls whether the store is accepting online orders." tone="blue" icon="info" />
          </FormCard>
        </Section>
        <Section title="Delivery">
          <FormCard>
            <ToggleField label="Delivery enabled" value={delivery?.enabled ?? false} onChange={toggleDelivery} disabled={togglingDelivery || !delivery} />
          </FormCard>
        </Section>

        {/* ── DEMO ACCOUNTS ─────────────────────────────────── */}
        <Section title="Demo accounts">
          <FormCard>
            <Row title="Seed / reset demo accounts" subtitle="4 accounts" icon="refresh-cw" onPress={() => {
              Alert.alert(
                'Seed Demo Accounts',
                'This will create or reset all 4 demo accounts (customer, staff, wholesale, director).',
                [
                  { text: 'Cancel', style: 'cancel' },
                  {
                    text: 'Seed',
                    onPress: async () => {
                      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
                      try {
                        const base = process.env.EXPO_PUBLIC_DOMAIN ?? '';
                        await fetch(`${base}/api/auth/seed-demo`, { method: 'POST' });
                        Alert.alert('Done', 'Demo accounts are ready.\nPassword: Demo1234!');
                      } catch {
                        Alert.alert('Error', 'Could not seed demo accounts.');
                      }
                    },
                  },
                ],
              );
            }} />
          </FormCard>
        </Section>
      </Body>
    </DirectorTabScreen>
  );
}
