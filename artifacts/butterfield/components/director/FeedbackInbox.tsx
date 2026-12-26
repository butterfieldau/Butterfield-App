import { Feather } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import React, { useMemo, useState } from 'react';
import {
  Alert, FlatList, Linking, RefreshControl, Text, View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api, type DirectorFeedback } from '@/lib/api';
import { useRefreshControl } from '@/hooks/useRefreshControl';
import { Badge, Button, Card, Dropdown, Empty, ErrorState, Loading, Row, SearchBox, Section, Stats, Toolbar } from '@/components/director/kit';
import { AMBER, BORDER, BLUE, MUTED, TEXT } from '@/components/director/kit/theme';

type Filter = 'all' | 'unread' | '5' | '4' | '3' | '2' | '1';
const FILTERS: { key: Filter; label: string }[] = [
  { key: 'all', label: 'All' }, { key: 'unread', label: 'Unresolved' },
  { key: '5', label: '5★' }, { key: '4', label: '4★' }, { key: '3', label: '3★' },
  { key: '2', label: '2★' }, { key: '1', label: '1★' },
];

function dateLabel(value: string) {
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? 'Date unavailable'
    : date.toLocaleDateString('en-AU', { day: 'numeric', month: 'short', year: 'numeric' });
}

function ratingTone(rating: number | null | undefined): 'green' | 'amber' | 'red' {
  if (!rating || rating >= 4) return 'green';
  if (rating === 3) return 'amber';
  return 'red';
}

