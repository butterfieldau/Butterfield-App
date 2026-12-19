import { Feather } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Pressable,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { api, type ApiOrder } from '@/lib/api';
import { useAuth } from '@/context/AuthContext';
import {
  ADMIN_COLORS,
  ADMIN_RADII,
  ADMIN_SPACING,
  BLUE,
  GREEN,
  RED,
} from '../directorColors';
import { AdminStatusBadge } from '../primitives/AdminStatusBadge';
import { AdminButton } from '../primitives/AdminButton';
import { PeopleProfileShell } from './PeopleProfileShell';
import {
  ProfileIdentityBanner,
  ProfileKeyValueRow,
  ProfileMetricStrip,
  ProfilePrivacyNotice,
  ProfileSectionCard,
} from './PeopleProfileComponents';
import { fmtAUD, fmtDate, fmtDateTime } from './peopleFormatters';

type CustomerTab = 'overview' | 'orders' | 'loyalty' | 'activity';

const MANUAL_BADGES = [
  { key: 'vip', label: 'VIP' },
  { key: 'high_spend', label: 'High Spend' },
  { key: 'needs_follow_up', label: 'Follow Up' },
  { key: 'flagged', label: 'Flagged' },
  { key: 'loyal', label: 'Loyal' },
  { key: 'at_risk', label: 'At Risk' },
];

const BADGE_LABEL: Record<string, string> = {
  vip: 'VIP',
  loyal: 'Loyal',
  returning: 'Returning',
  new: 'New',
  high_spend: 'High Spend',
  frequent_buyer: 'Frequent',
  inactive: 'Inactive',
  wholesale_partner: 'Wholesale',
  needs_follow_up: 'Follow Up',
  flagged: 'Flagged',
  at_risk: 'At Risk',
};

export interface CustomerProfileModalProps {
  customerId: string | null;
  visible: boolean;
  onClose: () => void;
  onRefreshList?: () => void;
  onOpenWholesale?: (accountId: string) => void;
  onOpenStaff?: (userId: string) => void;
}

