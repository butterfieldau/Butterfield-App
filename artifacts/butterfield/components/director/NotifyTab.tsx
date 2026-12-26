import * as Haptics from 'expo-haptics';
import React, { useState } from 'react';
import {
  Alert, FlatList, RefreshControl, Text, View,
} from 'react-native';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import type { DirectorAnnouncement } from '@/lib/api';
import { useRefreshControl } from '@/hooks/useRefreshControl';
import AnnouncementModal from './AnnouncementModal';
import ImmediatePushComposer from './ImmediatePushComposer';
import { Button, Card, Empty, Loading, Notice, Row, Section, BLUE, AMBER } from './kit';

export function NotifyTab() {
  const qc = useQueryClient();
  const [modal, setModal]     = useState(false);
  const [editing, setEditing] = useState<DirectorAnnouncement | null>(null);

  const { data, isLoading, refetch } = useQuery({
    queryKey: ['director-announcements'],
    queryFn: () => api.director.allAnnouncements(),
  });
  const { refreshing, onRefresh } = useRefreshControl(refetch);
  const announcements = data?.data ?? [];

  const deleteAnn = useMutation({
    mutationFn: (id: string) => api.director.deleteAnnouncement(id),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['director-announcements'] }),
  });

  const confirmDelete = (a: DirectorAnnouncement) => {
    Alert.alert('Delete Announcement', `"${a.title}" will be permanently removed.`, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: () => {
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
        deleteAnn.mutate(a.id);
      }},
    ]);
  };

  const openEdit = (a: DirectorAnnouncement) => { setEditing(a); setModal(true); };
  const openNew  = ()                          => { setEditing(null); setModal(true); };

  return (
    <>
      <FlatList
        data={announcements}
        keyExtractor={a => a.id}
        contentContainerStyle={{ padding: 18, gap: 14, paddingBottom: 100 }}
        showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={BLUE} />}
        ListHeaderComponent={
          <>
            <ImmediatePushComposer />
            <Section title="In-app announcements">
              <Notice tone="blue" icon="bell" text="Announcements appear in the home feed only. They do not send a phone push. Use the composer above to send a push immediately." />
              <Button title="New announcement" icon="plus" onPress={openNew} />
            </Section>
          </>
        }
        ListEmptyComponent={
          isLoading ? <Loading /> : <Empty icon="bell-off" title="No announcements yet" />
        }
        renderItem={({ item: a }: { item: DirectorAnnouncement }) => (
          <Card>
            <Row
              title={`${a.isPinned ? 'Pinned · ' : ''}${a.title}`}
              subtitle={a.body}
              badge={{ label: a.isActive ? 'Live' : 'Off', tone: a.isActive ? 'green' : 'red' }}
              icon="bell"
              onPress={() => openEdit(a)}
              right={
                <View style={{ flexDirection: 'row', gap: 6 }}>
                  <Button title="Edit" kind="secondary" icon="edit-2" onPress={() => openEdit(a)} />
                  <Button title="Delete" kind="danger" icon="trash-2" onPress={() => confirmDelete(a)} />
                </View>
              }
            />
            <Text style={{ paddingHorizontal: 16, paddingBottom: 12, color: AMBER, fontSize: 12 }}>
              {a.targetRoles.join(' · ')} · {new Date(a.createdAt).toLocaleDateString([], { day: 'numeric', month: 'short', year: 'numeric' })}
            </Text>
          </Card>
        )}
      />
      <AnnouncementModal
        visible={modal}
        announcement={editing}
        onClose={() => setModal(false)}
        onSuccess={() => { setModal(false); qc.invalidateQueries({ queryKey: ['director-announcements'] }); }}
      />
    </>
  );
}
