import { Feather } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import React, { useCallback, useState } from 'react';
import {
  ActivityIndicator, FlatList, Modal,
  Platform, Pressable,
  RefreshControl, ScrollView, Text, TextInput, View,
} from 'react-native';
import { row, scr, fp, det } from './crmCustomersStyles';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useQuery } from '@tanstack/react-query';
import {
  api,
  type CrmCustomer, type CrmInsights,
} from '@/lib/api';
import { CrmCustomerDetailModal } from './CrmCustomerDetailModal';
import { PeopleDirectoryRow, PeopleSearchBar, PeopleDirectoryState } from './PeopleDirectoryComponents';
import { AMBER, AMBER_SOFT, BG, BLUE, BLUE_SOFT, BORDER, CARD, GREEN, MUTED, NAVY, NAVY_SOFT, RED, TEXT, TRACK } from './kit/theme';
import { Button, FormCard, TextField } from './kit';

const TIER_CFG: Record<string, { label: string; color: string; bg: string }> = {
  blue:     { label: 'Blue',     color: BLUE, bg: BLUE_SOFT },
  bronze:   { label: 'Blue',     color: BLUE, bg: BLUE_SOFT },
  silver:   { label: 'Silver',   color: MUTED, bg: TRACK },
  gold:     { label: 'Gold',     color: AMBER, bg: AMBER_SOFT },
  black:    { label: 'Black',    color: NAVY, bg: NAVY_SOFT },
  platinum: { label: 'Black',    color: NAVY, bg: NAVY_SOFT },
};

const BADGE_CFG: Record<string, { label: string; bg: string; text: string }> = {
  vip:               { label: 'VIP',           bg: NAVY, text: AMBER },
  loyal:             { label: 'Loyal',          bg: GREEN, text: GREEN },
  returning:         { label: 'Returning',      bg: BLUE, text: BLUE },
  new:               { label: 'New',            bg: MUTED, text: MUTED },
  high_spend:        { label: 'High Spend',     bg: AMBER, text: AMBER },
  frequent_buyer:    { label: 'Frequent',       bg: BLUE, text: BLUE },
  inactive:          { label: 'Inactive',       bg: RED, text: RED },
  wholesale_partner: { label: 'Wholesale',      bg: GREEN, text: GREEN },
  needs_follow_up:   { label: 'Follow Up',      bg: AMBER, text: AMBER },
  flagged:           { label: 'Flagged',        bg: RED, text: RED },
  at_risk:           { label: 'At Risk',        bg: AMBER, text: AMBER },
  issue:             { label: 'Issue',          bg: RED, text: RED },
  regular:           { label: 'Regular',        bg: GREEN, text: GREEN },
  birthday_offer:    { label: 'Birthday Offer', bg: BLUE, text: BLUE },
};

const ALL_MANUAL_BADGES = [
  'vip', 'high_spend', 'needs_follow_up', 'flagged', 'loyal', 'frequent_buyer',
  'inactive', 'at_risk', 'issue', 'regular', 'birthday_offer',
];

const SEGMENT_CHIPS = [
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
];

const SEGMENT_LABEL: Record<string, string> = {
  vip: 'VIP', high_spend: 'High Spenders', inactive: 'Inactive', new: 'New',
  coffee_regular: 'Coffee Regulars', rewards_member: 'Rewards Members',
  delivery: 'Delivery', pickup: 'Pickup', wholesale: 'Wholesale',
};

