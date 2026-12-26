import { useQuery } from '@tanstack/react-query';
import { Redirect } from 'expo-router';
import React, { type ReactNode } from 'react';
import { View } from 'react-native';
import { DirectorBottomBar } from './DirectorBottomBar';
import { BG } from './workforceTheme';
import { useAuth } from '@/context/AuthContext';
import { api } from '@/lib/api';
import { getHomeRouteForRole, isInternalRole } from '@/lib/roleRoutes';

/** Access rules (matching app/(director)/_layout.tsx) and tab bar for the Timesheets stack screens. */
export function TimesheetsAccess({ children }: { children: ReactNode }) {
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
      <View style={{ flex: 1 }}>{children}</View>
      {!isManager && <DirectorBottomBar />}
    </View>
  );
}
