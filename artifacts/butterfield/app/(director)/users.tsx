import { Feather } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { Redirect, router, useLocalSearchParams } from 'expo-router';
import { PeopleTabs, type PeopleTab } from '@/components/director/PeopleTabs';
import React, { useEffect, useState } from 'react';
import type { ComponentProps } from 'react';
import { AddressSearchInput } from '@/components/AddressSearchInput';
import {
  ActivityIndicator, Alert, FlatList, KeyboardAvoidingView, Linking, Modal,
  Platform, Pressable, RefreshControl, ScrollView, Share, StatusBar, StyleSheet,
  Switch, Text, TextInput, View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRefreshControl } from '@/hooks/useRefreshControl';
import { DirectorTabScreen } from '@/components/DirectorTabScreen';
import { keepPreviousData, useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import type { AccessRole, DeletedAccount, DirectorStaffMember, DirectorUserSummary, LoginHistoryEntry, ShopDisplayUser, StaffInviteToken, StaffLeaveRequest, StaffShift, StaffStoreAssignment, StoreSummary, WholesaleAccount, WholesaleCard } from '@/lib/api';
import { useAuth } from '@/context/AuthContext';
import { CrmCustomersTab } from '@/components/director';
import { PeopleDirectoryRow, PeopleSearchBar, PeopleDirectoryState } from '@/components/director/PeopleDirectoryComponents';
import { StaffProfileModal, WholesaleDetailModal, CreateUserModal, ShopDisplayDetailModal } from '@/components/director';
import { styles, modal, wdl } from '@/components/director/usersStyles';
import { DirectorEmptyState } from '@/components/DirectorEmptyState';
import { BG, CARD, BLUE, NAVY, TEXT, MUTED, BORDER, GREEN, AMBER, RED, BLUE_SOFT, GREEN_SOFT, AMBER_SOFT, NAVY_SOFT, RED_SOFT, TRACK } from '@/components/director/kit/theme';
import { Button, Card, FormCard, Row, TextField } from '@/components/director/kit';

type FeatherIconName = ComponentProps<typeof Feather>['name'];
type InputKeyboardType = ComponentProps<typeof TextInput>['keyboardType'];
const ROLE_COLORS: Record<string, { bg: string; text: string }> = {
  customer:  { bg: BLUE_SOFT, text: BLUE },
  staff:     { bg: NAVY_SOFT, text: NAVY },
  manager:   { bg: BLUE_SOFT, text: BLUE },
  wholesale: { bg: GREEN_SOFT, text: GREEN },
  director:  { bg: AMBER_SOFT, text: AMBER },
  master:    { bg: TRACK, text: NAVY },
  shop_display: { bg: BLUE_SOFT, text: BLUE },
};
const ACCESS_ROLE_OPTIONS: { key: AccessRole; label: string }[] = [
  { key: 'manager', label: 'Manager' },
  { key: 'supervisor', label: 'Supervisor' },
  { key: 'store_manager', label: 'Store Manager' },
  { key: 'area_manager', label: 'Area Manager' },
  { key: 'director', label: 'Director' },
  { key: 'master', label: 'Master' },
];

function initials(name: string): string {
  return name.split(' ').map(n => n[0]).join('').toUpperCase().slice(0, 2);
}
function fmtDateTime(dateStr: string | null | undefined): string {
  if (!dateStr) return '—';
  const d = new Date(dateStr);
  if (isNaN(d.getTime())) return '—';
  const date = d.toLocaleDateString([], { day: 'numeric', month: 'short', year: 'numeric' });
  const time = d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: true });
  return `${date} at ${time}`;
}

function getErrorMessage(error: unknown, fallback = 'Something went wrong.') {
  return error instanceof Error ? error.message : fallback;
}

function getUserRoleLabel(user: DirectorUserSummary): string {
  if (user.role === 'manager') return user.staffProfile?.position?.trim() || 'Manager';
  if (user.role === 'shop_display') return 'POS Screen';
  if (user.role === 'master') return 'Master';
  if (user.role === 'director') return 'Director';
  if (user.role === 'staff') return 'Staff';
  if (user.role === 'wholesale') return 'Wholesale';
  return 'Customer';
}