function initials(name: string) {
  return name.split(' ').map(n => n[0]).join('').toUpperCase().slice(0, 2);
}
function fmtAUD(cents: number) {
  return `$${(cents / 100).toLocaleString('en-AU', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}
function fmtDate(iso: string | null | undefined) {
  if (!iso) return '—';
  return new Date(iso).toLocaleDateString([], { day: 'numeric', month: 'short', year: 'numeric' });
}
function fmtDateTime(iso: string | null | undefined) {
  return new Date(iso ?? '').toLocaleString([], { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
}
function isoToDdMmYyyy(iso: string | null | undefined): string {
  if (!iso) return '';
  const d = iso.slice(0, 10).split('-');
  return d.length === 3 ? `${d[2]}/${d[1]}/${d[0]}` : '';
}
function ddMmYyyyToIso(s: string): string | null {
  const parts = s.trim().split('/');
  if (parts.length !== 3 || parts[2].length !== 4) return null;
  return `${parts[2]}-${parts[1].padStart(2, '0')}-${parts[0].padStart(2, '0')}`;
}
function autoFormatBd(v: string): string {
  const digits = v.replace(/\D/g, '').slice(0, 8);
  if (digits.length <= 2) return digits;
  if (digits.length <= 4) return `${digits.slice(0, 2)}/${digits.slice(2)}`;
  return `${digits.slice(0, 2)}/${digits.slice(2, 4)}/${digits.slice(4)}`;
}


// ── Customer row ──────────────────────────────────────────────────────────────
function CustomerRow({ item, onPress, isLast }: { item: CrmCustomer; onPress: () => void; isLast: boolean }) {
  return (
    <View style={!isLast ? row.border : undefined}>
      <PeopleDirectoryRow
        name={item.name}
        detail={item.email}
        meta={`${fmtAUD(item.totalSpentCents)} · ${item.orderCount} ${item.orderCount === 1 ? 'order' : 'orders'}${item.lastOrderAt ? ` · last ${fmtDate(item.lastOrderAt)}` : ''}`}
        imageUrl={item.profileImage}
        badge={item.badges.map((b) => BADGE_CFG[b]?.label).find(Boolean)}
        badgeColor={item.badges.map((b) => BADGE_CFG[b]?.text).find(Boolean) ?? BLUE}
        showSeparator={false}
        onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); onPress(); }}
      />
    </View>
  );
}

// ── Filter panel ──────────────────────────────────────────────────────────────
type DatePreset      = '' | '7d' | '30d' | '90d';
type SpendPreset     = '' | '50' | '200' | '500';
type OrderPreset     = '' | '1' | '5' | '10';
type LastOrderPreset = '' | 'active7' | 'active30' | 'inactive30';

export interface CrmFilterState {
  dateFrom?: string; dateTo?: string;
  minSpendCents?: number; maxSpendCents?: number;
  minOrders?: number; maxOrders?: number;
  lastOrderFrom?: string; lastOrderTo?: string;
  searchOrders?: string;
}

function FilterPanel({ visible, onClose, onApply }: {
  visible: boolean;
  onClose: () => void;
  onApply: (filters: CrmFilterState) => void;
}) {
  const insets = useSafeAreaInsets();
  const [datePreset, setDatePreset]           = useState<DatePreset>('');
  const [spendPreset, setSpendPreset]         = useState<SpendPreset>('');
  const [orderPreset, setOrderPreset]         = useState<OrderPreset>('');
  const [lastOrderPreset, setLastOrderPreset] = useState<LastOrderPreset>('');
  const [searchOrders, setSearchOrders]       = useState('');

  const anyActive = !!(datePreset || spendPreset || orderPreset || lastOrderPreset || searchOrders.trim());

  const apply = () => {
    const dateRange = (() => {
      if (!datePreset) return {};
      const days = datePreset === '7d' ? 7 : datePreset === '30d' ? 30 : 90;
      const from  = new Date(Date.now() - days * 86400000);
      return { dateFrom: from.toISOString().slice(0, 10) };
    })();
    const spendMin  = spendPreset  ? parseInt(spendPreset, 10)  * 100 : undefined;
    const orderMin  = orderPreset  ? parseInt(orderPreset, 10)        : undefined;
    const lastRange = (() => {
      if (!lastOrderPreset) return {};
      const now = new Date();
      if (lastOrderPreset === 'active7')    return { lastOrderFrom: new Date(now.getTime() - 7  * 86400000).toISOString().slice(0, 10) };
      if (lastOrderPreset === 'active30')   return { lastOrderFrom: new Date(now.getTime() - 30 * 86400000).toISOString().slice(0, 10) };
      if (lastOrderPreset === 'inactive30') return { lastOrderTo:   new Date(now.getTime() - 30 * 86400000).toISOString().slice(0, 10) };
      return {};
    })();
    onApply({ ...dateRange, minSpendCents: spendMin, minOrders: orderMin, ...lastRange, searchOrders: searchOrders.trim() || undefined });
    onClose();
  };

  const clear = () => { setDatePreset(''); setSpendPreset(''); setOrderPreset(''); setLastOrderPreset(''); setSearchOrders(''); };

  const chipRow = (label: string, options: { key: string; label: string }[], value: string, set: (v: any) => void) => (
    <View style={{ marginBottom: 18 }}>
      <Text style={fp.filterLabel}>{label}</Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 6 }}>
        {options.map(o => (
          <Pressable key={o.key} onPress={() => { Haptics.selectionAsync(); set(value === o.key ? '' : o.key as any); }}
            style={[fp.chip, value === o.key && fp.chipActive]}>
            <Text style={[fp.chipText, value === o.key && fp.chipTextActive]}>{o.label}</Text>
          </Pressable>
        ))}
      </View>
    </View>
  );

  return (
    <Modal visible={visible} animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose}>
      <View style={{ flex: 1, backgroundColor: BG }}>
        <View style={[fp.header, { paddingTop: insets.top > 0 ? insets.top + 4 : 20 }]}>
          <Pressable onPress={onClose} style={det.headerBtn} hitSlop={10}>
            <Feather name="x" size={20} color={TEXT} />
          </Pressable>
          <Text style={fp.title}>Filters</Text>
          <Pressable onPress={clear} hitSlop={10} style={{ paddingHorizontal: 4 }}>
            <Text style={{ color: anyActive ? RED : MUTED, fontWeight: '600', fontSize: 14 }}>Clear</Text>
          </Pressable>
        </View>
        <ScrollView style={{ flex: 1 }} contentContainerStyle={{ padding: 20, paddingBottom: 40 }}>
          {chipRow('Joined', [
            { key: '7d', label: 'Last 7 days' },
            { key: '30d', label: 'Last 30 days' },
            { key: '90d', label: 'Last 90 days' },
          ], datePreset, setDatePreset)}
          {chipRow('Min Total Spend', [
            { key: '50',  label: '$50+' },
            { key: '200', label: '$200+' },
            { key: '500', label: '$500+' },
          ], spendPreset, setSpendPreset)}
          {chipRow('Min Order Count', [
            { key: '1',  label: '1+ orders' },
            { key: '5',  label: '5+ orders' },
            { key: '10', label: '10+ orders' },
          ], orderPreset, setOrderPreset)}
          {chipRow('Last Order', [
            { key: 'active7',    label: 'Active in 7d' },
            { key: 'active30',   label: 'Active in 30d' },
            { key: 'inactive30', label: 'No order 30d+' },
          ], lastOrderPreset, setLastOrderPreset)}
          <View style={{ marginBottom: 18 }}>
            <Text style={fp.filterLabel}>Search Order History</Text>
            <TextInput
              style={[det.input, { marginTop: 6, borderColor: BORDER }]}
              placeholder="e.g. Flat White, Classic Cookie"
              placeholderTextColor={MUTED}
              value={searchOrders}
              onChangeText={setSearchOrders}
              autoCapitalize="none"
            />
          </View>
        </ScrollView>
        <View style={{ padding: 20, borderTopWidth: 1, borderTopColor: BORDER, backgroundColor: CARD }}>
          <Pressable onPress={apply} style={det.actionBtn}>
            <Text style={{ color: CARD, fontWeight: '700', fontSize: 15 }}>Apply Filters</Text>
          </Pressable>
        </View>
      </View>
    </Modal>
  );
}

// ── CRM Insights strip ────────────────────────────────────────────────────────
function InsightsStrip({ insights }: { insights: CrmInsights | null }) {
  if (!insights) return null;
  const metrics = [
    { label: 'Total',    value: insights.totalCustomers ?? 0,  color: BLUE   },
    { label: 'New',      value: insights.newThisMonth ?? 0,    color: GREEN  },
    { label: 'Repeat',   value: insights.repeatCustomers ?? 0, color: BLUE },
    { label: 'Inactive', value: insights.inactiveCount ?? 0,   color: RED    },
  ];
  const topSpenders = (insights.topSpenders ?? []).slice(0, 5);
  return (
    <View style={{ backgroundColor: CARD, borderBottomWidth: 1, borderBottomColor: BORDER }}>
      <View style={{ flexDirection: 'row' }}>
        {metrics.map((m, i) => (
          <View key={m.label} style={{ flex: 1, alignItems: 'center', paddingVertical: 10, borderLeftWidth: i > 0 ? 1 : 0, borderLeftColor: BORDER }}>
            <Text style={{ fontSize: 17, fontWeight: '800', color: m.color }}>{m.value}</Text>
            <Text style={{ fontSize: 10, fontWeight: '600', color: MUTED, textTransform: 'uppercase', letterSpacing: 0.4 }}>{m.label}</Text>
          </View>
        ))}
      </View>
      {topSpenders.length > 0 && (
        <View style={{ flexDirection: 'row', alignItems: 'center', borderTopWidth: 1, borderTopColor: BORDER }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', paddingLeft: 14, paddingVertical: 8, gap: 6 }}>
            <Feather name="trending-up" size={13} color={AMBER} />
            <Text style={{ fontSize: 11, fontWeight: '700', color: AMBER, textTransform: 'uppercase', letterSpacing: 0.4 }}>Top spenders:</Text>
          </View>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 8, paddingVertical: 8 }}>
            {topSpenders.map((s, i) => (
              <View key={s.userId} style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                {i > 0 && <Text style={{ color: BORDER, fontSize: 11 }}>·</Text>}
                <Text style={{ fontSize: 11, color: TEXT, fontWeight: '600' }}>{s.name}</Text>
                <Text style={{ fontSize: 11, color: MUTED }}>({fmtAUD(s.totalSpentCents)})</Text>
              </View>
            ))}
          </ScrollView>
        </View>
      )}
    </View>
  );
}

// ── Main Customers tab ────────────────────────────────────────────────────────
export function CrmCustomersTab() {
  const [search, setSearch]             = useState('');
  const [segment, setSegment]           = useState('');
  const [selectedId, setSelectedId]     = useState<string | null>(null);
  const [refreshing, setRefreshing]     = useState(false);
  const [showFilters, setShowFilters]   = useState(false);
  const [filters, setFilters]           = useState<CrmFilterState>({});
  const [showSegments, setShowSegments] = useState(false);
  const [showAddCustomer, setShowAddCustomer] = useState(false);
  const [creatingCustomer, setCreatingCustomer] = useState(false);
  const [newCustomer, setNewCustomer] = useState({ name: '', email: '', phone: '', birthday: '' });
  const [createError, setCreateError] = useState('');

  const activeFilterCount = Object.values(filters).filter(v => v !== undefined && v !== '').length;
  const hasActiveFilter   = !!(search || segment || activeFilterCount > 0);

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ['director-customers', search, segment, filters],
    queryFn:  () => api.director.customers.list({ search, segment: segment || undefined, ...filters }),
    staleTime: 30_000,
  });

  const { data: insightsData } = useQuery({
    queryKey: ['crm-insights'],
    queryFn:  () => api.director.customers.insights(),
    staleTime: 120_000,
  });

  const customers: CrmCustomer[] = data?.data ?? [];
  const insights: CrmInsights | null = (insightsData?.data as any) ?? null;
  const onRefresh = useCallback(async () => { setRefreshing(true); await refetch(); setRefreshing(false); }, [refetch]);
  const createCustomer = async () => {
    const name = newCustomer.name.trim();
    const email = newCustomer.email.trim();
    const birthday = newCustomer.birthday.trim();
    if (!name || !email) { setCreateError('Name and email are required.'); return; }
    const birthdayIso = birthday ? ddMmYyyyToIso(birthday) : null;
    const parsedBirthday = birthdayIso ? new Date(`${birthdayIso}T00:00:00.000Z`) : null;
    if (birthday && (!birthdayIso || !parsedBirthday || Number.isNaN(parsedBirthday.getTime()) || parsedBirthday.toISOString().slice(0, 10) !== birthdayIso)) {
      setCreateError('Enter a valid birthday as DD/MM/YYYY.'); return;
    }
    setCreatingCustomer(true); setCreateError('');
    try {
      await api.director.customers.create({
        name, email, phone: newCustomer.phone.trim() || undefined, birthday: birthdayIso || undefined,
      });
      setNewCustomer({ name: '', email: '', phone: '', birthday: '' });
      setShowAddCustomer(false);
      await refetch();
    } catch (error) {
      setCreateError(error instanceof Error ? error.message : 'Could not create customer.');
    } finally { setCreatingCustomer(false); }
  };

  return (
    <View style={{ flex: 1 }}>
      <InsightsStrip insights={insights} />

      <View style={{ backgroundColor: CARD, borderBottomWidth: 1, borderBottomColor: BORDER }}>
        <View style={{ flexDirection: 'row', paddingHorizontal: 14, paddingVertical: 9, gap: 8 }}>
          <View style={{ flex: 1 }} />
          <Pressable onPress={() => { setCreateError(''); setShowAddCustomer(true); }} accessibilityRole="button" accessibilityLabel="Add customer"
            style={{ flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 12, minHeight: 36, borderRadius: 12, backgroundColor: NAVY }}>
            <Feather name="user-plus" size={14} color={CARD} />
            <Text style={{ color: CARD, fontSize: 12, fontWeight: '700' }}>Add customer</Text>
          </Pressable>
          <Pressable
            onPress={() => { Haptics.selectionAsync(); setShowSegments(s => !s); }}
            style={[scr.toolBtn, (showSegments || !!segment) && scr.toolBtnActive]}
          >
            <Feather name="layers" size={14} color={(showSegments || !!segment) ? CARD : MUTED} />
            <Text style={[scr.toolBtnText, (showSegments || !!segment) && scr.toolBtnTextActive]}>
              {segment ? (SEGMENT_LABEL[segment] ?? 'Segment') : 'Segments'}
            </Text>
          </Pressable>
          <Pressable
            onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); setShowFilters(true); }}
            style={[scr.toolBtn, activeFilterCount > 0 && scr.toolBtnActive]}
          >
            <Feather name="sliders" size={14} color={activeFilterCount > 0 ? CARD : MUTED} />
            <Text style={[scr.toolBtnText, activeFilterCount > 0 && scr.toolBtnTextActive]}>
              {activeFilterCount > 0 ? `Filter · ${activeFilterCount}` : 'Filter'}
            </Text>
          </Pressable>
        </View>

        <PeopleSearchBar value={search} onChangeText={setSearch} />

        {showSegments && (
          <ScrollView horizontal showsHorizontalScrollIndicator={false}
            contentContainerStyle={{ paddingHorizontal: 14, paddingBottom: 10, gap: 8, flexDirection: 'row' }}>
            {SEGMENT_CHIPS.map(chip => (
              <Pressable
                key={chip.key}
                onPress={() => { Haptics.selectionAsync(); setSegment(chip.key); if (chip.key) setShowSegments(false); }}
                style={[scr.chip, segment === chip.key && scr.chipActive]}
              >
                <Text style={[scr.chipText, segment === chip.key && scr.chipTextActive]}>{chip.label}</Text>
              </Pressable>
            ))}
          </ScrollView>
        )}
      </View>

      {isLoading ? <PeopleDirectoryState title="Loading customers" loading /> : isError ? (
        <PeopleDirectoryState title="Customers could not be loaded" description="Check the connection and try again." onRetry={() => { void refetch(); }} />
      ) : (
        <FlatList
          data={customers}
          keyExtractor={c => c.id}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={BLUE} />}
          style={{ backgroundColor: CARD }}
          contentContainerStyle={{ paddingBottom: 120 }}
          showsVerticalScrollIndicator={false}
          ListEmptyComponent={
            <View style={{ alignItems: 'center', marginTop: 80, gap: 12 }}>
              <Feather name="users" size={40} color={MUTED} />
              <Text style={{ color: MUTED, fontSize: 15 }}>
                {hasActiveFilter ? 'No customers match your filters.' : 'No customers yet.'}
              </Text>
              {hasActiveFilter && (
                <Pressable onPress={() => { setSearch(''); setSegment(''); setFilters({}); }}
                  style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 4 }}>
                  <Feather name="x-circle" size={15} color={BLUE} />
                  <Text style={{ color: BLUE, fontSize: 13, fontWeight: '600' }}>Clear all filters</Text>
                </Pressable>
              )}
            </View>
          }
          ListHeaderComponent={
            customers.length > 0 ? (
              <View style={{ paddingHorizontal: 16, paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: BORDER, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                <Text style={{ fontSize: 13, color: MUTED, fontWeight: '500' }}>
                  {customers.length} customer{customers.length !== 1 ? 's' : ''}
                  {segment ? ` · ${SEGMENT_LABEL[segment] ?? segment}` : ''}
                </Text>
                {hasActiveFilter && (
                  <Pressable onPress={() => { setSearch(''); setSegment(''); setFilters({}); }} hitSlop={8}>
                    <Text style={{ fontSize: 12, color: RED, fontWeight: '600' }}>Clear</Text>
                  </Pressable>
                )}
              </View>
            ) : null
          }
          renderItem={({ item, index }) => (
            <CustomerRow
              item={item}
              onPress={() => setSelectedId(item.id)}
              isLast={index === customers.length - 1}
            />
          )}
        />
      )}

      <FilterPanel
        visible={showFilters}
        onClose={() => setShowFilters(false)}
        onApply={(f) => setFilters(f)}
      />

      {!!(selectedId) && (
        <CrmCustomerDetailModal
          customerId={selectedId}
          onClose={() => setSelectedId(null)}
          onDelete={() => { setSelectedId(null); refetch(); }}
        />
      )}
      <Modal visible={showAddCustomer} animationType="slide" presentationStyle="pageSheet" onRequestClose={() => setShowAddCustomer(false)}>
        <View style={{ flex: 1, backgroundColor: BG, paddingTop: Platform.OS === 'ios' ? 20 : 8 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 18, paddingVertical: 14 }}>
            <Pressable onPress={() => setShowAddCustomer(false)} accessibilityLabel="Close add customer"><Feather name="x" size={20} color={NAVY} /></Pressable>
            <Text style={{ fontSize: 18, fontWeight: '700', color: NAVY }}>Add customer</Text>
            <View style={{ width: 24 }} />
          </View>
          <ScrollView contentContainerStyle={{ padding: 18, gap: 14, paddingBottom: 36 }} keyboardShouldPersistTaps="handled">
            <FormCard title="Contact">
              <TextField label="Name" value={newCustomer.name} onChangeText={name => setNewCustomer(v => ({ ...v, name }))} autoCapitalize="words" />
              <TextField label="Email" value={newCustomer.email} onChangeText={email => setNewCustomer(v => ({ ...v, email }))} keyboardType="email-address" autoCapitalize="none" />
              <TextField label="Phone (optional)" value={newCustomer.phone} onChangeText={phone => setNewCustomer(v => ({ ...v, phone }))} keyboardType="phone-pad" />
              <TextField label="Birthday DD/MM/YYYY (optional)" value={newCustomer.birthday} onChangeText={birthday => setNewCustomer(v => ({ ...v, birthday: autoFormatBd(birthday) }))} keyboardType="number-pad" />
            </FormCard>
            {createError ? <Text accessibilityRole="alert" style={{ color: RED, fontSize: 13 }}>{createError}</Text> : null}
            <Button title="Create customer" onPress={createCustomer} loading={creatingCustomer} disabled={creatingCustomer} />
          </ScrollView>
        </View>
      </Modal>
    </View>
  );
}

