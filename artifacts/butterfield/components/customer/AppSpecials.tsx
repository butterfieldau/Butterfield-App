import { Feather } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { router, useLocalSearchParams } from 'expo-router';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AppState, Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useQueries } from '@tanstack/react-query';
import { useGetAppSpecials, type AppSpecial } from '@workspace/api-client-react';
import { api } from '@/lib/api';
import { useAuth } from '@/context/AuthContext';
import { useCart } from '@/context/CartContext';
import { fmtMoney, formatSydney } from '@/lib/appSpecials';

const BLUE = '#40C0F2';
const CHERRY = '#D20001';
const TEXT = '#1C1C1E';
const MUTED = '#8E8E93';
const BORDER = '#E5E5EA';

type Sel = AppSpecial['slots'][number]['selections'][number];

interface ProductData {
  id: string;
  name: string;
  imageUrl?: string;
  category?: string;
  isSoldOut?: boolean;
  active?: boolean;
  variants: { id: string; name: string; priceCents: number; isActive?: boolean }[];
  optionGroups: { id: string; name: string; options: { id: string; name: string; priceAdjustmentCents?: number; isActive?: boolean }[] }[];
  priceCents: number;
}

function useSpecialProducts(ids: string[], enabled: boolean) {
  const results = useQueries({
    queries: ids.map(id => ({
      queryKey: ['special-product', id],
      queryFn: () => api.products.get(id),
      enabled,
      staleTime: 60_000,
    })),
  });
  const map: Record<string, ProductData | undefined> = {};
  ids.forEach((id, i) => {
    const raw: any = results[i]?.data?.data;
    if (!raw) return;
    map[id] = {
      id, name: raw.name,
      imageUrl: raw.images?.[0] ?? raw.imageUrl ?? undefined,
      category: raw.category ?? raw.metadata?.category,
      isSoldOut: raw.isSoldOut, active: raw.active,
      variants: raw.variants ?? [],
      optionGroups: raw.optionGroups ?? [],
      priceCents: raw.priceCents ?? raw.prices?.[0]?.unit_amount ?? 0,
    };
  });
  return {
    map,
    loading: results.some(r => r.isLoading),
    failed: results.some(r => r.isError),
    refetch: () => results.forEach(r => r.refetch()),
  };
}

function variantOf(p: ProductData | undefined, s: Sel) {
  if (!p) return undefined;
  return s.variantId ? p.variants.find(v => v.id === s.variantId) : undefined;
}
function selPrice(p: ProductData | undefined, s: Sel): number {
  return variantOf(p, s)?.priceCents ?? p?.priceCents ?? 0;
}
function selEligible(p: ProductData | undefined, s: Sel): boolean {
  if (!p || p.active === false || p.isSoldOut) return false;
  if (s.variantId) { const v = variantOf(p, s); return !!v && v.isActive !== false; }
  return true;
}
function findOption(p: ProductData | undefined, id: string) {
  for (const g of p?.optionGroups ?? []) {
    const o = g.options.find(o => o.id === id);
    if (o) return { g, o };
  }
  return undefined;
}

