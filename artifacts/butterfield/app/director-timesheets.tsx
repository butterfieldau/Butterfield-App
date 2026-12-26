import { useQuery } from '@tanstack/react-query';
import { Redirect } from 'expo-router';
import React from 'react';
import { View } from 'react-native';
import DirectorTimesheetsScreen from './(director)/timesheets';
import { DirectorBottomBar } from '@/components/director/DirectorBottomBar';
import { BG } from '@/components/director/workforceTheme';
import { useAuth } from '@/context/AuthContext';
import { api } from '@/lib/api';
import { getHomeRouteForRole, isInternalRole } from '@/lib/roleRoutes';

// Timesheets as a stack screen, so it slides in and swipes back like other pages.
// Access rules match app/(director)/_layout.tsx.
export default function DirectorTimesheetsRoute() {
  const { user } = useAuth();
  const isManager = user?.role === 'manager';
  const { data, isLoading } = useQuery({
    queryKey: ['manager-profile'],
    queryFn: () => api.manager.profile(),
    enabled: isManager,
    staleTime: 60_000,
  });

  if (!user) return <Redirect href="/(customer)" />;
  if (!isInternalRole(user.role)) return <Redirect href={getHomeRouteForRole(user.role)} />;
  if (user.role === 'shop_display') return <Redirect href="/(shop-display)/pos" />;
  if (user.role === 'staff') return <Redirect href="/(director)" />;
  if (isManager) {
    if (isLoading) return <View style={{ flex: 1, backgroundColor: BG }} />;
    if (!(data?.data?.permissions ?? []).includes('timesheets')) return <Redirect href="/(director)" />;
  }

  return (
    <View style={{ flex: 1, backgroundColor: BG }}>
      <View style={{ flex: 1 }}><DirectorTimesheetsScreen /></View>
      {!isManager && <DirectorBottomBar />}
    </View>
  );
}
