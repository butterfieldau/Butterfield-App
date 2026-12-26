import { Feather } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator, Alert, FlatList, KeyboardAvoidingView, Modal,
  Platform, Pressable, RefreshControl, ScrollView, StyleSheet,
  Switch, Text, TextInput, View,
} from 'react-native';
import { useQuery, useQueryClient, useMutation } from '@tanstack/react-query';
import { api, type DirectorReward, type DirectorProduct, type DirectorRewardClaim } from '@/lib/api';
import { useRefreshControl } from '@/hooks/useRefreshControl';
import { styles } from './settingsStyles';
import { Badge, Button, Card, Chips, Empty, Notice, BLUE, TEXT, MUTED, BORDER, GREEN, RED, AMBER, CARD, RED_SOFT, GREEN_SOFT, AMBER_SOFT, BLUE_SOFT, TRACK, RAISED } from './kit';


const REWARD_CATEGORIES = ['food', 'drink', 'discount', 'experience', 'merchandise'];

function getErrorMessage(error: unknown, fallback = 'Something went wrong.'): string {
  if (error instanceof Error && error.message) return error.message;
  if (typeof error === 'object' && error && 'message' in error && typeof (error as { message?: unknown }).message === 'string') {
    return (error as { message: string }).message;
  }
  return fallback;
}

function daysUntilPurge(deletedAt: string): number {
  const deletedMs = new Date(deletedAt).getTime();
  const purgeMs   = deletedMs + 14 * 24 * 60 * 60 * 1000;
  return Math.max(0, Math.ceil((purgeMs - Date.now()) / (24 * 60 * 60 * 1000)));
}

function ProductPicker({ selectedId, onSelect }: { selectedId: string; onSelect: (id: string) => void }) {
  const [search, setSearch] = useState('');
  const { data, isLoading } = useQuery({
    queryKey: ['director-products-picker'],
    queryFn:  () => api.director.products(),
    staleTime: 60_000,
  });
  const products: DirectorProduct[] = (data?.data ?? []).filter((p: DirectorProduct) => p.isActive);
  const hasQuery       = search.trim().length > 0;
  const filtered       = hasQuery ? products.filter(p => p.name.toLowerCase().includes(search.toLowerCase().trim())) : [];
  const selectedProduct = products.find(p => p.id === selectedId);

  return (
    <View style={{ gap: 8 }}>
      <Text style={styles.fieldLabel}>Linked product (optional)</Text>
      {isLoading ? (
        <ActivityIndicator color={BLUE} size="small" style={{ alignSelf: 'flex-start' }} />
      ) : (
        <>
          {selectedProduct ? (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, padding: 12, backgroundColor: BLUE_SOFT, borderRadius: 10, borderWidth: 1, borderColor: BORDER }}>
              <Feather name="check-circle" size={16} color={BLUE} />
              <Text style={{ flex: 1, fontSize: 14, color: TEXT, fontWeight: '500' }} numberOfLines={1}>{selectedProduct.name}</Text>
              <Pressable onPress={() => { onSelect(''); setSearch(''); Haptics.selectionAsync(); }}>
                <Feather name="x" size={16} color={MUTED} />
              </Pressable>
            </View>
          ) : null}
          <TextInput
            style={[styles.input, { borderColor: BORDER, color: TEXT }]}
            value={search}
            onChangeText={setSearch}
            placeholder={selectedProduct ? 'Search to change product…' : 'Search products…'}
            placeholderTextColor={MUTED}
          />
          {hasQuery && (
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              {filtered.map((p: DirectorProduct) => (
                <Pressable
                  key={p.id}
                  onPress={() => { onSelect(p.id); setSearch(''); Haptics.selectionAsync(); }}
                  style={[styles.chip, {
                    backgroundColor: selectedId === p.id ? BLUE : TRACK,
                    borderColor: selectedId === p.id ? BLUE : BORDER,
                  }]}>
                  <Text style={[styles.chipText, { color: selectedId === p.id ? CARD : TEXT }]} numberOfLines={1}>
                    {p.name}
                  </Text>
                </Pressable>
              ))}
              {filtered.length === 0 && (
                <Text style={{ fontSize: 12, color: MUTED, paddingVertical: 4 }}>No products match "{search}"</Text>
              )}
            </View>
          )}
          {!hasQuery && !selectedProduct && (
            <Text style={{ fontSize: 12, color: MUTED }}>Type above to search all products.</Text>
          )}
        </>
      )}
    </View>
  );
}

