import React, { useState } from 'react';
import { FlatList, RefreshControl, Text, View } from 'react-native';
import { useQuery } from '@tanstack/react-query';
import { DirectorStandaloneScreen } from '@/components/DirectorStandaloneScreen';
import { Badge, Card, Dropdown, Empty, Loading, Row, SearchBox, TextField, TONES, Toolbar } from '@/components/director/kit';
import { api } from '@/lib/api';

const EVENT_LABELS: Record<string, string> = {
  screenshot_detected: 'Screenshot',
  screen_recording_detected: 'Screen recording',
  wholesale_terms_accepted: 'Terms accepted',
  wholesale_access_blocked_terms_not_accepted: 'Access blocked',
};

function fmtDate(ts: string) {
  return new Date(ts).toLocaleString([], {
    day: '2-digit', month: 'short', year: 'numeric',
    hour: '2-digit', minute: '2-digit',
  });
}

type Tab = 'events' | 'acceptances';

export default function DirectorWholesaleSecurityScreen() {
  const [tab, setTab] = useState<Tab>('events');
  const [filterType, setFilterType] = useState('');
  const [filterBiz, setFilterBiz] = useState('');

  const { data: eventsData, isLoading: eventsLoading, refetch: refetchEvents, isRefetching: eventsRefetching } = useQuery({
    queryKey: ['wholesale-security-events', filterType, filterBiz],
    queryFn: () => api.director.wholesaleSecurityEvents({ eventType: filterType || undefined, businessName: filterBiz || undefined }),
    refetchInterval: 30_000,
  });

  const { data: acceptancesData, isLoading: acceptancesLoading, refetch: refetchAcceptances, isRefetching: acceptancesRefetching } = useQuery({
    queryKey: ['wholesale-terms-acceptances'],
    queryFn: () => api.director.wholesaleTermsAcceptances(),
    refetchInterval: 60_000,
  });

  const events = eventsData?.data ?? [];
  const acceptances = acceptancesData?.data ?? [];
  const eventTab = tab === 'events';
  const data = eventTab ? events : acceptances;
  const loading = eventTab ? eventsLoading : acceptancesLoading;
  const refreshing = eventTab ? eventsRefetching : acceptancesRefetching;
  const refresh = eventTab ? refetchEvents : refetchAcceptances;

  return (
    <DirectorStandaloneScreen title="Wholesale Security" subtitle="Screenshots & terms acceptances">
      <View style={{ flex: 1 }}>
        {loading ? <Loading /> : (
          <FlatList
            data={data}
            keyExtractor={item => item.id}
            contentContainerStyle={{ paddingHorizontal: 18, paddingTop: 8, paddingBottom: 40, gap: 10 }}
            ListHeaderComponent={
              <View style={{ gap: 12, marginBottom: 2 }}>
                <Dropdown
                  items={[
                    { key: 'events', label: `Security events${events.length ? ` · ${events.length}` : ''}` },
                    { key: 'acceptances', label: `Terms acceptances${acceptances.length ? ` · ${acceptances.length}` : ''}` },
                  ]}
                  value={tab}
                  onChange={setTab}
                />
                {eventTab ? (
                  <Toolbar>
                    <SearchBox value={filterBiz} onChangeText={setFilterBiz} placeholder="Business name" />
                    <View style={{ flex: 1 }}><TextField label="Event type" value={filterType} onChangeText={setFilterType} placeholder="All events" autoCapitalize="none" /></View>
                  </Toolbar>
                ) : null}
              </View>
            }
            refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} />}
            ListEmptyComponent={
              <Empty
                icon={eventTab ? 'shield' : 'file-text'}
                title={eventTab ? 'No security events found' : 'No acceptances recorded'}
              />
            }
            renderItem={({ item }) => {
              const event = item as typeof events[number];
              const acceptance = item as typeof acceptances[number];
              const type = eventTab ? event.eventType : 'wholesale_terms_accepted';
              const tone = type === 'screenshot_detected' || type === 'screen_recording_detected' ||
                type === 'wholesale_access_blocked_terms_not_accepted' ? 'red' :
                type === 'wholesale_terms_accepted' ? 'green' : 'blue';
              const timestamp = eventTab ? event.createdAt : acceptance.acceptedAt;
              const email = eventTab ? event.email : acceptance.email;
              const business = eventTab ? event.businessName : acceptance.businessName;
              const details = eventTab
                ? [event.devicePlatform, event.screenName, event.termsVersion].filter(Boolean).join(' · ')
                : [acceptance.contactName, acceptance.termsVersion, acceptance.devicePlatform, acceptance.appVersion, acceptance.ipAddress].filter(Boolean).join(' · ');
              return (
                <Card>
                  <View style={{ paddingHorizontal: 16, paddingTop: 14, gap: 4 }}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                      <Badge label={EVENT_LABELS[type] ?? type} tone={tone} />
                      <Text style={{ fontSize: 11, color: TONES.navy[0] }}>{fmtDate(timestamp as unknown as string)}</Text>
                    </View>
                  </View>
                  <Row first title={business ?? '—'} subtitle={email ?? '—'} icon="briefcase" />
                  {details ? <Row title={eventTab ? 'Event details' : 'Acceptance details'} subtitle={details} icon="info" tone="navy" /> : null}
                </Card>
              );
            }}
          />
        )}
      </View>
    </DirectorStandaloneScreen>
  );
}
