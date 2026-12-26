import { Feather } from '@expo/vector-icons';
import { router } from 'expo-router';
import React, { useMemo } from 'react';
import { useAuth } from '@/context/AuthContext';
import {
  Alert, StatusBar, Text, View,
} from 'react-native';
import { useFocusStatusBar } from '@/hooks/useScrollStatusBar';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { Body, Card, Row, Section, Button, Touch } from '@/components/director/kit';
import * as T from '@/components/director/kit/theme';
import { DirectorTabScreen } from '@/components/DirectorTabScreen';
import { buildCategories } from './_moreCategories';

// ─── Types ────────────────────────────────────────────────────────────────────

// ─── Screen ───────────────────────────────────────────────────────────────────
export default function MoreScreen() {
  const insets = useSafeAreaInsets();
  const { user, logout } = useAuth();
  useFocusStatusBar('dark-content');

  const isManager  = user?.role === 'manager';
  const isDirector = !isManager;

  const { data: managerProfileData } = useQuery({
    queryKey: ['manager-profile'],
    queryFn: () => api.manager.profile(),
    enabled: isManager,
    staleTime: 60_000,
  });

  const managerPerms: string[] = useMemo(
    () => managerProfileData?.data?.permissions ?? [],
    [managerProfileData],
  );

  const canSee = (perm: string) => !isManager || managerPerms.includes(perm);

  const categories = useMemo(() => buildCategories(canSee, isDirector),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [isManager, managerPerms.join(','), isDirector]);
  const shortcuts = [
    { label: 'Reports', perm: 'reports', icon: 'bar-chart-2' as const, tone: 'blue' as const, href: '/director-reports' },
    { label: 'Timesheets', perm: 'timesheets', icon: 'clock' as const, tone: 'amber' as const, href: '/director-timesheets?tab=timesheets' },
    { label: 'Staff Hub', perm: null, icon: 'users' as const, tone: 'green' as const, href: '/director-staffhub' },
    { label: 'Feedback', perm: null, icon: 'message-square' as const, tone: 'navy' as const, href: '/director-feedback' },
  ].filter(item => !item.perm || canSee(item.perm));

  return (
    <View style={{ flex: 1, backgroundColor: T.BG }}>
      <StatusBar barStyle="dark-content" translucent backgroundColor="transparent" />
      <DirectorTabScreen title="More">
      <Body contentStyle={{ paddingBottom: insets.bottom + 32 }}>
          <Card style={{ flexDirection: 'row', paddingVertical: 14, paddingHorizontal: 6 }}>
            {shortcuts.map(item => (
              <Touch key={item.label} label={item.label} onPress={() => router.push(item.href as any)} style={{ flex: 1, alignItems: 'center', gap: 7 }}>
                <View style={{ width: 44, height: 44, borderRadius: 15, alignItems: 'center', justifyContent: 'center', backgroundColor: T.TONES[item.tone][1] }}>
                  <Feather name={item.icon} size={19} color={T.TONES[item.tone][0]} />
                </View>
                <Text style={{ fontSize: 11, fontWeight: '600', color: T.TEXT }} numberOfLines={1}>{item.label}</Text>
              </Touch>
            ))}
          </Card>
          {categories.map(cat => {
            const items = cat.groups.flatMap(group => group.items).filter(item => !item.soon);
            if (!items.length) return null;
            return <Section key={cat.key} title={cat.label}>
              <Card>
                {items.map((item, index) => <Row key={`${item.label}-${index}`} title={item.label} subtitle={item.sub}
                  icon={item.icon as any} onPress={item.onPress} first={index === 0}
                  badge={item.label === 'Recipe Vault' && isDirector ? { label: 'DIRECTOR ONLY', tone: 'amber' } : undefined} />)}
              </Card>
            </Section>;
          })}
          <Button title="Sign Out" kind="danger" onPress={() => Alert.alert('Sign Out', 'Sign out of your account?', [
            { text: 'Cancel', style: 'cancel' }, { text: 'Sign Out', style: 'destructive', onPress: () => logout() },
          ])} />
          <Text style={{ textAlign: 'center', color: T.FAINT, fontSize: 12 }}>Butterfield {isManager ? 'Manager' : 'Director'} Portal · {user?.email ?? ''}</Text>
      </Body>
      </DirectorTabScreen>
    </View>
  );
}