function RewardModal({ visible, reward, onClose, onSuccess }: {
  visible: boolean; reward: DirectorReward | null; onClose: () => void; onSuccess: () => void;
}) {
  const [name,               setName]               = useState('');
  const [desc,               setDesc]               = useState('');
  const [pts,                setPts]                = useState('');
  const [category,           setCategory]           = useState('food');
  const [stock,              setStock]              = useState('');
  const [isAppOnly,          setIsAppOnly]          = useState(false);
  const [isActive,           setIsActive]           = useState(true);
  const [rewardType,         setRewardType]         = useState<'item_reward' | 'money_voucher' | 'cookie_any'>('item_reward');
  const [voucherDollars,     setVoucherDollars]     = useState('');
  const [linkedProductId,    setLinkedProductId]    = useState('');
  const [customerRedeemable, setCustomerRedeemable] = useState(true);
  const [claimExpiryDays,    setClaimExpiryDays]    = useState('');
  const [tierRestriction,    setTierRestriction]    = useState<string[]>([]);
  const [minOrderDollars,    setMinOrderDollars]    = useState('');
  const [autoGrantThreshold, setAutoGrantThreshold] = useState('');
  const [maxPerCustomer,     setMaxPerCustomer]     = useState('');
  const [availableUntil,     setAvailableUntil]     = useState('');
  const [loading,            setLoading]            = useState(false);
  const [error,              setError]              = useState('');

  useEffect(() => {
    if (reward) {
      setName(reward.name); setDesc(reward.description); setPts(String(reward.pointsCost));
      setCategory(reward.category); setStock(reward.stock != null ? String(reward.stock) : '');
      setIsAppOnly(reward.isAppOnly); setIsActive(reward.isActive);
      const rt = reward.rewardType;
      setRewardType(rt === 'money_voucher' ? 'money_voucher' : rt === 'cookie_any' ? 'cookie_any' : 'item_reward');
      setVoucherDollars(reward.voucherValueCents ? String(reward.voucherValueCents / 100) : '');
      setLinkedProductId(reward.linkedProductId ?? '');
      setCustomerRedeemable(reward.customerRedeemable !== false);
      setClaimExpiryDays(reward.claimExpiryDays != null ? String(reward.claimExpiryDays) : '');
      try {
        const tiers = reward.tierRestriction ? JSON.parse(reward.tierRestriction) : [];
        setTierRestriction(Array.isArray(tiers) ? tiers : []);
      } catch { setTierRestriction([]); }
      setMinOrderDollars(reward.minOrderValueCents ? String(reward.minOrderValueCents / 100) : '');
      setAutoGrantThreshold(reward.autoGrantPointsThreshold ? String(reward.autoGrantPointsThreshold) : '');
      setMaxPerCustomer(reward.maxPerCustomer != null ? String(reward.maxPerCustomer) : '');
      setAvailableUntil(reward.expiresAt ? reward.expiresAt.slice(0, 10) : '');
    } else {
      setName(''); setDesc(''); setPts(''); setCategory('food'); setStock('');
      setIsAppOnly(false); setIsActive(true); setRewardType('item_reward');
      setVoucherDollars(''); setLinkedProductId(''); setCustomerRedeemable(true);
      setClaimExpiryDays(''); setTierRestriction([]); setMinOrderDollars(''); setAutoGrantThreshold('');
      setMaxPerCustomer(''); setAvailableUntil('');
    }
    setError('');
  }, [reward, visible]);

  const submit = async () => {
    setError('');
    if (!name.trim()) { setError('Name is required.'); return; }
    const pointsCost = parseInt(pts, 10);
    if (isNaN(pointsCost) || pointsCost < 0) { setError('Points cost must be 0 or a positive number.'); return; }
    if (rewardType === 'money_voucher') {
      const dollars = parseFloat(voucherDollars);
      if (isNaN(dollars) || dollars < 0.01) { setError('Voucher value must be at least $0.01.'); return; }
    }
    setLoading(true);
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    try {
      const voucherValueCents         = rewardType === 'money_voucher' ? Math.round(parseFloat(voucherDollars) * 100) : null;
      const parsedExpiryDays          = claimExpiryDays.trim() ? parseInt(claimExpiryDays.trim(), 10) : null;
      const minOrderValueCents        = minOrderDollars.trim() ? Math.round(parseFloat(minOrderDollars) * 100) : null;
      const autoGrantPointsThreshold  = autoGrantThreshold.trim() ? parseInt(autoGrantThreshold.trim(), 10) : null;
      const tierRestrictionJson       = tierRestriction.length > 0 ? JSON.stringify(tierRestriction) : null;
      const parsedMaxPerCustomer      = maxPerCustomer.trim() ? parseInt(maxPerCustomer.trim(), 10) : null;
      const parsedAvailableUntil      = availableUntil.trim() ? availableUntil.trim() : null;
      const payload = {
        name: name.trim(), description: desc.trim(), pointsCost, category,
        stock: stock ? parseInt(stock, 10) : null, isAppOnly, isActive,
        rewardType, voucherValueCents,
        linkedProductId: linkedProductId.trim() || null,
        customerRedeemable,
        claimExpiryDays: parsedExpiryDays && parsedExpiryDays > 0 ? parsedExpiryDays : null,
        tierRestriction: tierRestrictionJson,
        minOrderValueCents: minOrderValueCents && minOrderValueCents > 0 ? minOrderValueCents : null,
        autoGrantPointsThreshold: autoGrantPointsThreshold && autoGrantPointsThreshold > 0 ? autoGrantPointsThreshold : null,
        maxPerCustomer: parsedMaxPerCustomer && parsedMaxPerCustomer > 0 ? parsedMaxPerCustomer : null,
        expiresAt: parsedAvailableUntil,
      };
      if (reward?.id) await api.director.updateReward(reward.id, payload);
      else            await api.director.createReward(payload);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      onSuccess();
    } catch (e) {
      setError(getErrorMessage(e));
    } finally { setLoading(false); }
  };

  return (
    <Modal visible={visible} animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <View style={[styles.modalHeader, { borderBottomColor: BORDER }]}>
          <Pressable onPress={onClose}><Text style={[styles.modalCancel, { color: MUTED }]}>Cancel</Text></Pressable>
          <Text style={styles.modalTitle}>{reward ? 'Edit Reward' : 'New Reward'}</Text>
          <Pressable onPress={submit} disabled={loading}>
            {loading ? <ActivityIndicator color={BLUE} /> : <Text style={[styles.modalSave, { color: BLUE }]}>Save</Text>}
          </Pressable>
        </View>
        <ScrollView contentContainerStyle={{ padding: 20, paddingBottom: 56, gap: 16 }} keyboardShouldPersistTaps="handled">
          {error ? <Text style={[styles.errorText, { color: RED }]}>{error}</Text> : null}

          <View style={{ gap: 8 }}>
            <Text style={styles.fieldLabel}>Reward type *</Text>
            <View style={{ flexDirection: 'row', gap: 8 }}>
              {([
                { value: 'item_reward',   label: 'Free item' },
                { value: 'money_voucher', label: 'Money off' },
                { value: 'cookie_any',    label: 'Free cookie' },
              ] as const).map(({ value: rt, label }) => (
                <Pressable key={rt} onPress={() => { setRewardType(rt); Haptics.selectionAsync(); }}
                  style={[styles.chip, { flex: 1, justifyContent: 'center', backgroundColor: rewardType === rt ? BLUE : TRACK, borderColor: rewardType === rt ? BLUE : BORDER }]}>
                  <Text style={[styles.chipText, { color: rewardType === rt ? CARD : TEXT }]}>{label}</Text>
                </Pressable>
              ))}
            </View>
            <Text style={{ fontSize: 11, color: MUTED, lineHeight: 15 }}>
              {rewardType === 'money_voucher'
                ? 'Deducts a fixed dollar amount from the cart total at checkout.'
                : rewardType === 'cookie_any'
                  ? 'Makes the cheapest cookie in the cart free. No linked product needed.'
                  : 'Adds one free linked product to the customer\'s cart at checkout.'}
            </Text>
          </View>

          {rewardType === 'money_voucher' && (
            <View style={{ gap: 6 }}>
              <Text style={styles.fieldLabel}>Voucher value (AUD) *</Text>
              <TextInput style={[styles.input, { borderColor: BORDER, color: TEXT }]} value={voucherDollars}
                onChangeText={setVoucherDollars} keyboardType="decimal-pad" placeholder="e.g. 5.00"
                placeholderTextColor={MUTED} />
              <Text style={{ fontSize: 11, color: MUTED }}>Customer gets this amount off their cart total.</Text>
            </View>
          )}

          {rewardType === 'item_reward' && (
            <ProductPicker selectedId={linkedProductId} onSelect={setLinkedProductId} />
          )}

          <View style={{ gap: 6 }}>
            <Text style={styles.fieldLabel}>Name *</Text>
            <TextInput style={[styles.input, { borderColor: BORDER, color: TEXT }]} value={name}
              onChangeText={setName} placeholder="e.g. Free Flat White" placeholderTextColor={MUTED} />
          </View>
          <View style={{ gap: 6 }}>
            <Text style={styles.fieldLabel}>Description</Text>
            <TextInput style={[styles.input, { borderColor: BORDER, color: TEXT, minHeight: 72 }]}
              value={desc} onChangeText={setDesc} multiline placeholder="What does the customer get?"
              placeholderTextColor={MUTED} textAlignVertical="top" />
          </View>
          <View style={{ gap: 6 }}>
            <Text style={styles.fieldLabel}>Points cost *</Text>
            <TextInput style={[styles.input, { borderColor: BORDER, color: TEXT }]} value={pts}
              onChangeText={setPts} keyboardType="number-pad" placeholder="e.g. 500" placeholderTextColor={MUTED} />
          </View>
          <View style={{ gap: 6 }}>
            <Text style={styles.fieldLabel}>Category</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
              {REWARD_CATEGORIES.map(c => (
                <Pressable key={c} onPress={() => setCategory(c)}
                  style={[styles.chip, { backgroundColor: category === c ? BLUE : TRACK, borderColor: category === c ? BLUE : BORDER }]}>
                  <Text style={[styles.chipText, { color: category === c ? CARD : TEXT }]}>{c}</Text>
                </Pressable>
              ))}
            </ScrollView>
          </View>
          <View style={{ gap: 6 }}>
            <Text style={styles.fieldLabel}>Stock limit (leave blank for unlimited)</Text>
            <TextInput style={[styles.input, { borderColor: BORDER, color: TEXT }]} value={stock}
              onChangeText={setStock} keyboardType="number-pad" placeholder="Unlimited" placeholderTextColor={MUTED} />
          </View>
          <View style={{ gap: 6 }}>
            <Text style={styles.fieldLabel}>Claim expiry (days, leave blank for default 30)</Text>
            <TextInput style={[styles.input, { borderColor: BORDER, color: TEXT }]} value={claimExpiryDays}
              onChangeText={setClaimExpiryDays} keyboardType="number-pad" placeholder="30" placeholderTextColor={MUTED} />
            <Text style={{ fontSize: 11, color: MUTED, lineHeight: 15 }}>
              How many days after claiming before the reward expires and points are restored. Default is 30 days.
            </Text>
          </View>

          <View style={{ gap: 8 }}>
            <Text style={styles.fieldLabel}>Tier restriction (leave empty = all tiers)</Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              {(['blue', 'silver', 'gold', 'black'] as const).map(tier => {
                const labels: Record<string, string> = { blue: 'Blue', silver: 'Silver', gold: 'Gold', black: 'Black' };
                const selected = tierRestriction.includes(tier);
                return (
                  <Pressable key={tier} onPress={() => {
                    Haptics.selectionAsync();
                    setTierRestriction(prev => selected ? prev.filter(t => t !== tier) : [...prev, tier]);
                  }} style={[styles.chip, { backgroundColor: selected ? BLUE : TRACK, borderColor: selected ? BLUE : BORDER }]}>
                    <Text style={[styles.chipText, { color: selected ? CARD : TEXT }]}>{labels[tier]}</Text>
                  </Pressable>
                );
              })}
            </View>
            <Text style={{ fontSize: 11, color: MUTED, lineHeight: 15 }}>
              Only selected tier members can claim this reward. Leave empty to allow all tiers.
            </Text>
          </View>

          <View style={{ gap: 6 }}>
            <Text style={styles.fieldLabel}>Minimum order value (AUD, optional)</Text>
            <TextInput style={[styles.input, { borderColor: BORDER, color: TEXT }]} value={minOrderDollars}
              onChangeText={setMinOrderDollars} keyboardType="decimal-pad" placeholder="e.g. 20.00"
              placeholderTextColor={MUTED} />
            <Text style={{ fontSize: 11, color: MUTED, lineHeight: 15 }}>
              Cart subtotal must reach this amount before the reward can be applied at checkout.
            </Text>
          </View>

          <View style={{ gap: 6 }}>
            <Text style={styles.fieldLabel}>Auto-grant points threshold (optional)</Text>
            <TextInput style={[styles.input, { borderColor: BORDER, color: TEXT }]} value={autoGrantThreshold}
              onChangeText={setAutoGrantThreshold} keyboardType="number-pad" placeholder="e.g. 1000"
              placeholderTextColor={MUTED} />
            <Text style={{ fontSize: 11, color: MUTED, lineHeight: 15 }}>
              Reward is automatically added to the customer's wallet once they reach this points total.
            </Text>
          </View>

          <View style={{ gap: 6 }}>
            <Text style={styles.fieldLabel}>Max per customer (leave blank for unlimited)</Text>
            <TextInput style={[styles.input, { borderColor: BORDER, color: TEXT }]} value={maxPerCustomer}
              onChangeText={setMaxPerCustomer} keyboardType="number-pad" placeholder="Unlimited"
              placeholderTextColor={MUTED} />
            <Text style={{ fontSize: 11, color: MUTED, lineHeight: 15 }}>
              Set to 1 to allow claiming once per customer lifetime. Leave blank for no limit.
            </Text>
          </View>

          <View style={{ gap: 6 }}>
            <Text style={styles.fieldLabel}>Available until (reward-level expiry, optional)</Text>
            <TextInput style={[styles.input, { borderColor: BORDER, color: TEXT }]} value={availableUntil}
              onChangeText={setAvailableUntil} placeholder="YYYY-MM-DD"
              placeholderTextColor={MUTED} autoCapitalize="none" autoCorrect={false} />
            <Text style={{ fontSize: 11, color: MUTED, lineHeight: 15 }}>
              After this date the reward disappears from the customer catalog. Distinct from per-claim expiry above.
            </Text>
          </View>

          <View style={styles.switchRow}>
            <Text style={styles.fieldLabel}>Claimable by customers in app</Text>
            <Switch value={customerRedeemable} onValueChange={v => { setCustomerRedeemable(v); Haptics.selectionAsync(); }}
              trackColor={{ false: BORDER, true: GREEN }} thumbColor={CARD} ios_backgroundColor={BORDER} />
          </View>
          <View style={styles.switchRow}>
            <Text style={styles.fieldLabel}>App-only reward</Text>
            <Switch value={isAppOnly} onValueChange={v => { setIsAppOnly(v); Haptics.selectionAsync(); }}
              trackColor={{ false: BORDER, true: BLUE }} thumbColor={CARD} ios_backgroundColor={BORDER} />
          </View>
          <View style={styles.switchRow}>
            <Text style={styles.fieldLabel}>Active</Text>
            <Switch value={isActive} onValueChange={v => { setIsActive(v); Haptics.selectionAsync(); }}
              trackColor={{ false: BORDER, true: GREEN }} thumbColor={CARD} ios_backgroundColor={BORDER} />
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const STATUS_COLOR: Record<string, { bg: string; text: string; label: string }> = {
  available:       { bg: GREEN_SOFT, text: GREEN, label: 'Available' },
  applied_to_cart: { bg: BLUE_SOFT, text: BLUE, label: 'In cart' },
  redeemed:        { bg: TRACK, text: MUTED, label: 'Redeemed' },
  expired:         { bg: AMBER_SOFT, text: AMBER, label: 'Expired' },
  cancelled:       { bg: RED_SOFT, text: RED, label: 'Cancelled' },
};

function ClaimsModal({ reward, onClose }: { reward: DirectorReward | null; onClose: () => void }) {
  const visible = !!reward;
  const { data, isLoading } = useQuery({
    queryKey: ['director-reward-claims', reward?.id],
    queryFn:  () => api.director.rewardClaims(reward!.id),
    enabled:  !!reward?.id,
    staleTime: 30_000,
  });
  const claims: DirectorRewardClaim[] = data?.data ?? [];

  const statusCounts = claims.reduce<Record<string, number>>((acc, c) => {
    acc[c.status] = (acc[c.status] ?? 0) + 1;
    return acc;
  }, {});

  return (
    <Modal visible={visible} animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose}>
      <View style={{ flex: 1, backgroundColor: CARD }}>
        <View style={[styles.modalHeader, { borderBottomColor: BORDER }]}>
          <Pressable onPress={onClose}><Text style={[styles.modalCancel, { color: MUTED }]}>Done</Text></Pressable>
          <View style={{ flex: 1, alignItems: 'center' }}>
            <Text style={styles.modalTitle} numberOfLines={1}>{reward?.name}</Text>
            <Text style={{ fontSize: 11, color: MUTED, marginTop: 1 }}>Claim history</Text>
          </View>
          <View style={{ width: 48 }} />
        </View>

        {isLoading ? (
          <View style={styles.center}><ActivityIndicator color={BLUE} /></View>
        ) : claims.length === 0 ? (
          <View style={styles.center}>
            <Feather name="users" size={32} color={MUTED} />
            <Text style={styles.emptyText}>No claims yet</Text>
            <Text style={{ fontSize: 12, color: MUTED, textAlign: 'center', marginTop: 4, paddingHorizontal: 32 }}>
              Nobody has claimed this reward yet.
            </Text>
          </View>
        ) : (
          <>
            <View style={{ flexDirection: 'row', padding: 16, gap: 8, flexWrap: 'wrap', borderBottomWidth: 1, borderBottomColor: BORDER }}>
              {Object.entries(statusCounts).map(([status, cnt]) => {
                const s = STATUS_COLOR[status] ?? { bg: TRACK, text: MUTED, label: status };
                return (
                  <View key={status} style={{ flexDirection: 'row', alignItems: 'center', gap: 5, backgroundColor: s.bg, paddingHorizontal: 10, paddingVertical: 5, borderRadius: 10 }}>
                    <Text style={{ fontSize: 13, fontWeight: '700', color: s.text }}>{cnt}</Text>
                    <Text style={{ fontSize: 12, color: s.text }}>{s.label}</Text>
                  </View>
                );
              })}
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5, backgroundColor: BLUE_SOFT, paddingHorizontal: 10, paddingVertical: 5, borderRadius: 10 }}>
                <Text style={{ fontSize: 13, fontWeight: '700', color: BLUE }}>{claims.length}</Text>
                <Text style={{ fontSize: 12, color: BLUE }}>total</Text>
              </View>
            </View>
            <FlatList
              data={claims}
              keyExtractor={c => c.id}
              contentContainerStyle={{ padding: 16, gap: 10, paddingBottom: 40 }}
              renderItem={({ item: c }) => {
                const s = STATUS_COLOR[c.status] ?? { bg: TRACK, text: MUTED, label: c.status };
                const claimedDate = new Date(c.claimedAt).toLocaleDateString('en-AU', { day: 'numeric', month: 'short', year: 'numeric' });
                const redeemedDate = c.redeemedAt ? new Date(c.redeemedAt).toLocaleDateString('en-AU', { day: 'numeric', month: 'short', year: 'numeric' }) : null;
                const expiresDate  = c.expiresAt  ? new Date(c.expiresAt).toLocaleDateString('en-AU',  { day: 'numeric', month: 'short', year: 'numeric' }) : null;
                const isExpired    = c.status === 'expired' || (c.expiresAt && new Date(c.expiresAt) < new Date() && c.status === 'available');
                return (
                  <View style={[styles.card, { backgroundColor: RAISED }]}>
                    <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 10 }}>
                      <View style={{ flex: 1, gap: 2 }}>
                        <Text style={{ fontSize: 14, fontWeight: '600', color: TEXT }} numberOfLines={1}>{c.customerName}</Text>
                        <Text style={{ fontSize: 12, color: MUTED }} numberOfLines={1}>{c.customerEmail}</Text>
                      </View>
                      <View style={[styles.chip, { backgroundColor: s.bg, borderColor: 'transparent' }]}>
                        <Text style={[styles.chipText, { color: s.text, fontSize: 11 }]}>{s.label.toUpperCase()}</Text>
                      </View>
                    </View>
                    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 8 }}>
                      <Text style={{ fontSize: 12, color: MUTED }}>Claimed {claimedDate}</Text>
                      {!!(redeemedDate) && <Text style={{ fontSize: 12, color: MUTED }}>· Redeemed {redeemedDate}</Text>}
                      {!!(expiresDate && !redeemedDate) && (
                        <Text style={{ fontSize: 12, color: isExpired ? RED : MUTED }}>
                          · {isExpired ? 'Expired' : 'Expires'} {expiresDate}
                        </Text>
                      )}
                    </View>
                    {!!(c.orderId) && (
                      <Text style={{ fontSize: 11, color: MUTED, marginTop: 4 }}>Order: {c.orderId.slice(0, 8)}…</Text>
                    )}
                  </View>
                );
              }}
            />
          </>
        )}
      </View>
    </Modal>
  );
}

