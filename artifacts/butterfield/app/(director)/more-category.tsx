import { Feather } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { useLocalSearchParams } from 'expo-router';
import { router } from '@/lib/directorRouter';
import React, { useEffect, useMemo, useState } from 'react';
import {
  Platform, Pressable, ScrollView, StyleSheet, Text, View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useQuery } from '@tanstack/react-query';
import { useAuth } from '@/context/AuthContext';
import { api } from '@/lib/api';
import {
  buildMoreWorkspaces,
  hasDirectorPermission,
  resolveMoreWorkspaceKey,
  type MoreWorkspaceKey,
  type WorkspaceNavItem,
} from '@/lib/directorNavigation';
import { DirectorStandaloneScreen } from '@/components/DirectorStandaloneScreen';
import {
  AdminCard,
  AdminEmptyState,
  AdminSectionHeading,
  AdminSegmentedControl,
  type AdminSegmentOption,
} from '@/components/director';
import {
  ADMIN_COLORS,
  ADMIN_RADII,
  ADMIN_SPACING,
  BLUE,
} from '@/components/director/directorColors';

function SectionRow({ item, isLast }: { item: WorkspaceNavItem; isLast: boolean }) {
  return (
    <Pressable
      onPress={() => {
        if (item.soon) return;
        Haptics.selectionAsync();
        item.onPress?.();
      }}
      style={({ pressed }) => [
        s.row,
        !isLast && s.rowBorder,
        pressed && !item.soon && { backgroundColor: ADMIN_COLORS.surfaceSubtle },
      ]}
    >
      <View style={s.rowIcon}>
        <Feather name={item.icon as any} size={16} color={BLUE} />
      </View>
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={s.rowLabel} numberOfLines={1}>{item.label}</Text>
        <Text style={s.rowSub} numberOfLines={2}>{item.sub}</Text>
      </View>
      <Feather name="chevron-right" size={16} color={ADMIN_COLORS.inkFaint} />
    </Pressable>
  );
}

export default function MoreCategoryScreen() {
  const insets = useSafeAreaInsets();
  const { user } = useAuth();
  const isManager = user?.role === 'manager';
  const isDirector = !isManager;
  const isWeb = Platform.OS === 'web';
  const { category: rawCategoryKey } = useLocalSearchParams<{ category?: string }>();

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

  const workspaces = useMemo(() => {
    const canSee = (perm: string) =>
      hasDirectorPermission({
        role: user?.role,
        permissions: managerPerms,
        permission: perm,
        isWeb,
      });
    return buildMoreWorkspaces(canSee, isDirector);
  }, [user?.role, managerPerms, isDirector, isWeb]);

  const resolvedParamKey = resolveMoreWorkspaceKey(rawCategoryKey);
  const [activeKey, setActiveKey] = useState<MoreWorkspaceKey | null>(
    resolvedParamKey ?? workspaces[0]?.key ?? null,
  );

  useEffect(() => {
    if (resolvedParamKey) {
      setActiveKey(resolvedParamKey);
    } else if (!activeKey && workspaces[0]) {
      setActiveKey(workspaces[0].key);
    }
  }, [resolvedParamKey, workspaces, activeKey]);

  const openWorkspace = workspaces.find((ws) => ws.key === activeKey) ?? workspaces[0] ?? null;

  const tabOptions: AdminSegmentOption<MoreWorkspaceKey>[] = useMemo(
    () => workspaces.map((ws) => ({ key: ws.key, label: ws.label, icon: ws.icon as any })),
    [workspaces],
  );

  if (!openWorkspace) {
    return (
      <DirectorStandaloneScreen title="More">
        <View style={{ flex: 1, justifyContent: 'center', padding: ADMIN_SPACING.xl }}>
          <AdminEmptyState
            icon="grid"
            title="Workspace not available"
            description="You do not have permission to access this workspace."
            action={{ label: 'Back to More', onPress: () => router.replace('/(director)/more' as any) }}
          />
        </View>
      </DirectorStandaloneScreen>
    );
  }

  const liveGroups = openWorkspace.groups
    .map((g) => ({ ...g, items: g.items.filter((i) => !i.soon) }))
    .filter((g) => g.items.length > 0);

  return (
    <DirectorStandaloneScreen
      title={openWorkspace.label}
      subtitle={openWorkspace.description}
      headerBottom={
        tabOptions.length > 1 ? (
          <View style={s.tabBarWrap}>
            <AdminSegmentedControl
              options={tabOptions}
              value={openWorkspace.key}
              onChange={(key) => {
                Haptics.selectionAsync();
                setActiveKey(key);
              }}
              scrollable
            />
          </View>
        ) : undefined
      }
    >
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={[s.scrollContent, { paddingBottom: insets.bottom + 40 }]}
      >
        {liveGroups.map((group) => (
          <View key={group.label}>
            <AdminSectionHeading title={group.label} variant="overline" />
            <AdminCard padded={false}>
              {group.items.map((item, i) => (
                <SectionRow
                  key={item.label}
                  item={item}
                  isLast={i === group.items.length - 1}
                />
              ))}
            </AdminCard>
          </View>
        ))}
      </ScrollView>
    </DirectorStandaloneScreen>
  );
}

const s = StyleSheet.create({
  tabBarWrap: {
    paddingHorizontal: ADMIN_SPACING.lg,
    paddingBottom: ADMIN_SPACING.sm,
  },
  scrollContent: {
    paddingHorizontal: ADMIN_SPACING.lg,
    paddingTop: ADMIN_SPACING.md,
    gap: ADMIN_SPACING.xl,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: ADMIN_SPACING.md,
    paddingHorizontal: ADMIN_SPACING.lg,
    paddingVertical: 14,
    backgroundColor: ADMIN_COLORS.surface,
  },
  rowBorder: {
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: ADMIN_COLORS.borderSubtle,
  },
  rowIcon: {
    width: 36,
    height: 36,
    borderRadius: ADMIN_RADII.sm + 2,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: ADMIN_COLORS.brandSoft,
  },
  rowLabel: { fontSize: 15, fontWeight: '600', color: ADMIN_COLORS.ink },
  rowSub:   { fontSize: 12, color: ADMIN_COLORS.inkMuted, marginTop: 2 },
});
