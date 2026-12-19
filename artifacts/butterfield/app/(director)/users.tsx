import { Feather } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { router, useLocalSearchParams } from 'expo-router';
import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Modal,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  Share,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useRefreshControl } from '@/hooks/useRefreshControl';
import { useDebouncedValue } from '@/hooks/useDebouncedValue';
import { getPeopleFilterSnapshot, patchPeopleFilterSnapshot } from '@/lib/directorFilterStore';
import { DirectorTabScreen } from '@/components/DirectorTabScreen';
import { api } from '@/lib/api';
import type {
  CrmCustomer,
  DeletedAccount,
  DirectorUserSummary,
  PeopleStaffRow,
  PeopleWholesaleRow,
  ShopDisplayUser,
  StaffInviteToken,
} from '@/lib/api';
import { CreateUserModal, ShopDisplayDetailModal } from '@/components/director';
import { styles } from '@/components/director/usersStyles';
import {
  ADMIN_COLORS,
  ADMIN_RADII,
  ADMIN_SPACING,
  BG,
  BLUE,
  BORDER,
  CARD,
  GREEN,
  MUTED,
  NAVY,
  RED,
  TEXT,
} from '@/components/director/directorColors';
import {
  AdminButton,
  AdminEmptyState,
  AdminLoadingState,
  AdminSearchFilterBar,
  AdminSegmentedControl,
} from '@/components/director/primitives';
import {
  CustomerProfileModal,
  PeopleDirectoryRow,
  StaffProfileViewModal,
  WholesaleProfileModal,
  fmtAUD,
  fmtDateTime,
  formatPaymentTerms,
  initials,
} from '@/components/director/people';

type PeopleTab = 'Customers' | 'Wholesale' | 'Staff';
type CreateType = 'staff' | 'wholesale' | 'shop_display';
type UsersMode = 'wholesale' | 'staff' | 'pos' | 'deleted';

const CUSTOMER_FILTERS = [
  { key: '', label: 'All' },
  { key: 'vip', label: 'VIP' },
  { key: 'high_spend', label: 'High Spend' },
  { key: 'inactive', label: 'Inactive' },
  { key: 'new', label: 'New' },
  { key: 'coffee_regular', label: 'Coffee' },
  { key: 'rewards_member', label: 'Rewards' },
  { key: 'delivery', label: 'Delivery' },
  { key: 'pickup', label: 'Pickup' },
  { key: 'wholesale', label: 'Wholesale' },
] as const;

const WHOLESALE_FILTERS = [
  { key: 'all', label: 'All' },
  { key: 'approved', label: 'Approved' },
  { key: 'pending', label: 'Pending' },
  { key: 'suspended', label: 'Suspended' },
  { key: 'rejected', label: 'Rejected' },
] as const;

const STAFF_FILTERS = [
  { key: 'active', label: 'Active' },
  { key: 'pending', label: 'Pending' },
  { key: 'terminated', label: 'Terminated' },
] as const;

const ROLE_COLORS: Record<string, { bg: string; text: string }> = {
  customer: { bg: '#EBF8FF', text: '#0369A1' },
  staff: { bg: '#EDE9FE', text: '#5B21B6' },
  manager: { bg: '#E0E7FF', text: '#4338CA' },
  wholesale: { bg: '#DCFCE7', text: '#166534' },
  director: { bg: '#FEF9C3', text: '#854D0E' },
  master: { bg: '#E5E7EB', text: '#111827' },
  shop_display: { bg: '#DBEAFE', text: '#1D4ED8' },
};

function getErrorMessage(error: unknown, fallback = 'Something went wrong.') {
  return error instanceof Error ? error.message : fallback;
}

function getStaffRoleLabel(user: PeopleStaffRow): string {
  if (user.role === 'manager') return user.staffProfile?.position?.trim() || 'Manager';
  if (user.role === 'master') return 'Master';
  if (user.role === 'director') return 'Director';
  return user.staffProfile?.position?.trim() || 'Staff';
}