const REWARD_TABS = ['Active', 'Deactivated', 'Deleted'] as const;
type RewardTabKey = typeof REWARD_TABS[number];

export function RewardsTab() {
  const qc = useQueryClient();
  const [modal,        setModal]        = useState(false);
  const [editing,      setEditing]      = useState<DirectorReward | null>(null);
  const [rTab,         setRTab]         = useState<RewardTabKey>('Active');
  const [claimsReward, setClaimsReward] = useState<DirectorReward | null>(null);

  const { data, isLoading, refetch } = useQuery({
    queryKey: ['director-rewards'],
    queryFn:  () => api.director.rewards(),
  });
  const { refreshing, onRefresh } = useRefreshControl(refetch);
  const allRewards = data?.data ?? [];

  const activeRewards      = allRewards.filter(r => !r.deletedAt && r.isActive);
  const deactivatedRewards = allRewards.filter(r => !r.deletedAt && !r.isActive);
  const deletedRewards     = allRewards.filter(r => !!r.deletedAt);

  const visibleRewards =
    rTab === 'Active'      ? activeRewards :
    rTab === 'Deactivated' ? deactivatedRewards :
                             deletedRewards;

  const deactivateMut = useMutation({
    mutationFn: (id: string) => api.director.updateReward(id, { isActive: false }),
    onSuccess:  () => qc.invalidateQueries({ queryKey: ['director-rewards'] }),
  });
  const deleteMut = useMutation({
    mutationFn: (id: string) => api.director.deleteReward(id),
    onSuccess:  () => { qc.invalidateQueries({ queryKey: ['director-rewards'] }); setRTab('Deleted'); },
  });
  const restoreMut = useMutation({
    mutationFn: (id: string) => api.director.restoreReward(id),
    onSuccess:  () => { qc.invalidateQueries({ queryKey: ['director-rewards'] }); setRTab('Active'); },
  });
  const activateMut = useMutation({
    mutationFn: (id: string) => api.director.updateReward(id, { isActive: true }),
    onSuccess:  () => { qc.invalidateQueries({ queryKey: ['director-rewards'] }); setRTab('Active'); },
  });

  const confirmDeactivate = (r: DirectorReward) =>
    Alert.alert('Deactivate Reward', `"${r.name}" will be hidden from customers but kept in your system.`, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Deactivate', style: 'destructive', onPress: () => {
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
        deactivateMut.mutate(r.id);
      }},
    ]);

  const confirmDelete = (r: DirectorReward) =>
    Alert.alert('Delete Reward', `"${r.name}" will be moved to the Deleted tab and permanently removed after 14 days.`, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: () => {
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
        deleteMut.mutate(r.id);
      }},
    ]);

  const confirmRestore = (r: DirectorReward) =>
    Alert.alert('Restore Reward', `"${r.name}" will be restored and made active again.`, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Restore', onPress: () => {
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
        restoreMut.mutate(r.id);
      }},
    ]);

  const openEdit = (r: DirectorReward) => { setEditing(r); setModal(true); };
  const openNew  = ()                   => { setEditing(null); setModal(true); };

  if (isLoading) {
    return <View style={styles.center}><ActivityIndicator color={BLUE} /></View>;
  }

  const tabCounts: Record<RewardTabKey, number> = {
    Active:      activeRewards.length,
    Deactivated: deactivatedRewards.length,
    Deleted:     deletedRewards.length,
  };

  return (
    <>
      <FlatList
        data={visibleRewards}
        keyExtractor={r => r.id}
        contentContainerStyle={{ padding: 18, gap: 14, paddingBottom: 100 }}
        showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={BLUE} />}
        ListHeaderComponent={
          <View style={{ gap: 12 }}>
            <Chips
              items={REWARD_TABS.map((key) => ({ key, label: `${key} · ${tabCounts[key]}` }))}
              value={rTab}
              onChange={setRTab}
            />
            {rTab === 'Active' ? <Button title="New reward" icon="plus" onPress={openNew} /> : null}
            {rTab === 'Deleted' && deletedRewards.length > 0
              ? <Notice tone="red" icon="clock" text="Deleted rewards are permanently removed after 14 days." />
              : null}
          </View>
        }
        ListEmptyComponent={
          <Empty icon={rTab === 'Deleted' ? 'trash-2' : rTab === 'Deactivated' ? 'eye-off' : 'star'}
            title={rTab === 'Deleted' ? 'No deleted rewards' : rTab === 'Deactivated' ? 'No deactivated rewards' : 'No active rewards'} />
        }
        renderItem={({ item: r }: { item: DirectorReward }) => {
          const isDeleted = !!r.deletedAt;
          const days      = isDeleted ? daysUntilPurge(r.deletedAt!) : null;
          return (
            <Card style={{
              backgroundColor: isDeleted ? RED_SOFT : CARD,
              borderColor: isDeleted ? RED : !r.isActive ? AMBER_SOFT : BORDER,
              opacity: isDeleted ? 0.9 : 1,
            }}>
              {isDeleted && (
                <Notice tone="red" icon="clock" text={`Permanently deleted in ${days} day${days !== 1 ? 's' : ''}`} />
              )}
              <View style={styles.rewardHeader}>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.rewardName, isDeleted && { color: MUTED, textDecorationLine: 'line-through' }]}>{r.name}</Text>
                  <Text style={styles.rewardDesc} numberOfLines={1}>{r.description}</Text>
                </View>
                <View style={{ alignItems: 'flex-end', gap: 4 }}>
                  <Text style={[styles.rewardPts, { color: isDeleted ? MUTED : BLUE }]}>{r.pointsCost.toLocaleString()} pts</Text>
                  <Badge label={isDeleted ? 'Deleted' : r.isActive ? 'Active' : 'Inactive'}
                    tone={isDeleted ? 'red' : r.isActive ? 'green' : 'amber'} />
                </View>
              </View>
              <View style={styles.rewardMeta}>
                <Text style={styles.rewardMetaText}>#{r.category}</Text>
                <Text style={styles.rewardMetaText}>
                  · {r.rewardType === 'money_voucher' ? `Voucher $${((r.voucherValueCents ?? 0) / 100).toFixed(2)}` : r.rewardType === 'cookie_any' ? 'Free cookie' : r.rewardType === 'birthday_cookie' ? 'Birthday cookie' : 'Free item'}
                </Text>
                {r.isAppOnly     && <Text style={styles.rewardMetaText}>· App only</Text>}
                {r.stock != null && <Text style={styles.rewardMetaText}>· Stock: {r.stock}</Text>}
                {(r.claimCount ?? 0) > 0 && <Text style={styles.rewardMetaText}>· {r.claimCount} redeemed</Text>}
                {r.maxPerCustomer != null && (
                  <Badge label={r.maxPerCustomer === 1 ? '1× only' : `${r.maxPerCustomer}× max`} tone="blue" />
                )}
                {!!(r.expiresAt) && (
                  <Badge label={`Until ${new Date(r.expiresAt).toLocaleDateString('en-AU', { day: 'numeric', month: 'short', year: 'numeric' })}`} tone="amber" />
                )}
              </View>
              <View style={styles.rewardActions}>
                {isDeleted ? (
                  <>
                    <Pressable onPress={() => { Haptics.selectionAsync(); setClaimsReward(r); }}
                  style={[styles.actionBtn, { borderColor: BLUE + '40', backgroundColor: BLUE_SOFT }]}>
                      <Feather name="users" size={13} color={BLUE} />
                      <Text style={[styles.actionBtnText, { color: BLUE }]}>Claims</Text>
                    </Pressable>
                    <Pressable onPress={() => confirmRestore(r)}
                      style={[styles.actionBtn, { borderColor: GREEN + '60', backgroundColor: GREEN_SOFT, flex: 1 }]}>
                      <Feather name="rotate-ccw" size={13} color={GREEN} />
                      <Text style={[styles.actionBtnText, { color: GREEN }]}>Restore</Text>
                    </Pressable>
                  </>
                ) : (
                  <>
                    <Pressable onPress={() => { Haptics.selectionAsync(); setClaimsReward(r); }}
                      style={[styles.actionBtn, { borderColor: BLUE + '40', backgroundColor: BLUE_SOFT }]}>
                      <Feather name="users" size={13} color={BLUE} />
                      <Text style={[styles.actionBtnText, { color: BLUE }]}>Claims</Text>
                    </Pressable>
                    <Pressable onPress={() => openEdit(r)}
                      style={[styles.actionBtn, { borderColor: BLUE + '40', backgroundColor: BLUE_SOFT }]}>
                      <Feather name="edit-2" size={13} color={BLUE} />
                      <Text style={[styles.actionBtnText, { color: BLUE }]}>Edit</Text>
                    </Pressable>
                    {r.isActive ? (
                      <Pressable onPress={() => confirmDeactivate(r)}
                        style={[styles.actionBtn, { borderColor: AMBER + '60', backgroundColor: AMBER_SOFT }]}>
                        <Feather name="eye-off" size={13} color={AMBER} />
                        <Text style={[styles.actionBtnText, { color: AMBER }]}>Deactivate</Text>
                      </Pressable>
                    ) : (
                      <Pressable onPress={() => { Haptics.selectionAsync(); activateMut.mutate(r.id); }}
                        style={[styles.actionBtn, { borderColor: GREEN + '60', backgroundColor: GREEN_SOFT }]}>
                        <Feather name="eye" size={13} color={GREEN} />
                        <Text style={[styles.actionBtnText, { color: GREEN }]}>Activate</Text>
                      </Pressable>
                    )}
                    <Pressable onPress={() => confirmDelete(r)}
                      style={[styles.actionBtn, { borderColor: RED + '40', backgroundColor: RED_SOFT }]}>
                      <Feather name="trash-2" size={13} color={RED} />
                      <Text style={[styles.actionBtnText, { color: RED }]}>Delete</Text>
                    </Pressable>
                  </>
                )}
              </View>
            </Card>
          );
        }}
      />
      <RewardModal
        visible={modal} reward={editing}
        onClose={() => setModal(false)}
        onSuccess={() => { setModal(false); qc.invalidateQueries({ queryKey: ['director-rewards'] }); }}
      />
      <ClaimsModal
        reward={claimsReward}
        onClose={() => setClaimsReward(null)}
      />
    </>
  );
}