type CreateType = 'staff' | 'wholesale' | 'shop_display';
type UsersMode = 'wholesale' | 'staff' | 'pos' | 'deleted';

export function DirectorUsersScreen({ modeOverride }: { modeOverride?: UsersMode } = {}) {
  const params = useLocalSearchParams<{ mode?: string; tab?: string; staffId?: string }>();
  const routeMode = params.mode === 'wholesale' || params.mode === 'staff' || params.mode === 'pos' || params.mode === 'deleted'
    ? params.mode
    : undefined;
  const screenMode = modeOverride ?? routeMode;
  const wholesaleMode = screenMode === 'wholesale';
  const staffMode = screenMode === 'staff';
  const dedicatedPos = screenMode === 'pos';
  const deletedMode = screenMode === 'deleted';
  const dedicatedMode = Boolean(screenMode);
  const insets = useSafeAreaInsets();
  const qc = useQueryClient();
  const paramTab: PeopleTab | undefined = params.tab === 'Staff' || params.tab === 'Customers' || params.tab === 'Devices' ? params.tab : undefined;
  const [tab, setTab] = useState<PeopleTab>(paramTab ?? (screenMode ? 'Staff' : 'Customers'));
  useEffect(() => { if (paramTab) setTab(paramTab); }, [paramTab]);
  const { user: viewer } = useAuth();
  const viewerIsDirector = viewer?.role === 'director' || viewer?.role === 'master';
  // POS devices: the dedicated address, or the Devices tab (Director/Master only).
  const posMode = dedicatedPos || (!dedicatedMode && tab === 'Devices' && viewerIsDirector);
  const [createType, setCreateType] = useState<CreateType>('staff');
  const [showCreate, setShowCreate] = useState(false);
  const [selectedWholesaleUser, setSelectedWholesaleUser] = useState<DirectorUserSummary | null>(null);
  const [selectedStaffId, setSelectedStaffId] = useState<string | null>(null);
  const [selectedShopDisplayUser, setSelectedShopDisplayUser] = useState<ShopDisplayUser | null>(null);
  const [showTerminated, setShowTerminated] = useState(false);
  const [search, setSearch] = useState('');
  useEffect(() => {
    if (params.staffId) setSelectedStaffId(params.staffId);
  }, [params.staffId]);
  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ['director-users', showTerminated, search],
    queryFn: () => api.director.users({ includeTerminated: showTerminated, search }),
    placeholderData: keepPreviousData,
  });
  const { refreshing, onRefresh } = useRefreshControl(refetch);
  const allUsers: DirectorUserSummary[] = data?.data ?? [];
  const isStaffView = staffMode || (!dedicatedMode && tab === 'Staff');
  const filtered = allUsers.filter((u) => {
    if (showTerminated) {
      if (!isStaffView) return false;
      return (u.role === 'staff' || u.role === 'manager') && u.status === 'inactive';
    }
    if (wholesaleMode) return u.role === 'wholesale';
    if (staffMode)     return (u.role === 'staff' || u.role === 'manager' || u.role === 'director' || u.role === 'master') && u.status !== 'inactive';
    if (posMode)       return u.role === 'shop_display';
    if (tab === 'Staff')     return (u.role === 'staff' || u.role === 'manager' || u.role === 'director' || u.role === 'master') && u.status !== 'inactive';
    return false;
  });
  // ── Deleted accounts ───────────────────────────────────────────────────────
  const { data: deletedData, isLoading: deletedLoading, refetch: refetchDeleted } = useQuery({
    queryKey: ['director-deleted-accounts'],
    queryFn:  () => api.director.deletedAccounts(),
    enabled:  deletedMode,
  });
  const deletedAccounts: DeletedAccount[] = deletedData?.data ?? [];
  const restoreMut = useMutation({
    mutationFn: (id: string) => api.director.restoreAccount(id),
    onSuccess: () => {
      refetchDeleted();
      qc.invalidateQueries({ queryKey: ['director-users'] });
      Alert.alert('Restored', 'Account has been restored successfully.');
    },
    onError: (e) => Alert.alert('Error', getErrorMessage(e, 'Failed to restore account.')),
  });
  const reinstateMut = useMutation({
    mutationFn: (id: string) => api.director.reinstateStaff(id),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['director-users'] });
      Alert.alert('Reinstated', 'Staff member has been reinstated and approved.');
    },
    onError: (e) => Alert.alert('Error', getErrorMessage(e, 'Failed to reinstate staff member.')),
  });
  // ── Staff invite state ─────────────────────────────────────────────────────
  const [showInviteModal, setShowInviteModal] = useState(false);
  const [inviteGenerating, setInviteGenerating] = useState(false);
  const [generatedInvite, setGeneratedInvite] = useState<{ token: string; expiresAt: string; note?: string } | null>(null);
  const [inviteNote, setInviteNote] = useState('');
  const [copiedInvite, setCopiedInvite] = useState(false);
  const { data: invitesData, refetch: refetchInvites } = useQuery({
    queryKey: ['director-staff-invites'],
    queryFn: () => api.director.listStaffInvites(),
    enabled: showInviteModal,
    staleTime: 0,
  });
  const activeInvites: StaffInviteToken[] = (invitesData?.data ?? []).filter((invite) => !invite.usedAt && new Date(invite.expiresAt) > new Date());

  async function handleGenerateInvite() {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    setInviteGenerating(true);
    try {
      const res = await api.director.generateStaffInvite({ note: inviteNote.trim() || undefined, expiryDays: 7 });
      setGeneratedInvite(res.data);
      await refetchInvites();
      setInviteNote('');
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    } catch (error) {
      Alert.alert('Error', getErrorMessage(error, 'Failed to generate invite.'));
    } finally {
      setInviteGenerating(false);
    }
  }

  async function handleRevokeInvite(id: string) {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    try {
      await api.director.revokeStaffInvite(id);
      if (generatedInvite) {
        const inv = (invitesData?.data ?? []).find((invite) => invite.id === id);
        if (inv && inv.token === generatedInvite.token) setGeneratedInvite(null);
      }
      await refetchInvites();
    } catch (error) {
      Alert.alert('Error', getErrorMessage(error, 'Failed to revoke invite.'));
    }
  }

  const openCreate = (type: CreateType) => {
    setCreateType(type); setShowCreate(true); Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
  };
  useEffect(() => {
    if (!isStaffView) setShowTerminated(false);
  }, [isStaffView]);
  const approveStaff = async (userId: string, approved: boolean) => {
    try {
      await api.director.approveStaff(userId, approved);
      await qc.invalidateQueries({ queryKey: ['director-users'] });
    } catch (error) { Alert.alert('Error', getErrorMessage(error)); }
  };
  const handleRefreshUsers = async () => {
    await qc.invalidateQueries({ queryKey: ['director-users'] });
  };
  const canGoBack = router.canGoBack();
  if (!dedicatedMode && params.tab === 'Wholesale') return <Redirect href={'/director-wholesale-accounts' as any} />;

  return (
    <DirectorTabScreen
      title={deletedMode ? 'Deleted Accounts' : wholesaleMode ? 'Wholesale Accounts' : staffMode ? 'Staff Accounts' : dedicatedPos ? 'POS Screens' : 'People'}
      backgroundColor={BG}
      headerBackgroundColor={BG}
      headerLeft={(dedicatedMode || deletedMode) && canGoBack ? (
        <Pressable
          onPress={() => { Haptics.selectionAsync(); router.back(); }}
          style={{ width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' }}
          hitSlop={12}
        >
          <Feather name="arrow-left" size={20} color={NAVY} />
        </Pressable>
      ) : undefined}
      headerBottom={!dedicatedMode ? (
        <PeopleTabs value={tab} onChange={(next) => (next === 'Roles' ? router.push('/director-settings-managers' as any) : setTab(next))} />
      ) : undefined}
    >
      {/* Add strip — only shown for Staff/Wholesale/POS, not Customers or Deleted */}
      {!deletedMode && (dedicatedMode || tab !== 'Customers') && (
      <View style={{ backgroundColor: CARD, borderBottomWidth: 1, borderBottomColor: BORDER }}>
        <PeopleSearchBar value={search} onChangeText={setSearch} />
        {!showTerminated && (
          <View style={[styles.addStrip, { borderTopColor: BORDER }]}>
            <Text style={[styles.addStripLabel, { color: MUTED }]}>Add new:</Text>
            {wholesaleMode && (
              <Pressable onPress={() => openCreate('wholesale')} style={[styles.addBtn, { backgroundColor: GREEN_SOFT }]}>
                <Feather name="briefcase" size={13} color={GREEN} />
                <Text style={[styles.addBtnText, { color: GREEN }]}>Wholesale Account</Text>
              </Pressable>
            )}
            {(staffMode || (!dedicatedMode && tab === 'Staff')) && (
              <>
                <Pressable onPress={() => openCreate('staff')} style={[styles.addBtn, { backgroundColor: NAVY_SOFT }]}>
                  <Feather name="user-plus" size={13} color={NAVY} />
                  <Text style={[styles.addBtnText, { color: NAVY }]}>Staff Member</Text>
                </Pressable>
                <Pressable
                  onPress={() => { setShowInviteModal(true); setGeneratedInvite(null); Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); }}
                  style={[styles.addBtn, { backgroundColor: BLUE_SOFT }]}
                >
                  <Feather name="link" size={13} color={BLUE} />
                  <Text style={[styles.addBtnText, { color: BLUE }]}>Invite Link</Text>
                </Pressable>
              </>
            )}
            {posMode && (
              <Pressable onPress={() => openCreate('shop_display')} style={[styles.addBtn, { backgroundColor: BLUE_SOFT }]}>
                <Feather name="monitor" size={13} color={BLUE} />
                <Text style={[styles.addBtnText, { color: BLUE }]}>POS Screen</Text>
              </Pressable>
            )}
          </View>
        )}
        {/* Active / Terminated filter chips — only on Staff tab */}
        {isStaffView && !posMode && (
          <View style={{ flexDirection: 'row', gap: 8, paddingHorizontal: 16, paddingVertical: 10 }}>
            <Pressable
              onPress={() => { setShowTerminated(false); Haptics.selectionAsync(); }}
              style={{
                flexDirection: 'row', alignItems: 'center', gap: 5,
                paddingHorizontal: 12, paddingVertical: 6, borderRadius: 20,
                backgroundColor: !showTerminated ? NAVY_SOFT : TRACK,
                borderWidth: 1, borderColor: !showTerminated ? NAVY : BORDER,
              }}
            >
              <Feather name="check-circle" size={12} color={!showTerminated ? NAVY : MUTED} />
              <Text style={{ fontSize: 12, fontWeight: '600', color: !showTerminated ? NAVY : MUTED }}>Active</Text>
            </Pressable>
            <Pressable
              onPress={() => { setShowTerminated(true); Haptics.selectionAsync(); }}
              style={{
                flexDirection: 'row', alignItems: 'center', gap: 5,
                paddingHorizontal: 12, paddingVertical: 6, borderRadius: 20,
                backgroundColor: showTerminated ? RED_SOFT : TRACK,
                borderWidth: 1, borderColor: showTerminated ? RED : BORDER,
              }}
            >
              <Feather name="user-x" size={12} color={showTerminated ? RED : MUTED} />
              <Text style={{ fontSize: 12, fontWeight: '600', color: showTerminated ? RED : MUTED }}>Terminated</Text>
            </Pressable>
          </View>
        )}
      </View>
      )}
      {deletedMode ? (
        deletedLoading ? (
          <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
            <ActivityIndicator color={RED} />
          </View>
        ) : (
          <FlatList
            data={deletedAccounts}
            keyExtractor={(a) => a.id}
            refreshControl={<RefreshControl refreshing={false} onRefresh={refetchDeleted} tintColor={RED} />}
            contentContainerStyle={{ padding: 16, gap: 10, paddingBottom: 100 }}
            showsVerticalScrollIndicator={false}
            ListHeaderComponent={
              deletedAccounts.length > 0 ? (
                <Text style={{ fontSize: 12, color: MUTED, marginBottom: 4 }}>
                  Accounts are permanently removed after 30 days. Restore to reactivate.
                </Text>
              ) : null
            }
            ListEmptyComponent={
              <View style={{ alignItems: 'center', marginTop: 80, gap: 12 }}>
                <Feather name="trash-2" size={40} color={MUTED} />
                <Text style={{ color: MUTED, fontWeight: '500', fontSize: 15 }}>No deleted accounts</Text>
                <Text style={{ color: MUTED, fontSize: 13, textAlign: 'center', paddingHorizontal: 32 }}>
                  Deleted customer and staff accounts will appear here for 30 days.
                </Text>
              </View>
            }
            renderItem={({ item: a }) => {
              const roleColors = ROLE_COLORS[a.role] ?? { bg: BG, text: MUTED };
              return (
                <Card style={{ padding: 0, overflow: 'hidden' }}>
                  <View style={styles.userTop}>
                    <View style={[styles.avatar, { backgroundColor: TRACK }]}>
                      <Text style={[styles.avatarText, { color: MUTED }]}>{initials(a.name)}</Text>
                    </View>
                    <View style={{ flex: 1, gap: 3 }}>
                      <View style={styles.nameRow}>
                        <Text style={styles.userName}>{a.name}</Text>
                        <View style={[styles.rolePill, { backgroundColor: roleColors.bg }]}>
                          <Text style={[styles.rolePillText, { color: roleColors.text }]}>{a.role}</Text>
                        </View>
                      </View>
                      <Text style={styles.userEmail}>{a.email}</Text>
                      <Text style={styles.userDate}>Deleted {fmtDateTime(a.deletedAt)}</Text>
                    </View>
                  </View>
                  <View style={[styles.subRow, { borderTopColor: BORDER, justifyContent: 'flex-end' }]}>
                    <Pressable
                      onPress={() => {
                        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
                        Alert.alert(
                          'Restore Account',
                          `Restore ${a.name}'s account? They will be able to log in again.`,
                          [
                            { text: 'Cancel', style: 'cancel' },
                            { text: 'Restore', onPress: () => restoreMut.mutate(a.id) },
                          ],
                        );
                      }}
                      style={{ flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 14, paddingVertical: 7, borderRadius: 10, backgroundColor: GREEN_SOFT }}
                    >
                      <Feather name="refresh-cw" size={13} color={GREEN} />
                      <Text style={{ fontSize: 13, fontWeight: '600', color: GREEN }}>Restore</Text>
                    </Pressable>
                  </View>
                </Card>
              );
            }}
          />
        )
      ) : !dedicatedMode && tab === 'Customers' ? (
        <CrmCustomersTab />
      ) : isLoading ? (
        <PeopleDirectoryState title="Loading people" loading />
      ) : isError ? (
        <PeopleDirectoryState title="People could not be loaded" description="Check the connection and try again." onRetry={() => { void refetch(); }} />
      ) : (
        <ScrollView
          showsVerticalScrollIndicator={false}
          contentContainerStyle={{ paddingHorizontal: 16, paddingTop: 8, paddingBottom: 120 }}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={BLUE} />}
        >
          {filtered.length === 0 ? (
            <DirectorEmptyState icon="users" title="No users in this category" />
          ) : (
            <Card style={{ overflow: 'hidden' }}>
              {filtered.map((user, index) => {
                const isLast = index === filtered.length - 1;
                const roleLabel = getUserRoleLabel(user);
                const sp = user.staffProfile;
                const wa = user.wholesaleAccount;
                const isPendingStaff = !!(sp && !sp.approvedByAdmin);
                const canOpenStaff = user.role === 'staff' || user.role === 'manager' || user.role === 'director' || user.role === 'master';

                // Status badge values
                let statusBg = TRACK, statusText = MUTED, statusLabel = '';
                if (sp) {
                  if (showTerminated) {
                    statusBg  = RED_SOFT; statusText = RED; statusLabel = 'Terminated';
                  } else {
                    statusBg  = sp.approvedByAdmin ? GREEN_SOFT : AMBER_SOFT;
                    statusText = sp.approvedByAdmin ? GREEN : AMBER;
                    statusLabel = sp.approvedByAdmin ? 'Approved' : 'Pending';
                  }
                } else if (wa) {
                  statusBg  = wa.status === 'approved' ? GREEN_SOFT : wa.status === 'rejected' ? RED_SOFT : AMBER_SOFT;
                  statusText = wa.status === 'approved' ? GREEN : wa.status === 'rejected' ? RED : AMBER;
                  statusLabel = wa.status === 'approved' ? (wa.isSuspended ? 'Suspended' : 'Approved') : wa.status === 'rejected' ? 'Rejected' : 'Pending';
                  if (wa.isSuspended) { statusBg = RED_SOFT; statusText = RED; }
                } else if (user.role === 'shop_display') {
                  statusBg  = user.status === 'active' ? GREEN_SOFT : RED_SOFT;
                  statusText = user.status === 'active' ? GREEN : RED;
                  statusLabel = user.status === 'active' ? 'Active' : 'Inactive';
                }

                const handlePress = () => {
                  Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                  if (wa) setSelectedWholesaleUser(user);
                  else if (canOpenStaff) setSelectedStaffId(user.id);
                  else if (user.role === 'shop_display') setSelectedShopDisplayUser(user as unknown as ShopDisplayUser);
                };

                return (
                  <View
                    key={user.id}
                    style={{ borderBottomWidth: isLast ? 0 : 1, borderBottomColor: BORDER }}
                  >
                    <PeopleDirectoryRow
                      name={user.name}
                      detail={`${roleLabel}${wa ? ` · ${wa.companyName}` : ''}${sp ? ` · ${sp.position ?? ''}` : ''}`}
                      meta={user.email}
                      badge={!isPendingStaff ? statusLabel : undefined}
                      badgeColor={statusText}
                      showSeparator={false}
                      onPress={handlePress}
                    />

                    {/* Approve / Remove buttons for pending staff */}
                    {isPendingStaff && !showTerminated && (
                      <View style={{ flexDirection: 'row', gap: 10, marginTop: 14 }}>
                        <Button title="Approve" onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium); approveStaff(user.id, true); }} />
                        <Button title="Remove" kind="danger" onPress={() => {
                          Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
                          Alert.alert('Remove Staff Member', `Archive ${user.name}'s account? They will be removed from the staff list and blocked from logging in.`, [
                            { text: 'Cancel', style: 'cancel' },
                            { text: 'Remove', style: 'destructive', onPress: async () => {
                              try { await api.director.terminateStaff(user.id); await qc.invalidateQueries({ queryKey: ['director-users'] }); }
                              catch (error) { Alert.alert('Error', getErrorMessage(error)); }
                            }},
                          ]);
                        }} />
                      </View>
                    )}
                    {/* Reinstate button for terminated staff */}
                    {showTerminated && (
                      <View style={{ flexDirection: 'row', gap: 10, marginTop: 14 }}>
                        <Button title="Reinstate" icon="user-check" kind="secondary" onPress={() => {
                          Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
                          Alert.alert('Reinstate Staff Member', `Reinstate ${user.name}? Their account will be reactivated and they'll be able to log in again.`,
                            [{ text: 'Cancel', style: 'cancel' }, { text: 'Reinstate', onPress: () => reinstateMut.mutate(user.id) }]);
                        }} />
                      </View>
                    )}
                  </View>
                );
              })}
            </Card>
          )}
        </ScrollView>
      )}
      <CreateUserModal
        visible={showCreate}
        type={createType}
        onClose={() => setShowCreate(false)}
        onSuccess={() => {
          setShowCreate(false);
          qc.invalidateQueries({ queryKey: ['director-users'] });
          Alert.alert('Account created', `The new ${createType} account is ready to use.`);
        }}
      />
      <WholesaleDetailModal
        visible={!!selectedWholesaleUser}
        user={selectedWholesaleUser}
        wa={selectedWholesaleUser?.wholesaleAccount ?? null}
        onClose={() => setSelectedWholesaleUser(null)}
        onRefresh={handleRefreshUsers}
        onDelete={() => { setSelectedWholesaleUser(null); handleRefreshUsers(); }}
      />
      <StaffProfileModal
        visible={!!selectedStaffId}
        userId={selectedStaffId}
        onClose={() => setSelectedStaffId(null)}
        onRefresh={handleRefreshUsers}
        onDelete={() => { setSelectedStaffId(null); handleRefreshUsers(); }}
      />
      <ShopDisplayDetailModal
        visible={!!selectedShopDisplayUser}
        user={selectedShopDisplayUser}
        onClose={() => setSelectedShopDisplayUser(null)}
        onRefresh={handleRefreshUsers}
      />
      {/* ── Staff Invite Modal ──────────────────────────────────────────── */}
      <Modal
        visible={showInviteModal}
        animationType="slide"
        presentationStyle="pageSheet"
        onRequestClose={() => setShowInviteModal(false)}
      >
        <View style={{ flex: 1, backgroundColor: BG }}>
          {/* Header */}
          <View style={{ backgroundColor: BG, paddingTop: 18, paddingBottom: 14, paddingHorizontal: 18, flexDirection: 'row', alignItems: 'center', gap: 12, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: BORDER }}>
            <View style={{ flex: 1 }}>
              <Text style={{ color: TEXT, fontSize: 18, fontWeight: '700' }}>Staff Invite Link</Text>
              <Text style={{ color: MUTED, fontSize: 13, marginTop: 2 }}>
                Generate a single-use code for new staff to register
              </Text>
            </View>
            <Pressable onPress={() => setShowInviteModal(false)} hitSlop={12}>
              <Feather name="x" size={22} color={MUTED} />
            </Pressable>
          </View>

          <ScrollView style={{ backgroundColor: BG }} contentContainerStyle={{ padding: 18, gap: 14 }} showsVerticalScrollIndicator={false}>
            <FormCard title="Generate new code">
              <TextField label="Note (optional)" value={inviteNote} onChangeText={setInviteNote} placeholder="e.g. For Sam — weekend barista" />
              <Button title="Generate code" icon="link" onPress={handleGenerateInvite} loading={inviteGenerating} disabled={inviteGenerating} />
            </FormCard>

            {/* Generated code display */}
            {generatedInvite && (
              <FormCard title="Invite code created">
                <Card style={{ backgroundColor: GREEN_SOFT, paddingVertical: 16, alignItems: 'center' }}>
                  <Text style={{ fontSize: 26, fontWeight: '800', color: TEXT, letterSpacing: 3, fontFamily: Platform.OS === 'ios' ? 'Menlo' : 'monospace' }}>
                    {generatedInvite.token}
                  </Text>
                  <Text style={{ fontSize: 12, color: MUTED, marginTop: 6 }}>
                    Expires {new Date(generatedInvite.expiresAt).toLocaleDateString('en-AU', { day: 'numeric', month: 'short', year: 'numeric' })}
                  </Text>
                </Card>
                {generatedInvite.note ? (
                  <Text style={{ fontSize: 13, color: MUTED, textAlign: 'center' }}>Note: {generatedInvite.note}</Text>
                ) : null}
                <Button title="Share invite" icon="share-2" onPress={async () => {
                  await Share.share({ message: `You've been invited to join Butterfield Cookies staff!\n\nYour registration code is:\n\n${generatedInvite.token}\n\nOpen the Butterfield app → Staff Login → "Register with invite code" and enter this code. It expires in 7 days.` });
                  Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                }} />
              </FormCard>
            )}

            {/* Active invites list */}
            {activeInvites.length > 0 && (
              <FormCard title={`Active codes (${activeInvites.length})`}>
                <Card>{activeInvites.map((inv, index) => (
                  <Row key={inv.id} first={index === 0} title={inv.token}
                    subtitle={`${inv.note ? `${inv.note} · ` : ''}Expires ${new Date(inv.expiresAt).toLocaleDateString('en-AU', { day: 'numeric', month: 'short' })}`}
                    icon="link" right={<Pressable onPress={() => Alert.alert('Revoke code?', `Revoke invite code ${inv.token}? Staff will not be able to register with it.`, [
                      { text: 'Cancel', style: 'cancel' },
                      { text: 'Revoke', style: 'destructive', onPress: () => handleRevokeInvite(inv.id) },
                    ])} accessibilityLabel={`Revoke invite ${inv.token}`}><Feather name="trash-2" size={16} color={RED} /></Pressable>} />
                ))}</Card>
              </FormCard>
            )}

            {/* Instructions */}
            <FormCard title="How it works">
              {[
                'Generate a code and share it with your new staff member',
                'They open the app → Staff Login → "Register with invite code"',
                'They enter the code and fill in their details',
                'Their account is created pending your approval in the Staff tab',
              ].map((step, i) => (
                <Row key={i} title={`${i + 1}. ${step}`} icon="check-circle" first={i === 0} />
              ))}
            </FormCard>
          </ScrollView>
        </View>
      </Modal>
    </DirectorTabScreen>
  );
}

export default DirectorUsersScreen;
