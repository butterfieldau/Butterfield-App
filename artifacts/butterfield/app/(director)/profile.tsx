import Constants from 'expo-constants';
import * as Haptics from 'expo-haptics';
import { router } from '@/lib/directorRouter';
import React from 'react';
import { Alert, Text } from 'react-native';
import { DirectorTabScreen } from '@/components/DirectorTabScreen';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useAuth } from '@/context/AuthContext';
import { api } from '@/lib/api';
import { Body, Card, Row, Section, Button, Actions } from '@/components/director/kit';
import { BackButton } from '@/components/director/kit';
import * as T from '@/components/director/kit/theme';

function capitalize(s: string): string {
  if (!s) return '';
  return s.charAt(0).toUpperCase() + s.slice(1);
}

function initials(name: string): string {
  return name.split(' ').filter(Boolean).map(n => n[0]).join('').toUpperCase().slice(0, 2);
}

export default function DirectorProfileScreen() {
  const { user, logout } = useAuth();
  const qc = useQueryClient();

  const { data: profileData } = useQuery({
    queryKey: ['staff-profile'],
    queryFn: () => api.staff.profile(),
    retry: 1,
  });

  const profile = profileData?.data;
  const isManager  = profile?.isManager ?? (user?.role === 'manager');
  const isDirector = user?.role === 'director' || user?.role === 'master';
  const roleLabel  = isDirector ? (user?.role === 'master' ? 'Master' : 'Director') : isManager ? 'Manager' : 'Staff';
  const roleTone = isDirector ? 'red' as const : isManager ? 'blue' as const : 'green' as const;
  const userInitials = initials(user?.name ?? 'U');

  const handleLogout = () => {
    Alert.alert('Sign Out', 'Are you sure you want to sign out?', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Sign Out', style: 'destructive', onPress: async () => {
          await logout();
          qc.clear();
          router.replace('/(auth)/login');
        },
      },
    ]);
  };

  const settingsItems = [
    {
      section: 'Account',
      items: [
        {
          icon: 'bell' as const,
          label: 'Notification Settings',
          sub: 'Control what you get notified about',
          onPress: () => { Haptics.selectionAsync(); router.push('/notification-prefs' as any); },
        },
        {
          icon: 'calendar' as const,
          label: 'Request Leave',
          sub: 'Annual, sick & personal leave',
          onPress: () => router.push({ pathname: '/(director)/tasks', params: { initialTab: 'leave' } } as any),
        },
        {
          icon: 'message-circle' as const,
          label: 'Team Announcements',
          sub: 'Messages from management',
          onPress: () => Alert.alert('Team Announcements', 'No new announcements.\n\nCheck back before your next shift.'),
        },
      ],
    },
    {
      section: 'Support',
      items: [
        {
          icon: 'alert-circle' as const,
          label: 'Report an Issue',
          sub: 'Equipment, safety, maintenance',
          onPress: () => router.push({ pathname: '/(director)/tasks', params: { initialTab: 'issues' } } as any),
        },
        {
          icon: 'help-circle' as const,
          label: 'Help & Support',
          sub: 'Mon–Fri 8am–4pm AEST',
          onPress: () => Alert.alert('Help & Support', 'Phone: 0480 769 995\nEmail: hello@butterfieldcookies.com.au\n\nMon–Fri, 8am – 4pm AEST'),
        },
      ],
    },
  ];

  return (
    <DirectorTabScreen title="Profile" headerLeft={user?.role === 'staff' ? undefined : <BackButton />}>
      <Body>
        <Card style={{ padding: 16 }}>
          <Row first avatar={userInitials} title={user?.name ?? 'Director'} subtitle={user?.email ?? ''}
            badge={{ label: roleLabel, tone: roleTone }}
            value={profile?.hourlyRateCents ? `$${(profile.hourlyRateCents / 100).toFixed(2)}/hr` : undefined} />
        </Card>
        {profile && <Section title="Details"><Card>
          {([
            { label: 'Employee ID', value: profile.employeeId ?? '—' },
            { label: 'Department', value: capitalize(profile.department ?? '') || '—' },
            { label: 'Position', value: capitalize(profile.position ?? '') || '—' },
            { label: 'Status', value: profile.employmentStatus ? capitalize(profile.employmentStatus.replace('-', ' ')) : '—' },
          ] as { label: string; value: string }[]).map((row, i, arr) => (
            <Row key={row.label} title={row.label} value={row.value} first={i === 0} />
          ))}
        </Card></Section>}
        {settingsItems.map(section => <Section key={section.section} title={section.section}>
          <Card>{section.items.map((item, i) => <Row key={item.label} title={item.label} subtitle={item.sub}
            icon={item.icon} onPress={item.onPress} first={i === 0} />)}</Card>
        </Section>)}
        <Section title="Session">
          <Actions><Button title="Sign Out" kind="danger" onPress={handleLogout} icon="log-out" /></Actions>
        </Section>
        <Text style={{ textAlign: 'center', fontSize: 12, color: T.MUTED }}>
          Butterfield {roleLabel} Portal · v{Constants.expoConfig?.version ?? '—'}
        </Text>
      </Body>
    </DirectorTabScreen>
  );
}
