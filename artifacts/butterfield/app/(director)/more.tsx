import { Feather } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { router } from '@/lib/directorRouter';
import React, { useMemo, useState } from 'react';
import { useAuth } from '@/context/AuthContext';
import {
  Alert, Platform, Pressable, ScrollView, StyleSheet, Text, View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { DirectorTabScreen } from '@/components/DirectorTabScreen';
import {
  AdminCard,
  AdminSectionHeading,
  AdminSegmentedControl,
  type AdminSegmentOption,
} from '@/components/director';
import {
  ADMIN_COLORS,
  ADMIN_RADII,
  ADMIN_SPACING,
  BLUE,
  GOLD,
  RED,
} from '@/components/director/directorColors';
import {
  buildMoreWorkspaces,
  hasDirectorPermission,
  type MoreWorkspace,
  type MoreWorkspaceKey,
  type WorkspaceNavItem,
} from '@/lib/directorNavigation';

const OBSIDIAN = '#0A0A0A';

type FilterKey = 'all' | MoreWorkspaceKey;

function WorkspaceRow({ item, isLast }: { item: WorkspaceNavItem; isLast: boolean }) {
  return (
    <Pressable
      onPress={() => {
        Haptics.selectionAsync();
        item.onPress?.();
      }}
      style={({ pressed }) => [
        s.row,
        !isLast && s.rowBorder,
        pressed && { backgroundColor: ADMIN_COLORS.surfaceSubtle },
      ]}
    >
      <View style={[s.iconWrap, { backgroundColor: ADMIN_COLORS.brandSoft }]}>
        <Feather name={item.icon as any} size={17} color={BLUE} />
      </View>
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={s.rowLabel} numberOfLines={1}>{item.label}</Text>
        <Text style={s.rowSub} numberOfLines={1}>{item.sub}</Text>
      </View>
      <Feather name="chevron-right" size={16} color={ADMIN_COLORS.inkFaint} />
    </Pressable>
  );
}

function WorkspaceSection({ workspace }: { workspace: MoreWorkspace }) {
  const liveItems = workspace.groups.flatMap((g) => g.items).filter((i) => !i.soon);
  if (liveItems.length === 0) return null;

  return (
    <View style={s.sectionBlock}>
      <AdminSectionHeading
        title={workspace.label}
        subtitle={workspace.description}
        icon={workspace.icon as any}
        count={liveItems.length}
        actionLabel="Open"
        onAction={() => {
          Haptics.selectionAsync();
          router.push({ pathname: '/director-more-category', params: { category: workspace.key } } as any);
        }}
      />
      <AdminCard padded={false}>
        {liveItems.map((item, idx) => (
          <WorkspaceRow
            key={`${workspace.key}:${item.label}`}
            item={item}
            isLast={idx === liveItems.length - 1}
          />
        ))}
      </AdminCard>
    </View>
  );
}

export default function MoreScreen() {
  const insets = useSafeAreaInsets();
  const { user, logout } = useAuth();
  const isManager = user?.role === 'manager';
  const isDirector = !isManager;
  const isWeb = Platform.OS === 'web';

  const [selectedWorkspace, setSelectedWorkspace] = useState<FilterKey>('all');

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

  const tabOptions: AdminSegmentOption<FilterKey>[] = useMemo(() => [
    { key: 'all', label: 'All' },
    ...workspaces.map((ws) => ({
      key: ws.key as FilterKey,
      label: ws.label,
      icon: ws.icon as any,
    })),
  ], [workspaces]);

  const visibleWorkspaces = useMemo(
    () => selectedWorkspace === 'all'
      ? workspaces
      : workspaces.filter((ws) => ws.key === selectedWorkspace),
    [workspaces, selectedWorkspace],
  );

  const handleSignOut = () => {
    Haptics.selectionAsync();
    Alert.alert('Sign Out', 'Sign out of your account?', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Sign Out', style: 'destructive', onPress: () => logout() },
    ]);
  };

  return (
    <DirectorTabScreen
      title="More"
      subtitle="Workforce, finance, marketing, reports & settings"
      headerBottom={
        <View style={s.tabBarWrap}>
          <AdminSegmentedControl
            options={tabOptions}
            value={selectedWorkspace}
            onChange={(val) => {
              Haptics.selectionAsync();
              setSelectedWorkspace(val);
            }}
            scrollable
          />
        </View>
      }
    >
      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={[s.scrollContent, { paddingBottom: insets.bottom + 48 }]}
        showsVerticalScrollIndicator={false}
      >
        {visibleWorkspaces.map((ws) => (
          <WorkspaceSection key={ws.key} workspace={ws} />
        ))}

        {/* Director Vault highlight — director only */}
        {isDirector && (selectedWorkspace === 'all' || selectedWorkspace === 'finance') && (
          <Pressable
            onPress={() => { Haptics.selectionAsync(); router.push('/director-vault' as any); }}
            style={({ pressed }) => [s.vaultCard, { opacity: pressed ? 0.88 : 1 }]}
          >
            <View style={s.vaultIconWrap}>
              <Feather name="lock" size={19} color={GOLD} />
            </View>
            <View style={{ flex: 1 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <Text style={s.vaultLabel}>Director Vault</Text>
                <View style={s.vaultBadge}>
                  <Text style={s.vaultBadgeText}>DIRECTOR ONLY</Text>
                </View>
              </View>
              <Text style={s.vaultDesc}>PIN-protected recipe & cost repository</Text>
            </View>
            <Feather name="chevron-right" size={18} color={GOLD + 'AA'} />
          </Pressable>
        )}

        {/* Sign Out */}
        <Pressable
          onPress={handleSignOut}
          style={({ pressed }) => [s.signOutRow, { opacity: pressed ? 0.78 : 1 }]}
        >
          <View style={[s.iconWrap, { backgroundColor: ADMIN_COLORS.dangerBg }]}>
            <Feather name="log-out" size={17} color={RED} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={[s.rowLabel, { color: ADMIN_COLORS.dangerText }]}>Sign Out</Text>
            <Text style={s.rowSub}>{user?.email ?? ''}</Text>
          </View>
        </Pressable>

        <Text style={s.footer}>
          Butterfield {isManager ? 'Manager' : 'Director'} Portal
        </Text>
      </ScrollView>
    </DirectorTabScreen>
  );
}

const s = StyleSheet.create({
  tabBarWrap: {
    paddingHorizontal: ADMIN_SPACING.lg,
    paddingBottom: ADMIN_SPACING.sm,
  },
  scrollContent: {
    paddingHorizontal: ADMIN_SPACING.lg,
    paddingTop: ADMIN_SPACING.sm,
    gap: ADMIN_SPACING.xl,
  },
  sectionBlock: {
    gap: ADMIN_SPACING.xs,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: ADMIN_SPACING.md,
    paddingVertical: 13,
    paddingHorizontal: ADMIN_SPACING.lg,
    backgroundColor: ADMIN_COLORS.surface,
  },
  rowBorder: {
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: ADMIN_COLORS.borderSubtle,
  },
  rowLabel: {
    fontSize: 15,
    fontWeight: '600',
    color: ADMIN_COLORS.ink,
  },
  rowSub: {
    fontSize: 12,
    color: ADMIN_COLORS.inkMuted,
    marginTop: 1,
  },
  iconWrap: {
    width: 34,
    height: 34,
    borderRadius: ADMIN_RADII.sm + 1,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  vaultCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    backgroundColor: OBSIDIAN,
    borderRadius: ADMIN_RADII.lg,
    paddingVertical: 16,
    paddingHorizontal: 16,
    borderWidth: 1.5,
    borderColor: GOLD + '55',
  },
  vaultIconWrap: {
    width: 38,
    height: 38,
    borderRadius: ADMIN_RADII.sm + 2,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: GOLD + '20',
    borderWidth: 1,
    borderColor: GOLD + '55',
  },
  vaultLabel:     { fontSize: 15, fontWeight: '700', color: GOLD },
  vaultDesc:      { fontSize: 12, color: GOLD + 'AA', marginTop: 2 },
  vaultBadge:     { backgroundColor: GOLD + '22', paddingHorizontal: 7, paddingVertical: 2, borderRadius: ADMIN_RADII.pill },
  vaultBadgeText: { fontSize: 10, fontWeight: '700', color: GOLD, letterSpacing: 0.5 },
  signOutRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: ADMIN_SPACING.md,
    backgroundColor: ADMIN_COLORS.surface,
    borderRadius: ADMIN_RADII.lg,
    paddingVertical: 13,
    paddingHorizontal: ADMIN_SPACING.lg,
    borderWidth: 1,
    borderColor: ADMIN_COLORS.dangerBorder,
  },
  footer: {
    textAlign: 'center',
    fontSize: 12,
    color: ADMIN_COLORS.inkFaint,
    marginTop: ADMIN_SPACING.xs,
    marginBottom: ADMIN_SPACING.sm,
  },
});
