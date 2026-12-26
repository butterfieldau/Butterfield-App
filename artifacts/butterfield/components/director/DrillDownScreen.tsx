import { Redirect } from 'expo-router';
import React, { type ReactNode } from 'react';
import { View } from 'react-native';
import { DirectorBottomBar } from './DirectorBottomBar';
import { BG } from './workforceTheme';
import { useAuth } from '@/context/AuthContext';
import { DrillDownContext } from '@/context/DrillDownContext';
import { getHomeRouteForRole, isInternalRole } from '@/lib/roleRoutes';

/** A tab screen opened from the dashboard: slides in, swipes back and keeps the tab bar. Director/master only. */
export function DrillDownScreen({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  if (!user) return <Redirect href="/(customer)" />;
  if (!isInternalRole(user.role)) return <Redirect href={getHomeRouteForRole(user.role)} />;
  if (user.role !== 'director' && user.role !== 'master') return <Redirect href="/(director)" />;
  return (
    <DrillDownContext.Provider value={true}>
      <View style={{ flex: 1, backgroundColor: BG }}>
        <View style={{ flex: 1 }}>{children}</View>
        <DirectorBottomBar />
      </View>
    </DrillDownContext.Provider>
  );
}