export function CustomerProfileModal({
  customerId,
  visible,
  onClose,
  onRefreshList,
  onOpenWholesale,
  onOpenStaff,
}: CustomerProfileModalProps) {
  const qc = useQueryClient();
  const { user: viewer } = useAuth();
  const isDirectorOrMaster = viewer?.role === 'director' || viewer?.role === 'master';
  const [activeTab, setActiveTab] = useState<CustomerTab>('overview');
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [eName, setEName] = useState('');
  const [eEmail, setEEmail] = useState('');
  const [ePhone, setEPhone] = useState('');
  const [eBirthday, setEBirthday] = useState('');
  const [ePayAtPickup, setEPayAtPickup] = useState(false);

  const [noteText, setNoteText] = useState('');
  const [addingNote, setAddingNote] = useState(false);
  const [allOrders, setAllOrders] = useState<ApiOrder[]>([]);
  const [ordersTotal, setOrdersTotal] = useState(0);
  const [loadingMoreOrders, setLoadingMoreOrders] = useState(false);

  const { data, isLoading, error, refetch, isRefetching } = useQuery({
    queryKey: ['people-customer-detail', customerId],
    queryFn: () => api.director.customers.get(customerId!),
    enabled: visible && Boolean(customerId),
  });

  const { data: timelineData, refetch: refetchTimeline } = useQuery({
    queryKey: ['people-customer-timeline', customerId],
    queryFn: () => api.director.customers.timeline(customerId!, { limit: 60 }),
    enabled: visible && Boolean(customerId) && activeTab === 'activity',
  });

  const customer = data?.data;

  useEffect(() => {
    if (customer) {
      setAllOrders(customer.orders ?? []);
      setOrdersTotal(customer.orderStats?.totalOrderRecords ?? (customer.orders?.length ?? 0));
    }
  }, [customer]);

  useEffect(() => {
    if (!visible) {
      setActiveTab('overview');
      setEditing(false);
    }
  }, [visible]);

  const startEdit = () => {
    if (!customer) return;
    setEName(customer.name ?? '');
    setEEmail(customer.email ?? '');
    setEPhone(customer.phone ?? '');
    setEBirthday(customer.profile?.birthday ?? '');
    setEPayAtPickup(Boolean(customer.profile?.payAtPickupEnabled));
    setEditing(true);
  };

  const saveContact = async () => {
    if (!customerId) return;
    setSaving(true);
    try {
      await api.director.customers.update(customerId, {
        name: eName.trim(),
        email: eEmail.trim(),
        phone: ePhone.trim() || null,
        birthday: eBirthday.trim() || null,
        payAtPickupEnabled: ePayAtPickup,
      });
      setEditing(false);
      await refetch();
      qc.invalidateQueries({ queryKey: ['director-customers'] });
      onRefreshList?.();
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    } catch (err) {
      Alert.alert('Error', err instanceof Error ? err.message : 'Failed to update customer.');
    } finally {
      setSaving(false);
    }
  };

  const toggleMarketing = async (value: boolean) => {
    if (!customerId) return;
    try {
      await api.director.customers.updateMarketing(customerId, value);
      await refetch();
      qc.invalidateQueries({ queryKey: ['director-customers'] });
    } catch (err) {
      Alert.alert('Error', err instanceof Error ? err.message : 'Failed to update marketing preference.');
    }
  };

  const handleLoadMoreOrders = async () => {
    if (!customerId || loadingMoreOrders || allOrders.length >= ordersTotal) return;
    setLoadingMoreOrders(true);
    try {
      const res = await api.director.customers.orders(customerId, {
        limit: 50,
        offset: allOrders.length,
      });
      setAllOrders((prev) => [...prev, ...(res.data ?? [])]);
      setOrdersTotal(res.total ?? ordersTotal);
    } catch (err) {
      Alert.alert('Error', err instanceof Error ? err.message : 'Failed to load more orders.');
    } finally {
      setLoadingMoreOrders(false);
    }
  };

  const handleAddNote = async () => {
    if (!customerId || !noteText.trim()) return;
    setAddingNote(true);
    try {
      await api.director.customers.addNote(customerId, noteText.trim());
      setNoteText('');
      await Promise.all([refetch(), refetchTimeline()]);
    } catch (err) {
      Alert.alert('Error', err instanceof Error ? err.message : 'Failed to add note.');
    } finally {
      setAddingNote(false);
    }
  };

  const handleDeleteNote = (noteId: string) => {
    if (!customerId) return;
    Alert.alert('Delete note', 'Remove this internal note?', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          try {
            await api.director.customers.deleteNote(customerId, noteId);
            await Promise.all([refetch(), refetchTimeline()]);
          } catch (err) {
            Alert.alert('Error', err instanceof Error ? err.message : 'Failed to delete note.');
          }
        },
      },
    ]);
  };

  const handleToggleManualBadge = async (badgeKey: string) => {
    if (!customerId || !customer) return;
    const existing = (customer.manualBadges ?? []).find((b) => b.badge === badgeKey);
    try {
      if (existing) {
        await api.director.customers.deleteBadge(customerId, existing.id);
      } else {
        await api.director.customers.addBadge(customerId, badgeKey);
      }
      await refetch();
      qc.invalidateQueries({ queryKey: ['director-customers'] });
    } catch (err) {
      Alert.alert('Error', err instanceof Error ? err.message : 'Failed to update badge.');
    }
  };

  const handleOverflow = () => {
    if (!customer || !customerId) return;
    const options: Array<{ text: string; style?: 'cancel' | 'destructive' | 'default'; onPress?: () => void }> = [
      { text: 'Edit contact info', onPress: startEdit },
      {
        text: 'Change status',
        onPress: () =>
          Alert.alert('Account Status', undefined, [
            { text: 'Active', onPress: async () => { await api.director.customers.updateStatus(customerId, 'active'); refetch(); } },
            { text: 'Inactive', onPress: async () => { await api.director.customers.updateStatus(customerId, 'inactive'); refetch(); } },
            { text: 'Suspended', onPress: async () => { await api.director.customers.updateStatus(customerId, 'suspended'); refetch(); } },
            { text: 'Cancel', style: 'cancel' },
          ]),
      },
    ];
    if (isDirectorOrMaster) {
      options.push({
        text: 'Delete account',
        style: 'destructive',
        onPress: () =>
          Alert.alert('Delete customer', `Delete ${customer.name}? This can be restored within 30 days.`, [
            { text: 'Cancel', style: 'cancel' },
            {
              text: 'Delete',
              style: 'destructive',
              onPress: async () => {
                try {
                  await api.director.deleteUser(customerId);
                  qc.invalidateQueries({ queryKey: ['director-customers'] });
                  onRefreshList?.();
                  onClose();
                } catch (err) {
                  Alert.alert('Error', err instanceof Error ? err.message : 'Failed to delete account.');
                }
              },
            },
          ]),
      });
    }
    options.push({ text: 'Cancel', style: 'cancel' });
    Alert.alert(customer.name, 'Customer actions', options);
  };

  const tabs = [
    { key: 'overview' as const, label: 'Overview' },
    { key: 'orders' as const, label: 'Orders', count: customer?.orderStats?.orderCount },
    { key: 'loyalty' as const, label: 'Loyalty' },
    { key: 'activity' as const, label: 'Activity & Notes', count: customer?.notes?.length },
  ];

  const heroBadges = customer
    ? [
        {
          label: customer.status === 'active' ? 'Active' : customer.status,
          tone: customer.status === 'active' ? ('success' as const) : ('danger' as const),
        },
        ...(customer.profile?.loyaltyTier
          ? [{ label: `${customer.profile.loyaltyTier.toUpperCase()} tier`, tone: 'info' as const }]
          : []),
        ...(customer.profile?.emailMarketingOptIn
          ? [{ label: 'Subscribed', tone: 'success' as const }]
          : []),
      ]
    : [];

  return (
    <PeopleProfileShell
      visible={visible}
      onClose={onClose}
      headerTitle="Customer Profile"
      name={customer?.name ?? 'Customer'}
      subtitle={customer ? `${customer.email} · Joined ${fmtDate(customer.createdAt)}` : undefined}
      avatarUri={customer?.profileImage}
      avatarBg="#EBF8FF"
      avatarColor="#0369A1"
      badges={heroBadges}
      headerRight={
        customer ? (
          <Pressable onPress={handleOverflow} hitSlop={10} style={{ padding: 6 }}>
            <Feather name="more-horizontal" size={20} color={ADMIN_COLORS.navy} />
          </Pressable>
        ) : undefined
      }
      tabs={tabs}
      activeTab={activeTab}
      onTabChange={setActiveTab}
      isLoading={isLoading}
      error={error instanceof Error ? error.message : null}
      onRetry={() => refetch()}
      refreshing={isRefetching}
      onRefresh={() => refetch()}
    >
      {customer ? (
        <>
          <ProfileIdentityBanner
            linked={customer.linkedAccounts}
            currentContext="customer"
            onOpenWholesale={(accId) => {
              onClose();
              onOpenWholesale?.(accId);
            }}
            onOpenStaff={(uid) => {
              onClose();
              onOpenStaff?.(uid);
            }}
          />

          {activeTab === 'overview' && (
            <>
              <ProfileMetricStrip
                metrics={[
                  { label: 'Lifetime spend', value: fmtAUD(customer.orderStats?.totalSpentCents ?? 0), accent: GREEN },
                  { label: 'Orders', value: String(customer.orderStats?.orderCount ?? 0) },
                  { label: 'Avg order', value: customer.orderStats?.avgOrderCents ? fmtAUD(customer.orderStats.avgOrderCents) : '—' },
                  { label: 'Points', value: String(customer.profile?.loyaltyPoints ?? 0), accent: BLUE },
                ]}
              />

              <ProfileSectionCard
                title="Contact details"
                action={
                  !editing ? (
                    <Pressable onPress={startEdit} hitSlop={8}>
                      <Text style={s.linkBtn}>Edit</Text>
                    </Pressable>
                  ) : null
                }
              >
                {editing ? (
                  <View style={{ gap: 10 }}>
                    <Text style={s.inputLabel}>Name</Text>
                    <TextInput style={s.input} value={eName} onChangeText={setEName} />
                    <Text style={s.inputLabel}>Email</Text>
                    <TextInput style={s.input} value={eEmail} onChangeText={setEEmail} autoCapitalize="none" keyboardType="email-address" />
                    <Text style={s.inputLabel}>Phone</Text>
                    <TextInput style={s.input} value={ePhone} onChangeText={setEPhone} keyboardType="phone-pad" />
                    <Text style={s.inputLabel}>Birthday (YYYY-MM-DD)</Text>
                    <TextInput style={s.input} value={eBirthday} onChangeText={setEBirthday} placeholder="YYYY-MM-DD" />
                    <View style={s.switchRow}>
                      <Text style={s.switchLabel}>Allow pay at pickup</Text>
                      <Switch value={ePayAtPickup} onValueChange={setEPayAtPickup} />
                    </View>
                    <View style={{ flexDirection: 'row', gap: 8, marginTop: 4 }}>
                      <AdminButton label="Cancel" variant="secondary" onPress={() => setEditing(false)} style={{ flex: 1 }} />
                      <AdminButton label={saving ? 'Saving…' : 'Save'} onPress={saveContact} disabled={saving} style={{ flex: 1 }} />
                    </View>
                  </View>
                ) : (
                  <>
                    <ProfileKeyValueRow label="Email" value={customer.email} />
                    <ProfileKeyValueRow label="Phone" value={customer.phone || '—'} />
                    <ProfileKeyValueRow label="Birthday" value={customer.profile?.birthday || '—'} />
                    <ProfileKeyValueRow label="Last order" value={customer.orderStats?.lastOrderAt ? fmtDate(customer.orderStats.lastOrderAt) : 'Never'} />
                    <ProfileKeyValueRow label="Last login" value={fmtDateTime(customer.lastLogin)} />
                    <ProfileKeyValueRow label="Pay at pickup" value={customer.profile?.payAtPickupEnabled ? 'Enabled' : 'Disabled'} />
                    <View style={s.switchRow}>
                      <Text style={s.switchLabel}>Email marketing opt-in</Text>
                      <Switch
                        value={Boolean(customer.profile?.emailMarketingOptIn)}
                        onValueChange={toggleMarketing}
                      />
                    </View>
                  </>
                )}
              </ProfileSectionCard>

              <ProfileSectionCard title="Segments & badges" subtitle="Tap a tag to add or remove manual badges">
                <View style={s.chipWrap}>
                  {(customer.badges ?? []).map((b) => (
                    <AdminStatusBadge key={b} label={BADGE_LABEL[b] ?? b} tone="info" size="sm" />
                  ))}
                </View>
                <View style={[s.chipWrap, { marginTop: 10 }]}>
                  {MANUAL_BADGES.map((b) => {
                    const active = (customer.manualBadges ?? []).some((m) => m.badge === b.key);
                    return (
                      <Pressable
                        key={b.key}
                        onPress={() => handleToggleManualBadge(b.key)}
                        style={[s.tagBtn, active && s.tagBtnActive]}
                      >
                        <Text style={[s.tagBtnText, active && s.tagBtnTextActive]}>
                          {active ? `✓ ${b.label}` : `+ ${b.label}`}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
              </ProfileSectionCard>

              {(customer.addresses?.length ?? 0) > 0 && (
                <ProfileSectionCard title="Saved addresses">
                  {customer.addresses.map((addr, idx) => (
                    <ProfileKeyValueRow
                      key={addr.id}
                      label={addr.isDefault ? `${addr.label} (Default)` : addr.label}
                      value={`${addr.street}${addr.apt ? `, ${addr.apt}` : ''}, ${addr.suburb} ${addr.state} ${addr.postcode}`}
                      isLast={idx === customer.addresses.length - 1}
                    />
                  ))}
                </ProfileSectionCard>
              )}

              {customer.paymentMethodsRedacted ? (
                <ProfilePrivacyNotice text="Saved customer payment cards are restricted to Directors and Masters." />
              ) : (customer.paymentMethods?.length ?? 0) > 0 ? (
                <ProfileSectionCard title="Saved payment methods">
                  {customer.paymentMethods!.map((pm, idx) => (
                    <ProfileKeyValueRow
                      key={pm.id}
                      label={`${pm.brand.toUpperCase()} •••• ${pm.last4}`}
                      value={pm.expMonth && pm.expYear ? `Exp ${pm.expMonth}/${pm.expYear}${pm.isDefault ? ' · Default' : ''}` : pm.isDefault ? 'Default' : '—'}
                      isLast={idx === customer.paymentMethods!.length - 1}
                    />
                  ))}
                </ProfileSectionCard>
              ) : null}
            </>
          )}

          {activeTab === 'orders' && (
            <>
              <ProfileSectionCard title="Order breakdown">
                <ProfileKeyValueRow label="Valid orders" value={String(customer.orderStats?.orderCount ?? 0)} />
                <ProfileKeyValueRow label="Total order records" value={String(ordersTotal)} />
                <ProfileKeyValueRow label="Pickup / Delivery" value={`${customer.orderStats?.pickupCount ?? 0} pickup · ${customer.orderStats?.deliveryCount ?? 0} delivery`} />
                <ProfileKeyValueRow label="Cancelled / Refunded" value={`${customer.orderStats?.cancelledCount ?? 0} cancelled · ${customer.orderStats?.refundedCount ?? 0} refunded`} isLast />
              </ProfileSectionCard>

              {(customer.orderStats?.topProducts?.length ?? 0) > 0 && (
                <ProfileSectionCard title="Most ordered items">
                  {customer.orderStats.topProducts.map((p, idx) => (
                    <ProfileKeyValueRow
                      key={p.name}
                      label={p.name}
                      value={`${p.qty}×`}
                      isLast={idx === customer.orderStats.topProducts.length - 1}
                    />
                  ))}
                </ProfileSectionCard>
              )}

              <ProfileSectionCard title={`Order history (${allOrders.length} of ${ordersTotal})`}>
                {allOrders.length === 0 ? (
                  <Text style={s.emptyText}>No orders placed yet.</Text>
                ) : (
                  <>
                    {allOrders.map((o, idx) => (
                      <View key={o.id} style={[s.listItem, idx < allOrders.length - 1 && s.listBorder]}>
                        <View style={{ flex: 1, gap: 2 }}>
                          <Text style={s.itemTitle}>
                            {o.orderNumber ? `#${o.orderNumber}` : `Order ${o.id.slice(0, 8)}`} · {o.type}
                          </Text>
                          <Text style={s.itemSub}>{fmtDateTime(o.createdAt)}</Text>
                        </View>
                        <View style={{ alignItems: 'flex-end', gap: 3 }}>
                          <Text style={s.itemAmount}>{fmtAUD(o.totalCents)}</Text>
                          <AdminStatusBadge
                            label={o.status.replace(/_/g, ' ')}
                            tone={o.status === 'cancelled' || o.status === 'refunded' ? 'danger' : o.status === 'completed' ? 'success' : 'info'}
                            size="sm"
                          />
                        </View>
                      </View>
                    ))}
                    {allOrders.length < ordersTotal && (
                      <View style={{ marginTop: 12 }}>
                        <AdminButton
                          label={loadingMoreOrders ? 'Loading…' : `Load more (${ordersTotal - allOrders.length} remaining)`}
                          variant="secondary"
                          onPress={handleLoadMoreOrders}
                          disabled={loadingMoreOrders}
                        />
                      </View>
                    )}
                  </>
                )}
              </ProfileSectionCard>
            </>
          )}

          {activeTab === 'loyalty' && (
            <>
              <ProfileSectionCard title="Loyalty summary">
                <ProfileKeyValueRow label="Current points" value={String(customer.profile?.loyaltyPoints ?? 0)} valueColor={BLUE} />
                <ProfileKeyValueRow label="Loyalty tier" value={(customer.profile?.loyaltyTier ?? 'blue').toUpperCase()} />
                <ProfileKeyValueRow label="Coffee stamps" value={`${customer.profile?.stampCount ?? 0} / ${(customer.profile as any)?.coffeeStampGoal ?? 6}`} />
                <ProfileKeyValueRow label="Lifetime points earned" value={String(customer.loyaltyStats?.totalEarnedPoints ?? 0)} valueColor={GREEN} />
                <ProfileKeyValueRow label="Lifetime points redeemed" value={String(customer.loyaltyStats?.totalRedeemedPoints ?? 0)} isLast />
              </ProfileSectionCard>

              <ProfileSectionCard title="Recent loyalty activity">
                {(customer.loyaltyTransactions?.length ?? 0) === 0 ? (
                  <Text style={s.emptyText}>No loyalty activity recorded.</Text>
                ) : (
                  customer.loyaltyTransactions!.map((txn, idx) => {
                    const pts = txn.points ?? 0;
                    return (
                      <View key={txn.id ?? idx} style={[s.listItem, idx < customer.loyaltyTransactions!.length - 1 && s.listBorder]}>
                        <View style={{ flex: 1, gap: 2 }}>
                          <Text style={s.itemTitle}>{txn.description ?? txn.type ?? 'Loyalty activity'}</Text>
                          <Text style={s.itemSub}>{fmtDateTime(txn.createdAt)}</Text>
                        </View>
                        <Text style={[s.itemAmount, { color: pts >= 0 ? GREEN : RED }]}>
                          {pts >= 0 ? '+' : ''}{pts} pts
                        </Text>
                      </View>
                    );
                  })
                )}
              </ProfileSectionCard>
            </>
          )}

          {activeTab === 'activity' && (
            <>
              <ProfileSectionCard title="Internal notes">
                <View style={{ flexDirection: 'row', gap: 8, marginBottom: 12 }}>
                  <TextInput
                    style={[s.input, { flex: 1 }]}
                    value={noteText}
                    onChangeText={setNoteText}
                    placeholder="Add an internal note about this customer…"
                    placeholderTextColor={ADMIN_COLORS.inkSubtle}
                  />
                  <AdminButton
                    label={addingNote ? '…' : 'Add'}
                    size="sm"
                    onPress={handleAddNote}
                    disabled={addingNote || !noteText.trim()}
                  />
                </View>
                {(customer.notes?.length ?? 0) === 0 ? (
                  <Text style={s.emptyText}>No notes yet.</Text>
                ) : (
                  customer.notes.map((n, idx) => (
                    <View key={n.id} style={[s.listItem, idx < customer.notes.length - 1 && s.listBorder]}>
                      <View style={{ flex: 1, gap: 3 }}>
                        <Text style={s.itemTitle}>{n.content}</Text>
                        <Text style={s.itemSub}>{n.authorName} · {fmtDateTime(n.createdAt)}</Text>
                      </View>
                      <Pressable onPress={() => handleDeleteNote(n.id)} hitSlop={8}>
                        <Feather name="trash-2" size={15} color={RED} />
                      </Pressable>
                    </View>
                  ))
                )}
              </ProfileSectionCard>

              <ProfileSectionCard title="Account activity timeline">
                {!timelineData ? (
                  <ActivityIndicator color={BLUE} style={{ paddingVertical: 16 }} />
                ) : (timelineData.data?.length ?? 0) === 0 ? (
                  <Text style={s.emptyText}>No recent account activity.</Text>
                ) : (
                  timelineData.data.map((ev, idx) => (
                    <View key={`${ev.type}-${ev.date}-${idx}`} style={[s.listItem, idx < timelineData.data.length - 1 && s.listBorder]}>
                      <View style={{ flex: 1, gap: 2 }}>
                        <Text style={s.itemTitle}>{ev.summary}</Text>
                        <Text style={s.itemSub}>{fmtDateTime(ev.date)}</Text>
                      </View>
                      <AdminStatusBadge label={ev.type.replace(/_/g, ' ')} tone="neutral" size="sm" />
                    </View>
                  ))
                )}
              </ProfileSectionCard>
            </>
          )}
        </>
      ) : null}
    </PeopleProfileShell>
  );
}

const s = StyleSheet.create({
  linkBtn: { fontSize: 13, fontWeight: '600', color: BLUE },
  inputLabel: { fontSize: 12, fontWeight: '600', color: ADMIN_COLORS.inkMuted, marginBottom: -4 },
  input: {
    borderWidth: 1,
    borderColor: ADMIN_COLORS.border,
    borderRadius: ADMIN_RADII.md,
    paddingHorizontal: 12,
    paddingVertical: 9,
    fontSize: 14,
    color: ADMIN_COLORS.ink,
    backgroundColor: ADMIN_COLORS.surfaceSubtle,
  },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: 10,
  },
  switchLabel: { fontSize: 13, fontWeight: '500', color: ADMIN_COLORS.ink },
  chipWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  tagBtn: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: ADMIN_RADII.pill,
    borderWidth: 1,
    borderColor: ADMIN_COLORS.border,
    backgroundColor: ADMIN_COLORS.surfaceSubtle,
  },
  tagBtnActive: { backgroundColor: ADMIN_COLORS.brandSoft, borderColor: BLUE },
  tagBtnText: { fontSize: 12, fontWeight: '600', color: ADMIN_COLORS.inkMuted },
  tagBtnTextActive: { color: BLUE },
  listItem: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: ADMIN_SPACING.md,
    paddingVertical: 10,
  },
  listBorder: {
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: ADMIN_COLORS.borderSubtle,
  },
  itemTitle: { fontSize: 13, fontWeight: '600', color: ADMIN_COLORS.ink },
  itemSub: { fontSize: 11, color: ADMIN_COLORS.inkMuted },
  itemAmount: { fontSize: 13, fontWeight: '700', color: ADMIN_COLORS.navy },
  emptyText: { fontSize: 13, color: ADMIN_COLORS.inkMuted, paddingVertical: 8 },
});

export default CustomerProfileModal;