export default function FeedbackInbox() {
  const insets = useSafeAreaInsets();
  const queryClient = useQueryClient();
  const [activeFilter, setActiveFilter] = useState<Filter>('unread');
  const [search, setSearch] = useState('');
  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ['director-feedback'],
    queryFn: () => api.director.allFeedback(),
    staleTime: 30_000,
  });
  const { refreshing, onRefresh } = useRefreshControl(refetch);
  const allItems: DirectorFeedback[] = data?.data ?? [];

  const markReadMutation = useMutation({
    mutationFn: ({ id, isRead }: { id: string; isRead: boolean }) =>
      isRead ? api.director.markFeedbackUnread(id) : api.director.markFeedbackRead(id),
    onMutate: async ({ id, isRead }) => {
      await queryClient.cancelQueries({ queryKey: ['director-feedback'] });
      const previous = queryClient.getQueryData<{ data: DirectorFeedback[] }>(['director-feedback']);
      queryClient.setQueryData<{ data: DirectorFeedback[] }>(['director-feedback'], old =>
        old ? { data: old.data.map(item => item.id === id ? { ...item, isRead: !isRead } : item) } : old,
      );
      return { previous };
    },
    onError: (error, _variables, context) => {
      if (context?.previous) queryClient.setQueryData(['director-feedback'], context.previous);
      Alert.alert('Could not update feedback', error instanceof Error ? error.message : 'Please try again.');
    },
    onSettled: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['director-feedback'] }),
        queryClient.invalidateQueries({ queryKey: ['director-all-feedback'] }),
        queryClient.invalidateQueries({ queryKey: ['director-stats'] }),
      ]);
    },
  });

  const filtered = useMemo(() => {
    const needle = search.trim().toLocaleLowerCase();
    return allItems.filter(item => {
      const matchesFilter = activeFilter === 'unread'
        ? !item.isRead
        : activeFilter === 'all' || item.rating === Number(activeFilter);
      const searchable = [item.userName, item.userEmail, item.message, item.category, item.orderId]
        .filter(Boolean).join(' ').toLocaleLowerCase();
      return matchesFilter && (!needle || searchable.includes(needle));
    });
  }, [activeFilter, allItems, search]);

  const unreadCount = allItems.filter(item => !item.isRead).length;
  const ratingCounts = useMemo(() => {
    const counts: Record<number, number> = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
    for (const item of allItems) if (item.rating != null) counts[item.rating] = (counts[item.rating] ?? 0) + 1;
    return counts;
  }, [allItems]);
  const rated = allItems.filter(item => item.rating != null);
  const average = rated.length
    ? (rated.reduce((total, item) => total + (item.rating ?? 0), 0) / rated.length).toFixed(1)
    : '—';
  const weekCount = allItems.filter(item => {
    const created = new Date(item.createdAt).getTime();
    return Number.isFinite(created) && Date.now() - created <= 7 * 24 * 60 * 60 * 1000;
  }).length;

  const reply = (item: DirectorFeedback) => {
    if (!item.userEmail) {
      Alert.alert('Email unavailable', 'This feedback does not include a customer email address.');
      return;
    }
    const subject = item.orderId ? `Feedback about order ${item.orderId}` : 'Thank you for your feedback';
    Linking.openURL(`mailto:${item.userEmail}?subject=${encodeURIComponent(subject)}`)
      .catch(() => Alert.alert('Could not open email', 'Please try again or contact the customer another way.'));
  };

  if (isLoading) return <Loading />;
  if (isError) return <ErrorState message="Could not load feedback." onRetry={() => { void refetch(); }} />;

  return (
    <FlatList
      data={filtered}
      keyExtractor={item => item.id}
      style={{ flex: 1 }}
      contentContainerStyle={{ paddingHorizontal: 18, paddingTop: 14, paddingBottom: insets.bottom + 24, gap: 14 }}
      showsVerticalScrollIndicator={false}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={BLUE} />}
      ListHeaderComponent={
        <View style={{ gap: 14 }}>
          <Stats items={[
            { label: 'Rating', value: average, note: rated.length ? `${rated.length} rated` : 'No ratings yet' },
            { label: 'Unresolved', value: unreadCount },
            { label: 'This week', value: weekCount },
          ]} />
          <Toolbar>
          <SearchBox value={search} onChangeText={setSearch} placeholder="Search comments" />
          <Dropdown items={FILTERS.map(filter => {
            const count = filter.key === 'unread'
              ? unreadCount
              : filter.key === 'all' ? null : ratingCounts[Number(filter.key)];
            return { ...filter, label: count == null ? filter.label : `${filter.label} (${count})` };
          })} value={activeFilter} onChange={setActiveFilter} />
          </Toolbar>
          <Section title="Customer feedback"><View /></Section>
        </View>
      }
      ListEmptyComponent={
        <Empty
          icon="inbox"
          title={activeFilter === 'unread' && !search ? 'All caught up!' : 'No feedback found'}
          text={activeFilter === 'unread' && !search
            ? 'New ratings and comments will appear here.'
            : 'Try another filter or search term.'}
        />
      }
      renderItem={({ item }) => {
        const tone = ratingTone(item.rating);
        return (
          <Card style={{ padding: 16, gap: 12, borderWidth: item.isRead ? 0 : 1, borderColor: item.isRead ? BORDER : BLUE }}>
            <Row
              first
              title={item.userName || 'Anonymous customer'}
              subtitle={`${dateLabel(item.createdAt)} · ${item.category || 'General'}`}
              icon="message-square"
              tone={tone}
              badge={item.rating == null ? undefined : { label: `${item.rating}/5`, tone }}
              right={!item.isRead ? <Badge label="New" tone="blue" /> : undefined}
            />
            {item.rating != null && (
              <View accessibilityLabel={`${item.rating} out of 5 stars`} style={{ flexDirection: 'row', gap: 3 }}>
                {[1, 2, 3, 4, 5].map(star => (
                  <Feather key={star} name="star" size={14} color={star <= (item.rating ?? 0) ? AMBER : BORDER} />
                ))}
              </View>
            )}
            <Text style={{ color: TEXT, fontSize: 14, lineHeight: 20 }}>{item.message}</Text>
            {item.orderId ? (
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 7 }}>
                <Feather name="shopping-bag" size={14} color={MUTED} />
                <Text style={{ color: MUTED, fontSize: 12 }}>Order #{item.orderId.slice(-8).toUpperCase()}</Text>
              </View>
            ) : null}
            {item.userEmail ? <Row first title={item.userEmail} subtitle="Customer email" icon="mail" /> : null}
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              <Button
                title={item.isRead ? 'Mark unresolved' : 'Mark resolved'}
                kind="secondary"
                icon={item.isRead ? 'rotate-ccw' : 'check-circle'}
                onPress={() => {
                  Haptics.selectionAsync();
                  markReadMutation.mutate({ id: item.id, isRead: item.isRead });
                }}
                loading={markReadMutation.isPending && markReadMutation.variables?.id === item.id}
              />
              {item.userEmail ? <Button title="Reply by email" icon="mail" onPress={() => reply(item)} /> : null}
            </View>
          </Card>
        );
      }}
    />
  );
}