export function AppSpecials() {
  const params = useLocalSearchParams<{ specialId?: string; pushId?: string }>();
  const requestedId = typeof params.specialId === 'string' ? params.specialId : undefined;
  const requestedKey = `${requestedId ?? ''}:${typeof params.pushId === 'string' ? params.pushId : ''}`;
  const openedRequest = useRef<string | null>(null);
  const { user } = useAuth();
  const isCustomer = user?.role === 'customer';
  const { data, isLoading, isError, refetch, isRefetching, isFetching } = useGetAppSpecials({
    query: {
      enabled: isCustomer, staleTime: 30_000, refetchInterval: 60_000,
      refetchOnMount: requestedId ? 'always' : true,
    } as any,
  });
  const [active, setActive] = useState<AppSpecial | null>(null);
  const [unavailableRequest, setUnavailableRequest] = useState(false);

  useEffect(() => {
    if (!isCustomer || !requestedId || !data || isLoading || isFetching || isError || openedRequest.current === requestedKey) return;
    openedRequest.current = requestedKey;
    const offer = data.enabled ? data.data.find(o => o.id === requestedId && o.status === 'live') : undefined;
    setUnavailableRequest(!offer);
    if (offer) setActive(offer);
  }, [isCustomer, requestedId, requestedKey, data, isLoading, isFetching, isError]);

  useEffect(() => {
    if (!isCustomer) return;
    const sub = AppState.addEventListener('change', st => { if (st === 'active') refetch(); });
    return () => sub.remove();
  }, [isCustomer, refetch]);

  // Customer app only: hidden unless signed in as a customer.
  if (!isCustomer) return null;
  if (isLoading) {
    return <View style={s.skel}><View style={[s.skelBar, { width: '40%' }]} /><View style={[s.skelCard]} /></View>;
  }
  if (isError) {
    return (
      <View style={s.errBox}>
        <Feather name="alert-circle" size={16} color={CHERRY} />
        <Text style={s.errText}>App specials could not load.</Text>
        <Pressable onPress={() => refetch()} hitSlop={8}><Text style={s.retry}>{isRefetching ? 'Retrying…' : 'Retry'}</Text></Pressable>
      </View>
    );
  }
  const live = (data?.enabled ? data.data : []).filter(o => o.status === 'live' && o.state === 'published');
  if (unavailableRequest) {
    return <View style={{ padding: 16, gap: 8 }}>
      <Text accessibilityRole="alert" style={{ color: TEXT }}>This special has ended or is no longer available.</Text>
      <Pressable accessibilityRole="button" onPress={() => setUnavailableRequest(false)}>
        <Text style={{ color: BLUE }}>Browse current specials</Text>
      </Pressable>
    </View>;
  }
  if (live.length === 0) return null;

  return (
    <View style={s.wrap}>
      <View style={s.head}>
        <Text style={s.title}>App specials</Text>
        <Text style={s.sub}>Customer app only. Not available in store or on tables.</Text>
      </View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 12 }}>
        {live.map(o => <SpecialCard key={`${o.id}-${o.version}`} offer={o} onChoose={() => setActive(o)} />)}
      </ScrollView>
      {active && <Chooser offer={active} onClose={() => setActive(null)} />}
    </View>
  );
}

function SpecialCard({ offer, onChoose }: { offer: AppSpecial; onChoose: () => void }) {
  const isCombo = offer.kind === 'combination';
  const allSel = offer.slots.flatMap(sl => sl.selections);
  const ids = useMemo(() => Array.from(new Set(allSel.map(x => x.productId))), [allSel]);
  const { map } = useSpecialProducts(ids, true);
  // Original price is only comparable for a single concrete selection.
  const single = !isCombo && allSel.length === 1 ? allSel[0] : null;
  const original = single && map[single.productId] ? selPrice(map[single.productId], single) : null;
  const showOriginal = original != null && original > offer.priceCents;

  return (
    <View style={s.card}>
      <View style={s.cardTop}>
        <View style={[s.tag, { backgroundColor: isCombo ? '#EBF7FD' : '#FDECEC' }]}>
          <Text style={[s.tagText, { color: isCombo ? '#0D8FC4' : CHERRY }]}>{isCombo ? 'COMBO' : 'MARKDOWN'}</Text>
        </View>
        <Text style={s.until}>Until {formatSydney(offer.endsAt)}</Text>
      </View>
      <Text style={s.cardName} numberOfLines={2}>{offer.name}</Text>
      <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 8 }}>
        <Text style={s.price}>{fmtMoney(offer.priceCents)}</Text>
        {showOriginal && <Text style={s.strike}>{fmtMoney(original!)}</Text>}
      </View>
      {isCombo ? (
        <Text style={s.note} numberOfLines={2}>{offer.slots.map(sl => sl.name).join(' + ')}. Fixed price; paid extras are added on top.</Text>
      ) : (
        <Text style={s.note} numberOfLines={3}>Applied automatically at checkout when you add the eligible item. Menu prices are unchanged.</Text>
      )}
      {isCombo ? (
        <Pressable style={s.cta} onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); onChoose(); }}>
          <Text style={s.ctaText}>Build combo</Text>
        </Pressable>
      ) : (
        <View style={{ gap: 6 }}>
          {ids.slice(0, 3).map(id => (
            <Pressable key={id} style={s.ctaGhost} onPress={() => { Haptics.selectionAsync(); router.push({ pathname: '/product', params: { id } } as any); }}>
              <Text style={s.ctaGhostText} numberOfLines={1}>{map[id]?.name ?? 'View item'}</Text>
              <Feather name="chevron-right" size={14} color="#0D8FC4" />
            </Pressable>
          ))}
        </View>
      )}
    </View>
  );
}