export function DirectorUsersScreen({ modeOverride }: { modeOverride?: UsersMode } = {}) {
  const params = useLocalSearchParams<{ mode?: string; tab?: string }>();
  const routeMode =
    params.mode === 'wholesale' || params.mode === 'staff' || params.mode === 'pos' || params.mode === 'deleted'
      ? params.mode
      : undefined;
  const screenMode = modeOverride ?? routeMode;
  const posMode = screenMode === 'pos';
  const deletedMode = screenMode === 'deleted';
  const dedicatedSpecialMode = posMode || deletedMode;

  const qc = useQueryClient();

  const savedPeople = getPeopleFilterSnapshot();

  const resolveInitialTab = (): PeopleTab => {
    const raw = (params.tab ?? '').toLowerCase();
    if (raw === 'staff' || screenMode === 'staff') return 'Staff';
    if (raw === 'wholesale' || screenMode === 'wholesale') return 'Wholesale';
    if (raw === 'customers') return 'Customers';
    return savedPeople.tab;
  };

  const [tab, setTab] = useState<PeopleTab>(resolveInitialTab);
  useEffect(() => {
    const raw = (params.tab ?? '').toLowerCase();
    if (raw === 'staff') setTab('Staff');
    else if (raw === 'wholesale') setTab('Wholesale');
    else if (raw === 'customers') setTab('Customers');
  }, [params.tab]);

  // Search & filters per tab (preserved across navigation transitions)
  const [customerSearch, setCustomerSearch] = useState(savedPeople.customerSearch);
  const [customerSegment, setCustomerSegment] = useState(savedPeople.customerSegment);
  const [wholesaleSearch, setWholesaleSearch] = useState(savedPeople.wholesaleSearch);
  const [wholesaleStatus, setWholesaleStatus] = useState(savedPeople.wholesaleStatus);
  const [staffSearch, setStaffSearch] = useState(savedPeople.staffSearch);
  const [staffStatus, setStaffStatus] = useState(savedPeople.staffStatus);

  const debouncedCustomerSearch = useDebouncedValue(customerSearch, 250);
  const debouncedWholesaleSearch = useDebouncedValue(wholesaleSearch, 250);
  const debouncedStaffSearch = useDebouncedValue(staffSearch, 250);

  useEffect(() => {
    if (dedicatedSpecialMode) return;
    patchPeopleFilterSnapshot({
      tab,
      customerSearch,
      customerSegment,
      wholesaleSearch,
      wholesaleStatus,
      staffSearch,
      staffStatus,
    });
  }, [dedicatedSpecialMode, tab, customerSearch, customerSegment, wholesaleSearch, wholesaleStatus, staffSearch, staffStatus]);

  // Unified profile modal selections
  const [selectedCustomerId, setSelectedCustomerId] = useState<string | null>(null);
  const [selectedWholesaleAccountId, setSelectedWholesaleAccountId] = useState<string | null>(null);
  const [selectedStaffId, setSelectedStaffId] = useState<string | null>(null);
  const [selectedShopDisplayUser, setSelectedShopDisplayUser] = useState<ShopDisplayUser | null>(null);

  // Create & invite modal state
  const [createType, setCreateType] = useState<CreateType>('staff');
  const [showCreate, setShowCreate] = useState(false);
  const [showInviteModal, setShowInviteModal] = useState(false);
  const [inviteGenerating, setInviteGenerating] = useState(false);
  const [generatedInvite, setGeneratedInvite] = useState<{ token: string; expiresAt: string; note?: string } | null>(null);
  const [inviteNote, setInviteNote] = useState('');

  // ── Summary counts ─────────────────────────────────────────────────────────
  const { data: summaryData, refetch: refetchSummary } = useQuery({
    queryKey: ['people-summary'],
    queryFn: () => api.director.people.summary(),
    enabled: !dedicatedSpecialMode,
    staleTime: 30_000,
  });
  const summary = summaryData?.data;

  // ── Customers directory query ──────────────────────────────────────────────
  const {
    data: customersData,
    isLoading: customersLoading,
    refetch: refetchCustomers,
  } = useQuery({
    queryKey: ['director-customers', debouncedCustomerSearch, customerSegment],
    queryFn: () =>
      api.director.customers.list({
        search: debouncedCustomerSearch.trim() || undefined,
        segment: customerSegment || undefined,
      }),
    enabled: !dedicatedSpecialMode && tab === 'Customers',
    staleTime: 30_000,
    placeholderData: keepPreviousData,
  });
  const customers: CrmCustomer[] = customersData?.data ?? [];

  // ── Wholesale directory query ──────────────────────────────────────────────
  const {
    data: wholesaleData,
    isLoading: wholesaleLoading,
    refetch: refetchWholesale,
  } = useQuery({
    queryKey: ['people-wholesale-list', debouncedWholesaleSearch, wholesaleStatus],
    queryFn: () =>
      api.director.people.wholesaleList({
        search: debouncedWholesaleSearch.trim() || undefined,
        status: wholesaleStatus,
      }),
    enabled: !dedicatedSpecialMode && tab === 'Wholesale',
    staleTime: 30_000,
    placeholderData: keepPreviousData,
  });
  const wholesaleAccounts: PeopleWholesaleRow[] = wholesaleData?.data ?? [];

  // ── Staff directory query ──────────────────────────────────────────────────
  const {
    data: staffData,
    isLoading: staffLoading,
    refetch: refetchStaff,
  } = useQuery({
    queryKey: ['people-staff-list', debouncedStaffSearch, staffStatus],
    queryFn: () =>
      api.director.people.staffList({
        search: debouncedStaffSearch.trim() || undefined,
        status: staffStatus,
      }),
    enabled: !dedicatedSpecialMode && tab === 'Staff',
    staleTime: 30_000,
    placeholderData: keepPreviousData,
  });
  const staffMembers: PeopleStaffRow[] = staffData?.data ?? [];

  // ── POS screens query (dedicated posMode) ──────────────────────────────────
  const {
    data: posUsersData,
    isLoading: posLoading,
    refetch: refetchPos,
  } = useQuery({
    queryKey: ['director-users', 'pos'],
    queryFn: () => api.director.users({ includeTerminated: false }),
    enabled: posMode,
  });
  const posUsers: DirectorUserSummary[] = (posUsersData?.data ?? []).filter((u) => u.role === 'shop_display');

  // ── Deleted accounts query (dedicated deletedMode) ─────────────────────────
  const {
    data: deletedData,
    isLoading: deletedLoading,
    refetch: refetchDeleted,
  } = useQuery({
    queryKey: ['director-deleted-accounts'],
    queryFn: () => api.director.deletedAccounts(),
    enabled: deletedMode,
  });
  const deletedAccounts: DeletedAccount[] = deletedData?.data ?? [];

  // ── Staff invites ──────────────────────────────────────────────────────────
  const { data: invitesData, refetch: refetchInvites } = useQuery({
    queryKey: ['director-staff-invites'],
    queryFn: () => api.director.listStaffInvites(),
    enabled: showInviteModal,
    staleTime: 0,
  });
  const activeInvites: StaffInviteToken[] = (invitesData?.data ?? []).filter(
    (invite) => !invite.usedAt && new Date(invite.expiresAt) > new Date(),
  );

  const restoreMut = useMutation({
    mutationFn: (id: string) => api.director.restoreAccount(id),
    onSuccess: () => {
      refetchDeleted();
      qc.invalidateQueries({ queryKey: ['people-summary'] });
      Alert.alert('Restored', 'Account has been restored successfully.');
    },
    onError: (e) => Alert.alert('Error', getErrorMessage(e, 'Failed to restore account.')),
  });

  const reinstateMut = useMutation({
    mutationFn: (id: string) => api.director.reinstateStaff(id),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['people-staff-list'] });
      qc.invalidateQueries({ queryKey: ['people-summary'] });
      Alert.alert('Reinstated', 'Staff member has been reinstated and approved.');
    },
    onError: (e) => Alert.alert('Error', getErrorMessage(e, 'Failed to reinstate staff member.')),
  });

  const refreshActiveTab = async () => {
    await refetchSummary();
    if (posMode) await refetchPos();
    else if (deletedMode) await refetchDeleted();
    else if (tab === 'Customers') await refetchCustomers();
    else if (tab === 'Wholesale') await refetchWholesale();
    else if (tab === 'Staff') await refetchStaff();
  };

  const { refreshing, onRefresh } = useRefreshControl(refreshActiveTab);

  const openCreate = (type: CreateType) => {
    setCreateType(type);
    setShowCreate(true);
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
  };

  const approveStaff = async (userId: string, approved: boolean) => {
    try {
      await api.director.approveStaff(userId, approved);
      await Promise.all([refetchStaff(), refetchSummary()]);
    } catch (error) {
      Alert.alert('Error', getErrorMessage(error));
    }
  };

  async function handleGenerateInvite() {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    setInviteGenerating(true);
    try {
      const res = await api.director.generateStaffInvite({
        note: inviteNote.trim() || undefined,
        expiryDays: 7,
      });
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
      await refetchInvites();
    } catch (error) {
      Alert.alert('Error', getErrorMessage(error, 'Failed to revoke invite.'));
    }
  }

  const canGoBack = router.canGoBack();
  const tabOptions = [
    { key: 'Customers' as const, label: 'Customers', count: summary?.customers.total },
    { key: 'Wholesale' as const, label: 'Wholesale', count: summary?.wholesale.total },
    { key: 'Staff' as const, label: 'Staff', count: summary?.staff.active },
  ];

  return (
    <DirectorTabScreen
      title={deletedMode ? 'Deleted Accounts' : posMode ? 'POS Screens' : 'People'}
      backgroundColor={BG}
      headerBackgroundColor={BG}
      headerLeft={
        dedicatedSpecialMode && canGoBack ? (
          <Pressable
            onPress={() => {
              Haptics.selectionAsync();
              router.back();
            }}
            style={{ width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' }}
            hitSlop={12}
          >
            <Feather name="arrow-left" size={20} color={NAVY} />
          </Pressable>
        ) : undefined
      }
      headerBottom={
        !dedicatedSpecialMode ? (
          <View style={{ paddingHorizontal: 16, paddingBottom: 10, paddingTop: 4, backgroundColor: BG }}>
            <AdminSegmentedControl
              options={tabOptions}
              value={tab}
              onChange={(next) => {
                Haptics.selectionAsync();
                setTab(next);
              }}
            />
          </View>
        ) : undefined
      }
    >
      {/* Contextual action bar for Wholesale / Staff / POS */}
      {!deletedMode && (posMode || tab === 'Wholesale' || tab === 'Staff') && (
        <View style={u$.actionStrip}>
          {tab === 'Wholesale' && !posMode && (
            <Pressable
              onPress={() => openCreate('wholesale')}
              style={[styles.addBtn, { backgroundColor: '#DCFCE7' }]}
            >
              <Feather name="briefcase" size={13} color="#166534" />
              <Text style={[styles.addBtnText, { color: '#166534' }]}>Add Wholesale</Text>
            </Pressable>
          )}
          {tab === 'Staff' && !posMode && (
            <>
              <Pressable
                onPress={() => openCreate('staff')}
                style={[styles.addBtn, { backgroundColor: '#EDE9FE' }]}
              >
                <Feather name="user-plus" size={13} color="#5B21B6" />
                <Text style={[styles.addBtnText, { color: '#5B21B6' }]}>Add Staff</Text>
              </Pressable>
              <Pressable
                onPress={() => {
                  setShowInviteModal(true);
                  setGeneratedInvite(null);
                  Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                }}
                style={[styles.addBtn, { backgroundColor: '#DBEAFE' }]}
              >
                <Feather name="link" size={13} color="#1D4ED8" />
                <Text style={[styles.addBtnText, { color: '#1D4ED8' }]}>Invite Link</Text>
              </Pressable>
              <Pressable
                onPress={() => {
                  Haptics.selectionAsync();
                  router.push('/director-settings-managers' as any);
                }}
                style={[styles.addBtn, { backgroundColor: '#EEF4FF' }]}
              >
                <Feather name="shield" size={13} color={BLUE} />
                <Text style={[styles.addBtnText, { color: BLUE }]}>Roles</Text>
              </Pressable>
            </>
          )}
          {posMode && (
            <Pressable
              onPress={() => openCreate('shop_display')}
              style={[styles.addBtn, { backgroundColor: '#DBEAFE' }]}
            >
              <Feather name="monitor" size={13} color="#1D4ED8" />
              <Text style={[styles.addBtnText, { color: '#1D4ED8' }]}>Add POS Screen</Text>
            </Pressable>
          )}
        </View>
      )}

      {/* Search & filter bar for the unified 3 tabs */}
      {!dedicatedSpecialMode && tab === 'Customers' && (
        <AdminSearchFilterBar
          value={customerSearch}
          onChangeText={setCustomerSearch}
          placeholder="Search customers by name, email, phone…"
          filters={CUSTOMER_FILTERS}
          selectedFilter={customerSegment}
          onSelectFilter={setCustomerSegment}
        />
      )}

      {!dedicatedSpecialMode && tab === 'Wholesale' && (
        <AdminSearchFilterBar
          value={wholesaleSearch}
          onChangeText={setWholesaleSearch}
          placeholder="Search wholesale businesses, ABN, contacts…"
          filters={WHOLESALE_FILTERS}
          selectedFilter={wholesaleStatus}
          onSelectFilter={setWholesaleStatus}
        />
      )}

      {!dedicatedSpecialMode && tab === 'Staff' && (
        <AdminSearchFilterBar
          value={staffSearch}
          onChangeText={setStaffSearch}
          placeholder="Search staff by name, email, role, ID…"
          filters={STAFF_FILTERS}
          selectedFilter={staffStatus}
          onSelectFilter={setStaffStatus}
        />
      )}

      {/* ── Main Content ── */}
      {deletedMode ? (
        deletedLoading ? (
          <AdminLoadingState message="Loading deleted accounts…" />
        ) : (
          <FlatList
            data={deletedAccounts}
            keyExtractor={(a) => a.id}
            refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={RED} />}
            contentContainerStyle={{ padding: 16, gap: 10, paddingBottom: 100 }}
            ListEmptyComponent={
              <AdminEmptyState
                icon="trash-2"
                title="No deleted accounts"
                description="Deleted accounts are retained for 30 days before permanent removal."
              />
            }
            renderItem={({ item: a }) => {
              const roleColors = ROLE_COLORS[a.role] ?? { bg: BG, text: MUTED };
              return (
                <View style={u$.listCard}>
                  <PeopleDirectoryRow
                    title={a.name}
                    subtitle={a.email}
                    meta={`Deleted ${fmtDateTime(a.deletedAt)}`}
                    avatarBg={roleColors.bg}
                    avatarColor={roleColors.text}
                    statusLabel={a.role}
                    statusTone="neutral"
                    isLast
                    onPress={() => {
                      Alert.alert('Restore Account', `Restore ${a.name}'s account?`, [
                        { text: 'Cancel', style: 'cancel' },
                        { text: 'Restore', onPress: () => restoreMut.mutate(a.id) },
                      ]);
                    }}
                  />
                </View>
              );
            }}
          />
        )
      ) : posMode ? (
        posLoading ? (
          <AdminLoadingState message="Loading POS screens…" />
        ) : (
          <ScrollView
            showsVerticalScrollIndicator={false}
            contentContainerStyle={u$.scrollBody}
            refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={BLUE} />}
          >
            {posUsers.length === 0 ? (
              <AdminEmptyState icon="monitor" title="No POS screens" description="Add a POS screen login to get started." />
            ) : (
              <View style={u$.listCard}>
                {posUsers.map((user, idx) => (
                  <PeopleDirectoryRow
                    key={user.id}
                    title={user.name}
                    subtitle={user.email}
                    avatarBg="#DBEAFE"
                    avatarColor="#1D4ED8"
                    statusLabel={user.status === 'active' ? 'Active' : 'Inactive'}
                    statusTone={user.status === 'active' ? 'success' : 'danger'}
                    isLast={idx === posUsers.length - 1}
                    onPress={() => setSelectedShopDisplayUser(user as unknown as ShopDisplayUser)}
                  />
                ))}
              </View>
            )}
          </ScrollView>
        )
      ) : tab === 'Customers' ? (
        customersLoading ? (
          <AdminLoadingState message="Loading customers…" />
        ) : (
          <ScrollView
            showsVerticalScrollIndicator={false}
            contentContainerStyle={u$.scrollBody}
            refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={BLUE} />}
          >
            {customers.length === 0 ? (
              <AdminEmptyState
                icon="users"
                title="No matching customers"
                description="Try clearing your search or choosing a different segment."
              />
            ) : (
              <View style={u$.listCard}>
                {customers.map((c, idx) => {
                  const loc = [c.suburb, c.state].filter(Boolean).join(' ');
                  const pills = [
                    ...(c.wholesaleAccount ? [{ label: 'Wholesale', tone: 'success' as const }] : []),
                    ...(c.badges.includes('vip') ? [{ label: 'VIP', tone: 'info' as const }] : []),
                    ...(c.emailMarketingOptIn ? [{ label: 'Subscribed', tone: 'neutral' as const }] : []),
                  ];
                  return (
                    <PeopleDirectoryRow
                      key={c.id}
                      title={c.name}
                      subtitle={loc ? `${c.email} · ${loc}` : c.email}
                      meta={`${c.orderCount} ${c.orderCount === 1 ? 'order' : 'orders'}${c.profile?.loyaltyPoints ? ` · ${c.profile.loyaltyPoints} pts` : ''}`}
                      avatarUri={c.profileImage}
                      avatarBg="#EBF8FF"
                      avatarColor="#0369A1"
                      rightValue={fmtAUD(c.totalSpentCents)}
                      pills={pills}
                      isLast={idx === customers.length - 1}
                      onPress={() => setSelectedCustomerId(c.id)}
                    />
                  );
                })}
              </View>
            )}
          </ScrollView>
        )
      ) : tab === 'Wholesale' ? (
        wholesaleLoading ? (
          <AdminLoadingState message="Loading wholesale accounts…" />
        ) : (
          <ScrollView
            showsVerticalScrollIndicator={false}
            contentContainerStyle={u$.scrollBody}
            refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={BLUE} />}
          >
            {wholesaleAccounts.length === 0 ? (
              <AdminEmptyState
                icon="briefcase"
                title="No wholesale accounts"
                description="Try adjusting your filter or add a new wholesale partner."
              />
            ) : (
              <View style={u$.listCard}>
                {wholesaleAccounts.map((wa, idx) => {
                  const statusLabel = wa.isSuspended
                    ? 'Suspended'
                    : wa.status === 'approved'
                      ? 'Approved'
                      : wa.status === 'rejected'
                        ? 'Rejected'
                        : 'Pending';
                  const statusTone = wa.isSuspended
                    ? ('danger' as const)
                    : wa.status === 'approved'
                      ? ('success' as const)
                      : wa.status === 'rejected'
                        ? ('danger' as const)
                        : ('warning' as const);
                  const pills = [
                    ...(wa.tier ? [{ label: wa.tier.name, tone: 'info' as const }] : []),
                    ...(!wa.financialTermsRedacted && wa.paymentTerms
                      ? [{ label: formatPaymentTerms(wa.paymentTerms), tone: 'neutral' as const }]
                      : []),
                  ];
                  return (
                    <PeopleDirectoryRow
                      key={wa.id}
                      title={wa.companyName}
                      subtitle={`${wa.contactName || wa.user?.name || '—'}${wa.email ? ` · ${wa.email}` : ''}`}
                      meta={`${wa.orderStats.orderCount} orders · Total ${fmtAUD(wa.orderStats.totalValueCents)}`}
                      avatarBg="#DCFCE7"
                      avatarColor="#166534"
                      rightValue={wa.orderStats.outstandingCents > 0 ? fmtAUD(wa.orderStats.outstandingCents) : '$0.00'}
                      rightSubvalue="Owing"
                      statusLabel={statusLabel}
                      statusTone={statusTone}
                      pills={pills}
                      isLast={idx === wholesaleAccounts.length - 1}
                      onPress={() => setSelectedWholesaleAccountId(wa.id)}
                    />
                  );
                })}
              </View>
            )}
          </ScrollView>
        )
      ) : staffLoading ? (
        <AdminLoadingState message="Loading staff accounts…" />
      ) : (
        <ScrollView
          showsVerticalScrollIndicator={false}
          contentContainerStyle={u$.scrollBody}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={BLUE} />}
        >
          {staffMembers.length === 0 ? (
            <AdminEmptyState
              icon="users"
              title="No staff members"
              description="Try changing the status filter or add a new staff member."
            />
          ) : (
            <View style={u$.listCard}>
              {staffMembers.map((member, idx) => {
                const roleColors = ROLE_COLORS[member.role] ?? { bg: '#EDE9FE', text: '#5B21B6' };
                const sp = member.staffProfile;
                const isPending = Boolean(sp && !sp.approvedByAdmin && member.status !== 'inactive');
                const isTerminated = member.status === 'inactive';
                const statusLabel = isTerminated ? 'Terminated' : isPending ? 'Pending' : member.isClockedIn ? 'Clocked in' : 'Active';
                const statusTone = isTerminated
                  ? ('danger' as const)
                  : isPending
                    ? ('warning' as const)
                    : member.isClockedIn
                      ? ('info' as const)
                      : ('success' as const);
                const storeNames = member.stores.map((s) => s.storeName).filter(Boolean).join(', ');

                return (
                  <PeopleDirectoryRow
                    key={member.id}
                    title={member.name}
                    subtitle={`${getStaffRoleLabel(member)} · ${member.email}`}
                    meta={storeNames || (sp?.department ? `Department: ${sp.department}` : undefined)}
                    avatarUri={member.profileImage}
                    avatarBg={roleColors.bg}
                    avatarColor={roleColors.text}
                    statusLabel={statusLabel}
                    statusTone={statusTone}
                    isLast={idx === staffMembers.length - 1}
                    onPress={() => setSelectedStaffId(member.id)}
                    footer={
                      isPending ? (
                        <View style={{ flexDirection: 'row', gap: 10 }}>
                          <AdminButton
                            label="Approve"
                            size="sm"
                            onPress={() => approveStaff(member.id, true)}
                            style={{ flex: 1 }}
                          />
                          <AdminButton
                            label="Remove"
                            size="sm"
                            variant="danger"
                            onPress={() =>
                              Alert.alert('Remove Staff', `Archive ${member.name}'s account?`, [
                                { text: 'Cancel', style: 'cancel' },
                                {
                                  text: 'Remove',
                                  style: 'destructive',
                                  onPress: async () => {
                                    await api.director.terminateStaff(member.id);
                                    await Promise.all([refetchStaff(), refetchSummary()]);
                                  },
                                },
                              ])
                            }
                            style={{ flex: 1 }}
                          />
                        </View>
                      ) : isTerminated ? (
                        <AdminButton
                          label="Reinstate Staff Member"
                          size="sm"
                          variant="secondary"
                          onPress={() =>
                            Alert.alert('Reinstate Staff', `Reinstate ${member.name}?`, [
                              { text: 'Cancel', style: 'cancel' },
                              { text: 'Reinstate', onPress: () => reinstateMut.mutate(member.id) },
                            ])
                          }
                        />
                      ) : undefined
                    }
                  />
                );
              })}
            </View>
          )}
        </ScrollView>
      )}

      {/* ── Unified Profile Modals with Cross-Role Linking ── */}
      <CustomerProfileModal
        visible={Boolean(selectedCustomerId)}
        customerId={selectedCustomerId}
        onClose={() => setSelectedCustomerId(null)}
        onRefreshList={() => {
          refetchCustomers();
          refetchSummary();
        }}
        onOpenWholesale={(accId) => setSelectedWholesaleAccountId(accId)}
        onOpenStaff={(uid) => setSelectedStaffId(uid)}
      />

      <WholesaleProfileModal
        visible={Boolean(selectedWholesaleAccountId)}
        accountId={selectedWholesaleAccountId}
        onClose={() => setSelectedWholesaleAccountId(null)}
        onRefreshList={() => {
          refetchWholesale();
          refetchSummary();
        }}
        onOpenCustomer={(uid) => setSelectedCustomerId(uid)}
        onOpenStaff={(uid) => setSelectedStaffId(uid)}
      />

      <StaffProfileViewModal
        visible={Boolean(selectedStaffId)}
        userId={selectedStaffId}
        onClose={() => setSelectedStaffId(null)}
        onRefreshList={() => {
          refetchStaff();
          refetchSummary();
        }}
        onOpenCustomer={(uid) => setSelectedCustomerId(uid)}
        onOpenWholesale={(accId) => setSelectedWholesaleAccountId(accId)}
      />

      <CreateUserModal
        visible={showCreate}
        type={createType}
        onClose={() => setShowCreate(false)}
        onSuccess={() => {
          setShowCreate(false);
          refreshActiveTab();
          Alert.alert('Account created', `The new ${createType} account is ready to use.`);
        }}
      />

      <ShopDisplayDetailModal
        visible={Boolean(selectedShopDisplayUser)}
        user={selectedShopDisplayUser}
        onClose={() => setSelectedShopDisplayUser(null)}
        onRefresh={() => refetchPos()}
      />

      {/* ── Staff Invite Modal ── */}
      <Modal
        visible={showInviteModal}
        animationType="slide"
        presentationStyle="pageSheet"
        onRequestClose={() => setShowInviteModal(false)}
      >
        <View style={{ flex: 1, backgroundColor: BG }}>
          <View
            style={{
              backgroundColor: CARD,
              paddingTop: 20,
              paddingBottom: 18,
              paddingHorizontal: 20,
              flexDirection: 'row',
              alignItems: 'center',
              gap: 12,
              borderBottomWidth: StyleSheet.hairlineWidth,
              borderBottomColor: BORDER,
            }}
          >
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
          <ScrollView contentContainerStyle={{ padding: 16, gap: 14 }} showsVerticalScrollIndicator={false}>
            <View style={{ backgroundColor: CARD, borderRadius: 16, padding: 16, gap: 10 }}>
              <Text style={{ fontSize: 15, fontWeight: '700', color: TEXT }}>Generate new code</Text>
              <TextInput
                style={{
                  backgroundColor: BG,
                  borderRadius: 12,
                  paddingHorizontal: 14,
                  paddingVertical: 11,
                  fontSize: 14,
                  color: TEXT,
                  borderWidth: 1,
                  borderColor: BORDER,
                }}
                value={inviteNote}
                onChangeText={setInviteNote}
                placeholder="Note (optional), e.g. Sam — weekend barista"
                placeholderTextColor={MUTED}
              />
              <AdminButton
                label={inviteGenerating ? 'Generating…' : 'Generate Code'}
                onPress={handleGenerateInvite}
                disabled={inviteGenerating}
              />
            </View>

            {generatedInvite && (
              <View style={{ backgroundColor: CARD, borderRadius: 16, padding: 16, gap: 10, borderWidth: 2, borderColor: GREEN }}>
                <Text style={{ fontSize: 14, fontWeight: '700', color: GREEN }}>Code generated</Text>
                <Text
                  style={{
                    fontSize: 24,
                    fontWeight: '800',
                    color: TEXT,
                    textAlign: 'center',
                    letterSpacing: 3,
                    fontFamily: Platform.OS === 'ios' ? 'Menlo' : 'monospace',
                  }}
                >
                  {generatedInvite.token}
                </Text>
                <AdminButton
                  label="Share Invite Code"
                  icon="share-2"
                  onPress={() =>
                    Share.share({
                      message: `You've been invited to join Butterfield Cookies staff! Registration code: ${generatedInvite.token}`,
                    })
                  }
                />
              </View>
            )}

            {activeInvites.length > 0 && (
              <View style={{ backgroundColor: CARD, borderRadius: 16, padding: 16, gap: 10 }}>
                <Text style={{ fontSize: 14, fontWeight: '700', color: TEXT }}>
                  Active codes ({activeInvites.length})
                </Text>
                {activeInvites.map((inv) => (
                  <View
                    key={inv.id}
                    style={{ flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: BG, borderRadius: 10, padding: 12 }}
                  >
                    <View style={{ flex: 1 }}>
                      <Text style={{ fontSize: 15, fontWeight: '700', color: TEXT }}>{inv.token}</Text>
                      {inv.note ? <Text style={{ fontSize: 12, color: MUTED }}>{inv.note}</Text> : null}
                    </View>
                    <Pressable onPress={() => handleRevokeInvite(inv.id)} hitSlop={8}>
                      <Feather name="trash-2" size={16} color={RED} />
                    </Pressable>
                  </View>
                ))}
              </View>
            )}
          </ScrollView>
        </View>
      </Modal>
    </DirectorTabScreen>
  );
}

const u$ = StyleSheet.create({
  actionStrip: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: ADMIN_SPACING.lg,
    paddingVertical: ADMIN_SPACING.sm,
    backgroundColor: ADMIN_COLORS.surface,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: ADMIN_COLORS.border,
  },
  scrollBody: {
    paddingHorizontal: ADMIN_SPACING.lg,
    paddingTop: ADMIN_SPACING.md,
    paddingBottom: 120,
  },
  listCard: {
    backgroundColor: ADMIN_COLORS.surface,
    borderRadius: ADMIN_RADII.lg,
    borderWidth: 1,
    borderColor: ADMIN_COLORS.border,
    overflow: 'hidden',
  },
});

export default DirectorUsersScreen;
