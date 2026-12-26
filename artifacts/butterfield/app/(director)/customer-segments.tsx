import { Feather } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import React, { useState } from 'react';
import {
  Alert, FlatList, Modal, RefreshControl, Text, View,
} from 'react-native';
import { useQuery } from '@tanstack/react-query';
import { api, type CrmSegment } from '@/lib/api';
import { DirectorStandaloneScreen } from '@/components/DirectorStandaloneScreen';
import { MarketingTabs } from '@/components/director/MarketingTabs';
import { Body, Button, Card, Empty, FormCard, HeaderButton, Loading, Row, TextField, BLUE, NAVY, MUTED, BG } from '@/components/director/kit';

function SegmentNotifyModal({ segment, onClose }: { segment: CrmSegment; onClose: () => void }) {
  const [title, setTitle] = useState('');
  const [body, setBody]   = useState('');
  const [sending, setSending] = useState(false);

  const send = async () => {
    if (!title.trim() || !body.trim()) {
      Alert.alert('Missing fields', 'Please enter a title and message.');
      return;
    }
    setSending(true);
    try {
      const res = await api.director.customers.segmentNotify(segment.key, title.trim(), body.trim());
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      Alert.alert('Sent!', `Notification sent to ${res.sent} customer${res.sent !== 1 ? 's' : ''} in ${segment.label}.`);
      onClose();
    } catch (e: unknown) {
      Alert.alert('Error', e instanceof Error ? e.message : 'Something went wrong');
    } finally {
      setSending(false);
    }
  };

  return (
    <Modal visible animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose}>
      <View style={{ flex: 1, backgroundColor: BG }}>
        <View style={{ paddingHorizontal: 18, paddingTop: 12, paddingBottom: 8, flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <View style={{ flex: 1 }}>
            <Text accessibilityRole="header" style={{ color: NAVY, fontSize: 20, fontWeight: '700' }}>Notify segment</Text>
            <Text style={{ color: MUTED, fontSize: 12, marginTop: 2 }}>{segment.label} · {segment.count} customers</Text>
          </View>
          <HeaderButton icon="x" label="Close" onPress={onClose} />
        </View>
        <Body>
            <FormCard title={segment.label}>
              <Text style={{ fontSize: 13, color: MUTED }}>{segment.count} customer{segment.count !== 1 ? 's' : ''}</Text>
            </FormCard>
            <FormCard title="Notification">
              <TextField label="Notification title" placeholder="e.g. Special offer for VIP members"
                value={title} onChangeText={setTitle} maxLength={80} />
              <TextField label="Message" placeholder="Write your message here…"
                value={body} onChangeText={setBody} multiline maxLength={300} />
              <Text style={{ fontSize: 11, color: MUTED, textAlign: 'right' }}>{body.length}/300</Text>
              <Button icon="send" loading={sending}
                title={`Send to ${segment.count} customer${segment.count !== 1 ? 's' : ''}`}
                onPress={send} disabled={sending || !title.trim() || !body.trim()} />
            </FormCard>
        </Body>
      </View>
    </Modal>
  );
}

export default function CustomerSegmentsScreen() {
  const [notifyTarget, setNotifyTarget] = useState<CrmSegment | null>(null);
  const [refreshing, setRefreshing]     = useState(false);

  const { data, isLoading, refetch } = useQuery({
    queryKey: ['crm-segments'],
    queryFn:  () => api.director.customers.segments(),
    staleTime: 60_000,
  });

  const segments: CrmSegment[] = data?.data ?? [];
  const onRefresh = async () => { setRefreshing(true); await refetch(); setRefreshing(false); };

  return (
    <DirectorStandaloneScreen
      title="Messages"
      subtitle="Push notifications and announcements"
      headerBottom={<MarketingTabs area="messages" active="customer-segments" />}
    >
      {isLoading ? <Loading /> : (
        <FlatList
          data={segments}
          keyExtractor={seg => seg.key}
          contentContainerStyle={{ padding: 18, paddingBottom: 120, gap: 10 }}
          showsVerticalScrollIndicator={false}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={BLUE} />}
          ListHeaderComponent={
            <Text style={{ fontSize: 13, fontWeight: '600', color: MUTED, marginBottom: 4 }}>
              Target groups of customers with push notifications
            </Text>
          }
          ItemSeparatorComponent={() => <View style={{ height: 10 }} />}
          ListEmptyComponent={
            <Empty icon="layers" title="No segments available" />
          }
          renderItem={({ item: seg }) => (
            <Card>
            <Row
              title={seg.label}
              subtitle={seg.description}
              value={`${seg.count}`}
              badge={{ label: `${seg.count} customers`, tone: 'blue' }}
              icon={seg.icon as any}
              tone="blue"
              onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); setNotifyTarget(seg); }}
              right={<Feather name="bell" size={16} color={BLUE} />}
            />
            </Card>
          )}
        />
      )}
      {notifyTarget && (
        <SegmentNotifyModal segment={notifyTarget} onClose={() => setNotifyTarget(null)} />
      )}
    </DirectorStandaloneScreen>
  );
}