function Chooser({ offer, onClose }: { offer: AppSpecial; onClose: () => void }) {
  const insets = useSafeAreaInsets();
  const { addItemToCart } = useCart();
  const ids = useMemo(() => Array.from(new Set(offer.slots.flatMap(sl => sl.selections.map(x => x.productId)))), [offer]);
  const { map, loading, failed, refetch } = useSpecialProducts(ids, true);
  const [choice, setChoice] = useState<Record<string, number>>({});
  const [extras, setExtras] = useState<Record<string, string[]>>({});

  const chosen = (slotIdx: number): Sel | undefined => {
    const sl = offer.slots[slotIdx];
    const i = choice[sl.id];
    return i == null ? undefined : sl.selections[i];
  };
  const extrasFor = useCallback((slotId: string, sel: Sel | undefined) => {
    if (!sel) return [] as { id: string; name: string; cents: number }[];
    const p = map[sel.productId];
    return (extras[slotId] ?? []).filter(id => sel.extraOptionIds.includes(id)).map(id => {
      const f = findOption(p, id);
      return { id, name: f?.o.name ?? 'Extra', cents: f?.o.priceAdjustmentCents ?? 0 };
    });
  }, [extras, map]);

  const extrasTotal = offer.slots.reduce((sum, sl, i) => sum + extrasFor(sl.id, chosen(i)).reduce((a, e) => a + e.cents, 0), 0);
  // Normal (catalogue) cost of the chosen items: variant price + included options' normal cost + extras.
  const originalTotal = offer.slots.reduce((sum, sl, i) => {
    const sel = chosen(i);
    if (!sel) return sum;
    const p = map[sel.productId];
    const inc = sel.includedOptionIds.reduce((a, id) => a + (findOption(p, id)?.o.priceAdjustmentCents ?? 0), 0);
    return sum + selPrice(p, sel) + inc;
  }, 0) + extrasTotal;
  const ready = offer.slots.every((_, i) => !!chosen(i));
  const total = offer.priceCents + extrasTotal;

  const pick = (slotId: string, idx: number) => {
    Haptics.selectionAsync();
    setChoice(c => ({ ...c, [slotId]: idx }));
    setExtras(e => ({ ...e, [slotId]: [] }));
  };
  const toggleExtra = (slotId: string, id: string) => {
    Haptics.selectionAsync();
    setExtras(e => {
      const cur = e[slotId] ?? [];
      return { ...e, [slotId]: cur.includes(id) ? cur.filter(x => x !== id) : [...cur, id] };
    });
  };

  const add = () => {
    if (!ready) return;
    const groupId = `sp-${offer.id}-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
    const sels = offer.slots.map((_, i) => chosen(i)!);
    const weights = sels.map(sel => Math.max(selPrice(map[sel.productId], sel), 1));
    const wSum = weights.reduce((a, b) => a + b, 0);
    let allocated = 0;
    offer.slots.forEach((slot, i) => {
      const sel = sels[i];
      const p = map[sel.productId];
      const base = i === offer.slots.length - 1 ? offer.priceCents - allocated : Math.round((offer.priceCents * weights[i]) / wSum);
      allocated += base;
      const included = sel.includedOptionIds.map(id => findOption(p, id)).filter(Boolean).map(f => ({
        groupId: f!.g.id, groupName: f!.g.name, optionId: f!.o.id, optionName: f!.o.name, priceAdjustmentCents: 0,
      }));
      const paid = extrasFor(slot.id, sel).map(e => {
        const f = findOption(p, e.id)!;
        return { groupId: f.g.id, groupName: f.g.name, optionId: e.id, optionName: e.name, priceAdjustmentCents: e.cents };
      });
      const v = variantOf(p, sel);
      addItemToCart({
        productId: sel.productId, productName: p?.name ?? slot.name,
        variantId: sel.variantId ?? undefined, variantName: v?.name,
        basePriceCents: base,
        selectedOptions: [...included, ...paid],
        quantity: 1, imageUrl: p?.imageUrl, category: p?.category,
        special: { id: offer.id!, version: offer.version ?? 0, groupId, slotId: slot.id },
      });
    });
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    onClose();
  };

  return (
    <Modal visible transparent animationType="slide" onRequestClose={onClose} statusBarTranslucent>
      <View style={s.backdrop}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} />
        <View style={[s.sheet, { paddingBottom: Math.max(insets.bottom, 16) }]}>
          <View style={s.handle} />
          <View style={s.sheetHead}>
            <View style={{ flex: 1 }}>
              <Text style={s.sheetTitle}>{offer.name}</Text>
              <Text style={s.sheetSub}>Choose one for each part. {fmtMoney(offer.priceCents)} fixed price.</Text>
            </View>
            <Pressable onPress={onClose} hitSlop={10} style={s.close}><Feather name="x" size={18} color={TEXT} /></Pressable>
          </View>

          {loading ? (
            <View style={{ gap: 12, paddingVertical: 8 }}>
              {[0, 1].map(i => <View key={i} style={s.skelCard} />)}
            </View>
          ) : failed ? (
            <View style={s.centerBox}>
              <Feather name="wifi-off" size={28} color={MUTED} />
              <Text style={s.errText}>Some items could not be loaded.</Text>
              <Pressable style={s.cta} onPress={refetch}><Text style={s.ctaText}>Try again</Text></Pressable>
            </View>
          ) : (
            <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ gap: 20, paddingBottom: 12 }}>
              {offer.slots.map((slot, si) => {
                const sel = chosen(si);
                const eligible = slot.selections.filter(x => selEligible(map[x.productId], x)).length;
                const p = sel ? map[sel.productId] : undefined;
                return (
                  <View key={slot.id} style={{ gap: 8 }}>
                    <View style={s.slotHead}>
                      <Text style={s.slotName}>{si + 1}. {slot.name}</Text>
                      {sel ? <Feather name="check-circle" size={16} color="#34C759" /> : <Text style={s.req}>Required</Text>}
                    </View>
                    {eligible === 0 && <Text style={s.warn}>Nothing in this part is available right now.</Text>}
                    {slot.selections.map((x, xi) => {
                      const prod = map[x.productId];
                      const ok = selEligible(prod, x);
                      const on = choice[slot.id] === xi;
                      return (
                        <Pressable key={`${x.productId}-${x.variantId}-${xi}`} disabled={!ok} onPress={() => pick(slot.id, xi)}
                          style={[s.opt, on && s.optOn, !ok && { opacity: 0.45 }]}>
                          <View style={[s.radio, on && s.radioOn]}>{on && <View style={s.radioDot} />}</View>
                          <View style={{ flex: 1 }}>
                            <Text style={s.optName}>{prod?.name ?? 'Item'}</Text>
                            <Text style={s.optSub}>
                              {[variantOf(prod, x)?.name, !ok ? (prod?.isSoldOut ? 'Sold out' : 'Unavailable') : null].filter(Boolean).join(' · ') || 'Standard'}
                            </Text>
                          </View>
                        </Pressable>
                      );
                    })}
                    {sel && sel.includedOptionIds.length > 0 && (
                      <View style={s.incBox}>
                        <Text style={s.incLabel}>Included</Text>
                        <Text style={s.incText}>
                          {sel.includedOptionIds.map(id => findOption(p, id)?.o.name).filter(Boolean).join(', ') || 'Standard recipe'}
                        </Text>
                      </View>
                    )}
                    {sel && sel.extraOptionIds.length > 0 && (
                      <View style={{ gap: 6 }}>
                        <Text style={s.incLabel}>Optional extras</Text>
                        <View style={s.chips}>
                          {sel.extraOptionIds.map(id => {
                            const f = findOption(p, id);
                            if (!f || f.o.isActive === false) return null;
                            const on = (extras[slot.id] ?? []).includes(id);
                            const c = f.o.priceAdjustmentCents ?? 0;
                            return (
                              <Pressable key={id} onPress={() => toggleExtra(slot.id, id)} style={[s.chip, on && s.chipOn]}>
                                <Text style={[s.chipText, on && { color: '#fff' }]}>{f.o.name}  {c >= 0 ? '+' : ''}{fmtMoney(c)}</Text>
                              </Pressable>
                            );
                          })}
                        </View>
                      </View>
                    )}
                  </View>
                );
              })}
            </ScrollView>
          )}

          <View style={s.foot}>
            <View style={s.totalRow}>
              <Text style={s.totalLabel}>Fixed {fmtMoney(offer.priceCents)}{extrasTotal > 0 ? `  +  extras ${fmtMoney(extrasTotal)}` : ''}</Text>
              <View style={{ alignItems: 'flex-end' }}>
                {ready && originalTotal > total && <Text style={s.strike}>{fmtMoney(originalTotal)}</Text>}
                <Text style={s.totalVal}>{fmtMoney(total)}</Text>
              </View>
            </View>
            <Text style={s.fine}>Merchandise total. Existing fees and delivery charges are added at checkout.</Text>
            <Pressable disabled={!ready || loading || failed} onPress={add} style={[s.addBtn, (!ready || loading || failed) && { opacity: 0.4 }]}>
              <Text style={s.addText}>{ready ? 'Add combo to cart' : `Choose ${offer.slots.filter((_, i) => !chosen(i)).length} more`}</Text>
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const s = StyleSheet.create({
  wrap: { marginBottom: 18, gap: 10 },
  head: { gap: 2 },
  title: { fontSize: 18, fontWeight: '700', color: TEXT },
  sub: { fontSize: 12, color: MUTED },
  card: { width: 260, backgroundColor: '#fff', borderRadius: 20, padding: 16, gap: 8, borderWidth: 1, borderColor: BORDER, shadowColor: '#000', shadowOpacity: 0.05, shadowRadius: 8, shadowOffset: { width: 0, height: 2 }, elevation: 2 },
  cardTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  tag: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 6 },
  tagText: { fontSize: 10, fontWeight: '700', letterSpacing: 0.6 },
  until: { fontSize: 11, color: MUTED },
  cardName: { fontSize: 17, fontWeight: '700', color: TEXT },
  price: { fontSize: 24, fontWeight: '800', color: CHERRY },
  strike: { fontSize: 14, color: MUTED, textDecorationLine: 'line-through' },
  note: { fontSize: 12, color: MUTED, lineHeight: 17 },
  cta: { height: 44, borderRadius: 22, backgroundColor: CHERRY, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 20, marginTop: 4 },
  ctaText: { color: '#fff', fontWeight: '700', fontSize: 14 },
  ctaGhost: { height: 38, borderRadius: 19, backgroundColor: '#EBF7FD', flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 14 },
  ctaGhostText: { color: '#0D8FC4', fontWeight: '600', fontSize: 13, flex: 1 },
  skel: { gap: 10, marginBottom: 18 },
  skelBar: { height: 16, borderRadius: 8, backgroundColor: '#F2F2F7' },
  skelCard: { height: 110, borderRadius: 20, backgroundColor: '#F2F2F7' },
  errBox: { flexDirection: 'row', alignItems: 'center', gap: 8, padding: 12, borderRadius: 14, backgroundColor: '#FDECEC', marginBottom: 14 },
  errText: { flex: 1, color: TEXT, fontSize: 13 },
  retry: { color: CHERRY, fontWeight: '700', fontSize: 13 },
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'flex-end' },
  sheet: { maxHeight: '90%', backgroundColor: '#fff', borderTopLeftRadius: 28, borderTopRightRadius: 28, paddingHorizontal: 20, paddingTop: 10 },
  handle: { alignSelf: 'center', width: 36, height: 4, borderRadius: 2, backgroundColor: 'rgba(0,0,0,0.12)', marginBottom: 12 },
  sheetHead: { flexDirection: 'row', alignItems: 'flex-start', gap: 12, marginBottom: 14 },
  sheetTitle: { fontSize: 22, fontWeight: '700', color: TEXT },
  sheetSub: { fontSize: 13, color: MUTED, marginTop: 2 },
  close: { width: 32, height: 32, borderRadius: 16, backgroundColor: '#F2F2F7', alignItems: 'center', justifyContent: 'center' },
  centerBox: { alignItems: 'center', gap: 10, paddingVertical: 30 },
  slotHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  slotName: { fontSize: 15, fontWeight: '700', color: TEXT },
  req: { fontSize: 10, fontWeight: '700', color: '#D97706', backgroundColor: '#FEF3C7', paddingHorizontal: 8, paddingVertical: 2, borderRadius: 6, overflow: 'hidden' },
  warn: { fontSize: 12, color: CHERRY },
  opt: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12, borderRadius: 14, borderWidth: 1.5, borderColor: BORDER },
  optOn: { borderColor: BLUE, backgroundColor: '#F4FBFE' },
  radio: { width: 20, height: 20, borderRadius: 10, borderWidth: 2, borderColor: '#C7C7CC', alignItems: 'center', justifyContent: 'center' },
  radioOn: { borderColor: BLUE },
  radioDot: { width: 10, height: 10, borderRadius: 5, backgroundColor: BLUE },
  optName: { fontSize: 14, fontWeight: '600', color: TEXT },
  optSub: { fontSize: 12, color: MUTED, marginTop: 1 },
  incBox: { backgroundColor: '#F2F2F7', borderRadius: 12, padding: 10, gap: 2 },
  incLabel: { fontSize: 11, fontWeight: '700', color: MUTED, letterSpacing: 0.5, textTransform: 'uppercase' },
  incText: { fontSize: 13, color: TEXT },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { paddingHorizontal: 14, paddingVertical: 8, borderRadius: 20, borderWidth: 1.5, borderColor: BORDER },
  chipOn: { backgroundColor: BLUE, borderColor: BLUE },
  chipText: { fontSize: 13, fontWeight: '500', color: TEXT },
  foot: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: BORDER, paddingTop: 12, gap: 6 },
  totalRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' },
  totalLabel: { fontSize: 13, color: MUTED },
  totalVal: { fontSize: 22, fontWeight: '800', color: TEXT },
  fine: { fontSize: 11, color: MUTED },
  addBtn: { height: 52, borderRadius: 26, backgroundColor: CHERRY, alignItems: 'center', justifyContent: 'center', marginTop: 4 },
  addText: { color: '#fff', fontWeight: '700', fontSize: 15 },
});

export default AppSpecials;
