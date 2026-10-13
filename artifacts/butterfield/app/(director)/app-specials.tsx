import { Feather } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import React, { useMemo, useState } from 'react';
import {
  ActivityIndicator, KeyboardAvoidingView, Modal, Platform, Pressable, RefreshControl,
  ScrollView, StyleSheet, Switch, Text, TextInput, View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  getGetAppSpecialsQueryKey, getGetDirectorAppSpecialsQueryKey,
  useCreateAppSpecial, useGetDirectorAppSpecials, useSetAppSpecialsEnablement, useUpdateAppSpecial,
  type AppSpecial,
} from '@workspace/api-client-react';
import { DirectorTabScreen } from '@/components/DirectorTabScreen';
import { DirectorEmptyState } from '@/components/DirectorEmptyState';
import { api } from '@/lib/api';
import { useAuth } from '@/context/AuthContext';
import { BLUE, CARD, GREEN, AMBER, RED, TEXT, MUTED, BORDER, NAVY } from '@/components/director/directorColors';
import {
  fmtMoney, formatSydney, instantToSydneyInputs, nowSydneyInputs, sydneyToInstant, SYDNEY_TZ,
} from '@/lib/appSpecials';

type Slot = AppSpecial['slots'][number];
type Sel = Slot['selections'][number];

interface Draft {
  id?: string;
  version?: number;
  state: AppSpecial['state'];
  name: string;
  kind: AppSpecial['kind'];
  price: string;
  startDate: string; startTime: string;
  endDate: string; endTime: string;
  slots: Slot[];
}

const rid = () => `s${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;
const errMsg = (e: unknown) => (e as any)?.data?.error ?? (e as any)?.message ?? 'Something went wrong';

function newDraft(kind: AppSpecial['kind']): Draft {
  const n = nowSydneyInputs();
  return {
    state: 'draft', kind,
    name: kind === 'combination' ? 'Cookie + Soft Serve' : '',
    price: kind === 'combination' ? '12.00' : '',
    startDate: n.date, startTime: n.time, endDate: '', endTime: '23:59',
    slots: kind === 'combination'
      ? [{ id: rid(), name: 'Cookie', selections: [] }, { id: rid(), name: 'Soft Serve', selections: [] }]
      : [{ id: rid(), name: 'Item', selections: [] }],
  };
}

function toDraft(o: AppSpecial): Draft {
  const a = instantToSydneyInputs(o.startsAt), b = instantToSydneyInputs(o.endsAt);
  return {
    id: o.id, version: o.version, state: o.state, name: o.name, kind: o.kind,
    price: (o.priceCents / 100).toFixed(2),
    startDate: a.date, startTime: a.time, endDate: b.date, endTime: b.time,
    slots: o.slots.map(s => ({ ...s, selections: s.selections.map(x => ({ ...x })) })),
  };
}

const STATUS_STYLE: Record<string, { bg: string; fg: string; label: string }> = {
  live: { bg: '#34C75920', fg: '#1E8E3E', label: 'LIVE' },
  scheduled: { bg: '#1493FF18', fg: '#0A6BC4', label: 'SCHEDULED' },
  paused: { bg: '#F59E0B20', fg: '#B45309', label: 'PAUSED' },
  draft: { bg: '#8E8E9320', fg: '#636366', label: 'DRAFT' },
  ended: { bg: '#EF444418', fg: '#B91C1C', label: 'ENDED' },
};

function Badge({ status }: { status?: string }) {
  const st = STATUS_STYLE[status ?? 'draft'] ?? STATUS_STYLE.draft;
  return (
    <View style={{ backgroundColor: st.bg, borderRadius: 5, paddingHorizontal: 7, paddingVertical: 2 }}>
      <Text style={{ fontSize: 10, fontWeight: '700', color: st.fg, letterSpacing: 0.6 }}>{st.label}</Text>
    </View>
  );
}

function validate(d: Draft, products: Record<string, any>): { errors: string[]; startsAt?: string; endsAt?: string; priceCents?: number } {
  const errors: string[] = [];
  if (!d.name.trim()) errors.push('Name is required.');
  const price = Number(d.price);
  const priceCents = Math.round(price * 100);
  if (!d.price.trim() || !Number.isFinite(price) || priceCents <= 0) errors.push('Enter an advertised price above $0.00.');
  const s = sydneyToInstant(d.startDate, d.startTime);
  const e = sydneyToInstant(d.endDate, d.endTime);
  if (!s.ok) errors.push(`Start: ${s.error}`);
  if (!e.ok) errors.push(`End: ${e.error}`);
  if (s.ok && e.ok && Date.parse(e.iso) <= Date.parse(s.iso)) errors.push('End must be after start.');
  d.slots.forEach(sl => {
    if (!sl.name.trim()) errors.push('Every slot needs a name.');
    if (sl.selections.length === 0) errors.push(`"${sl.name || 'Slot'}" needs at least one eligible product.`);
    sl.selections.forEach(x => {
      const p = products[x.productId];
      if (!p) return;
      if ((p.variants ?? []).length > 0 && !x.variantId) errors.push(`${p.name}: choose a variant.`);
      (p.optionGroups ?? []).forEach((g: any) => {
        if (g.selectionType === 'text' || !g.isRequired) return;
        const ids = (g.options ?? []).map((o: any) => o.id);
        if (!x.includedOptionIds.some(i => ids.includes(i))) errors.push(`${p.name}: "${g.name}" is required — mark an option as included.`);
      });
    });
  });
  return {
    errors, priceCents,
    startsAt: s.ok ? s.iso : undefined, endsAt: e.ok ? e.iso : undefined,
  };
}

export default function AppSpecialsScreen() {
  const insets = useSafeAreaInsets();
  const qc = useQueryClient();
  const { user } = useAuth();
  const canManage = user?.role === 'director' || user?.role === 'master';
  const { data, isLoading, isError, error, refetch, isRefetching } = useGetDirectorAppSpecials({ query: { refetchInterval: 30_000, enabled: canManage } as any });
  const enablement = useSetAppSpecialsEnablement();
  const update = useUpdateAppSpecial();
  const [editing, setEditing] = useState<Draft | null>(null);
  const [banner, setBanner] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [typePicker, setTypePicker] = useState(false);

  const refresh = () => Promise.all([
    qc.invalidateQueries({ queryKey: getGetDirectorAppSpecialsQueryKey() }),
    qc.invalidateQueries({ queryKey: getGetAppSpecialsQueryKey() }),
  ]);

  const toggleEnabled = (v: boolean) => {
    Haptics.selectionAsync();
    enablement.mutate({ data: { enabled: v } }, {
      onSuccess: async () => { await refresh(); setBanner({ kind: 'ok', text: v ? 'App specials are now enabled for customers.' : 'App specials are switched off.' }); },
      onError: e => setBanner({ kind: 'err', text: errMsg(e) }),
    });
  };

  const setState = (o: AppSpecial, state: AppSpecial['state']) => {
    if (!o.id) return;
    Haptics.selectionAsync();
    setBusyId(o.id);
    const { id, status, ...rest } = o;
    update.mutate({ id: o.id, data: { ...rest, id, version: o.version, state } }, {
      onSuccess: async () => { await refresh(); setBanner({ kind: 'ok', text: `"${o.name}" ${state === 'published' ? 'published' : state === 'paused' ? 'paused' : 'moved to draft'}.` }); },
      onError: e => setBanner({ kind: 'err', text: errMsg(e) + ' Pull to refresh if someone else edited this offer.' }),
      onSettled: () => setBusyId(null),
    });
  };

  if (!canManage) {
    return (
      <DirectorTabScreen title="App Specials">
        <DirectorEmptyState icon="lock" title="Directors only" description="App specials can only be managed by a director or master account." />
      </DirectorTabScreen>
    );
  }

  const offers = data?.data ?? [];
  const enabled = data?.enabled ?? false;

  return (
    <DirectorTabScreen
      title="App Specials"
      subtitle="Customer app only"
      headerRight={
        <Pressable onPress={() => setTypePicker(true)} style={s.addBtn} testID="add-special">
          <Feather name="plus" size={16} color="#fff" /><Text style={s.addBtnText}>New</Text>
        </Pressable>
      }
    >
      <ScrollView
        contentContainerStyle={{ padding: 16, paddingBottom: insets.bottom + 120, gap: 14 }}
        refreshControl={<RefreshControl refreshing={isRefetching && !isLoading} onRefresh={() => refetch()} tintColor={BLUE} />}
        keyboardShouldPersistTaps="handled"
      >
        {banner && (
          <Pressable onPress={() => setBanner(null)} style={[s.banner, banner.kind === 'err' ? { backgroundColor: '#FDECEC' } : { backgroundColor: '#E8F7EC' }]}>
            <Feather name={banner.kind === 'err' ? 'alert-circle' : 'check-circle'} size={16} color={banner.kind === 'err' ? RED : GREEN} />
            <Text style={s.bannerText}>{banner.text}</Text>
            <Feather name="x" size={14} color={MUTED} />
          </Pressable>
        )}

        {/* Enablement */}
        <View style={s.panel}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            <View style={{ flex: 1 }}>
              <Text style={s.panelTitle}>Show specials to customers</Text>
              <Text style={s.panelSub}>{enabled ? 'On. Live offers appear in the customer app menu.' : 'Off. Nothing below is visible or purchasable.'}</Text>
            </View>
            {enablement.isPending ? <ActivityIndicator color={BLUE} /> : (
              <Switch value={enabled} disabled={isLoading || isError} onValueChange={toggleEnabled}
                trackColor={{ false: '#E5E5EA', true: '#34C759' }} thumbColor="#fff" ios_backgroundColor="#E5E5EA" />
            )}
          </View>
          <View style={s.rules}>
            <Rule text="Customer app only. Excludes POS, wholesale and table ordering." />
            <Rule text="Customers pay the advertised merchandise price plus existing fees and any paid extras." />
            <Rule text="Catalogue and Stripe prices are never changed by a special." />
            <Rule text={`All times are Australia/Sydney (${SYDNEY_TZ}), regardless of your device.`} />
          </View>
        </View>

        {isLoading && [0, 1].map(i => <View key={i} style={s.skel} />)}

        {isError && (
          <View style={[s.panel, { alignItems: 'center', gap: 10 }]}>
            <Feather name="alert-triangle" size={26} color={RED} />
            <Text style={s.panelTitle}>Could not load specials</Text>
            <Text style={s.panelSub}>{errMsg(error)}</Text>
            <Pressable onPress={() => refetch()} style={s.primary}><Text style={s.primaryText}>Try again</Text></Pressable>
          </View>
        )}

        {!isLoading && !isError && offers.length === 0 && (
          <DirectorEmptyState icon="zap" title="No specials yet"
            description="Create a markdown or a Cookie + Soft Serve combo for customer-app orders."
            action={{ label: 'Create a special', onPress: () => setTypePicker(true) }} />
        )}

        {offers.map(o => {
          const busy = busyId === o.id;
          const count = o.slots.reduce((n, sl) => n + sl.selections.length, 0);
          return (
            <View key={o.id} style={s.panel}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                <Text style={[s.panelTitle, { flexShrink: 1 }]} numberOfLines={1}>{o.name}</Text>
                <Badge status={o.status} />
              </View>
              <Text style={s.price}>{fmtMoney(o.priceCents)}
                <Text style={s.kind}>   {o.kind === 'combination' ? 'Combination' : 'Markdown'}</Text></Text>
              <Text style={s.panelSub}>{formatSydney(o.startsAt)}  to  {formatSydney(o.endsAt)}</Text>
              <Text style={s.panelSub}>
                {o.slots.map(sl => `${sl.name} (${sl.selections.length})`).join('  ·  ')}  ·  {count} eligible {count === 1 ? 'item' : 'items'}
              </Text>
              <View style={s.actions}>
                <Pressable style={s.ghost} onPress={() => setEditing(toDraft(o))}><Feather name="edit-2" size={14} color={BLUE} /><Text style={s.ghostText}>Edit</Text></Pressable>
                {o.state !== 'published' && (
                  <Pressable disabled={busy} style={[s.solid, { backgroundColor: GREEN }]} onPress={() => setState(o, 'published')}>
                    {busy ? <ActivityIndicator color="#fff" size="small" /> : <Text style={s.solidText}>Publish</Text>}
                  </Pressable>
                )}
                {o.state === 'published' && (
                  <Pressable disabled={busy} style={[s.solid, { backgroundColor: AMBER }]} onPress={() => setState(o, 'paused')}>
                    {busy ? <ActivityIndicator color="#fff" size="small" /> : <Text style={s.solidText}>Pause</Text>}
                  </Pressable>
                )}
                {o.state === 'paused' && (
                  <Pressable disabled={busy} style={s.ghost} onPress={() => setState(o, 'draft')}><Text style={s.ghostText}>To draft</Text></Pressable>
                )}
              </View>
            </View>
          );
        })}
      </ScrollView>

      <Modal visible={typePicker} transparent animationType="fade" onRequestClose={() => setTypePicker(false)}>
        <Pressable style={s.scrim} onPress={() => setTypePicker(false)}>
          <View style={s.pickCard}>
            <Text style={s.panelTitle}>New special</Text>
            <Pressable style={s.pickRow} onPress={() => { setTypePicker(false); setEditing(newDraft('combination')); }}>
              <Feather name="layers" size={20} color={BLUE} />
              <View style={{ flex: 1 }}><Text style={s.pickTitle}>Cookie + Soft Serve combo</Text><Text style={s.panelSub}>Fixed $12.00 price, customer picks one item per slot</Text></View>
            </Pressable>
            <Pressable style={s.pickRow} onPress={() => { setTypePicker(false); setEditing(newDraft('markdown')); }}>
              <Feather name="tag" size={20} color={BLUE} />
              <View style={{ flex: 1 }}><Text style={s.pickTitle}>Markdown</Text><Text style={s.panelSub}>Special price on chosen products, applied at checkout</Text></View>
            </Pressable>
          </View>
        </Pressable>
      </Modal>

      {editing && (
        <Editor
          initial={editing}
          onClose={() => setEditing(null)}
          onSaved={async (msg) => { setEditing(null); await refresh(); setBanner({ kind: 'ok', text: msg }); }}
        />
      )}
    </DirectorTabScreen>
  );
}

function Rule({ text }: { text: string }) {
  return (
    <View style={{ flexDirection: 'row', gap: 8, alignItems: 'flex-start' }}>
      <Feather name="info" size={13} color={MUTED} style={{ marginTop: 2 }} />
      <Text style={[s.panelSub, { flex: 1 }]}>{text}</Text>
    </View>
  );
}

// ─── Editor ───────────────────────────────────────────────────────────────────
function Editor({ initial, onClose, onSaved }: { initial: Draft; onClose: () => void; onSaved: (msg: string) => void }) {
  const insets = useSafeAreaInsets();
  const create = useCreateAppSpecial();
  const update = useUpdateAppSpecial();
  const [d, setD] = useState<Draft>(initial);
  const [picker, setPicker] = useState<string | null>(null); // slot id
  const [loaded, setLoaded] = useState<Record<string, any>>({});
  const [showErrors, setShowErrors] = useState(false);
  const [serverErr, setServerErr] = useState<string | null>(null);
  const saving = create.isPending || update.isPending;

  const v = useMemo(() => validate(d, loaded), [d, loaded]);
  const set = (p: Partial<Draft>) => { setServerErr(null); setD(prev => ({ ...prev, ...p })); };
  const setSlot = (id: string, fn: (s: Slot) => Slot) => set({ slots: d.slots.map(s => (s.id === id ? fn(s) : s)) });

  const startOk = sydneyToInstant(d.startDate, d.startTime);
  const endOk = sydneyToInstant(d.endDate, d.endTime);

  const save = () => {
    setShowErrors(true);
    if (v.errors.length || !v.startsAt || !v.endsAt || !v.priceCents) return;
    const body: AppSpecial = {
      name: d.name.trim(), kind: d.kind, priceCents: v.priceCents, startsAt: v.startsAt, endsAt: v.endsAt, state: d.state,
      slots: d.slots.map(s => ({
        id: s.id, name: s.name.trim(),
        selections: s.selections.map(x => ({
          productId: x.productId, variantId: x.variantId ?? null,
          includedOptionIds: x.includedOptionIds ?? [], extraOptionIds: x.extraOptionIds ?? [],
        })),
      })),
    };
    const done = { onSuccess: () => onSaved(`"${body.name}" saved.`), onError: (e: unknown) => setServerErr(errMsg(e)) };
    if (d.id) update.mutate({ id: d.id, data: { ...body, id: d.id, version: d.version } }, done);
    else create.mutate({ data: body }, done);
  };

  return (
    <Modal visible animationType="slide" onRequestClose={onClose}>
      <KeyboardAvoidingView style={{ flex: 1, backgroundColor: '#F2F2F7' }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <View style={[s.edHead, { paddingTop: insets.top + 10 }]}>
          <Pressable onPress={onClose} hitSlop={10}><Text style={s.ghostText}>Cancel</Text></Pressable>
          <Text style={s.edTitle}>{d.id ? 'Edit special' : d.kind === 'combination' ? 'New combo' : 'New markdown'}</Text>
          <Pressable onPress={save} disabled={saving} hitSlop={10}>
            {saving ? <ActivityIndicator color={BLUE} /> : <Text style={[s.ghostText, { fontWeight: '700' }]}>Save</Text>}
          </Pressable>
        </View>
        <ScrollView contentContainerStyle={{ padding: 16, gap: 14, paddingBottom: insets.bottom + 60 }} keyboardShouldPersistTaps="handled">
          {(showErrors && v.errors.length > 0) && (
            <View style={[s.banner, { backgroundColor: '#FDECEC', alignItems: 'flex-start' }]}>
              <Feather name="alert-circle" size={16} color={RED} />
              <View style={{ flex: 1, gap: 2 }}>{v.errors.map((e, i) => <Text key={i} style={s.bannerText}>{e}</Text>)}</View>
            </View>
          )}
          {serverErr && (
            <View style={[s.banner, { backgroundColor: '#FDECEC' }]}>
              <Feather name="alert-circle" size={16} color={RED} /><Text style={s.bannerText}>{serverErr}</Text>
            </View>
          )}

          <View style={s.panel}>
            <Text style={s.label}>Name</Text>
            <TextInput style={s.input} value={d.name} onChangeText={t => set({ name: t })} placeholder="e.g. Cookie + Soft Serve" placeholderTextColor={MUTED} />
            <Text style={s.label}>Advertised price (AUD, merchandise only)</Text>
            <View style={s.priceRow}>
              <Text style={s.dollar}>$</Text>
              <TextInput style={[s.input, { flex: 1 }]} value={d.price} onChangeText={t => set({ price: t.replace(/[^0-9.]/g, '') })} keyboardType="decimal-pad" placeholder="12.00" placeholderTextColor={MUTED} />
            </View>
            <Text style={s.hint}>
              {d.kind === 'combination'
                ? 'Customers pay this fixed price for one pick from each slot, plus paid extras and existing fees.'
                : 'Applied automatically at checkout to eligible items. The menu price is not changed.'}
            </Text>
          </View>

          <View style={s.panel}>
            <Text style={s.panelTitle}>Schedule</Text>
            <Text style={s.hint}>Australia/Sydney time, 24-hour. Daylight saving is handled for you.</Text>
            <View style={s.row2}>
              <View style={{ flex: 1.3 }}><Text style={s.label}>Starts date</Text><TextInput style={s.input} value={d.startDate} onChangeText={t => set({ startDate: t })} placeholder="YYYY-MM-DD" placeholderTextColor={MUTED} autoCapitalize="none" /></View>
              <View style={{ flex: 1 }}><Text style={s.label}>Time</Text><TextInput style={s.input} value={d.startTime} onChangeText={t => set({ startTime: t })} placeholder="HH:mm" placeholderTextColor={MUTED} autoCapitalize="none" /></View>
            </View>
            {!startOk.ok && d.startDate !== '' && <Text style={s.err}>{startOk.error}</Text>}
            <View style={s.row2}>
              <View style={{ flex: 1.3 }}><Text style={s.label}>Ends date</Text><TextInput style={s.input} value={d.endDate} onChangeText={t => set({ endDate: t })} placeholder="YYYY-MM-DD" placeholderTextColor={MUTED} autoCapitalize="none" /></View>
              <View style={{ flex: 1 }}><Text style={s.label}>Time</Text><TextInput style={s.input} value={d.endTime} onChangeText={t => set({ endTime: t })} placeholder="HH:mm" placeholderTextColor={MUTED} autoCapitalize="none" /></View>
            </View>
            {!endOk.ok && d.endDate !== '' && <Text style={s.err}>{endOk.error}</Text>}
            {startOk.ok && endOk.ok && (
              <Text style={s.hint}>Runs {formatSydney(startOk.iso)} to {formatSydney(endOk.iso)}.</Text>
            )}
          </View>

          {d.slots.map((sl, si) => (
            <View key={sl.id} style={s.panel}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <Text style={s.slotNum}>{si + 1}</Text>
                {d.kind === 'combination' ? (
                  <TextInput style={[s.input, { flex: 1 }]} value={sl.name} onChangeText={t => setSlot(sl.id, x => ({ ...x, name: t }))} placeholder="Slot name" placeholderTextColor={MUTED} />
                ) : <Text style={[s.panelTitle, { flex: 1 }]}>Eligible products</Text>}
                {d.kind === 'combination' && d.slots.length > 1 && (
                  <Pressable hitSlop={8} onPress={() => set({ slots: d.slots.filter(x => x.id !== sl.id) })}><Feather name="trash-2" size={17} color={RED} /></Pressable>
                )}
              </View>
              {sl.selections.length === 0 && <Text style={s.hint}>No products yet. Customers pick exactly one per slot.</Text>}
              {sl.selections.map((x, xi) => (
                <SelectionCard key={`${x.productId}-${xi}`} sel={x}
                  onLoaded={p => setLoaded(prev => (prev[x.productId] === p ? prev : { ...prev, [x.productId]: p }))}
                  onChange={nx => setSlot(sl.id, z => ({ ...z, selections: z.selections.map((q, qi) => (qi === xi ? nx : q)) }))}
                  onRemove={() => setSlot(sl.id, z => ({ ...z, selections: z.selections.filter((_, qi) => qi !== xi) }))} />
              ))}
              <Pressable style={s.dashed} onPress={() => setPicker(sl.id)}>
                <Feather name="plus" size={15} color={BLUE} /><Text style={s.ghostText}>Add product</Text>
              </Pressable>
            </View>
          ))}
          {d.kind === 'combination' && (
            <Pressable style={s.dashed} onPress={() => set({ slots: [...d.slots, { id: rid(), name: `Slot ${d.slots.length + 1}`, selections: [] }] })}>
              <Feather name="plus-circle" size={15} color={BLUE} /><Text style={s.ghostText}>Add slot</Text>
            </Pressable>
          )}

          {/* Customer preview */}
          <View style={[s.panel, { backgroundColor: NAVY }]}>
            <Text style={[s.label, { color: '#9FB0CC' }]}>Customer preview</Text>
            <Text style={{ color: '#fff', fontSize: 19, fontWeight: '700' }}>{d.name || 'Untitled special'}</Text>
            <Text style={{ color: '#fff', fontSize: 26, fontWeight: '800' }}>{v.priceCents && v.priceCents > 0 ? fmtMoney(v.priceCents) : '$--'}</Text>
            {d.slots.map(sl => (
              <Text key={sl.id} style={{ color: '#C9D4E8', fontSize: 13 }}>
                {sl.name || 'Slot'}: {sl.selections.length === 0 ? 'none chosen' : sl.selections.map(x => {
                  const p = loaded[x.productId];
                  const vn = p?.variants?.find((q: any) => q.id === x.variantId)?.name;
                  const ex = x.extraOptionIds.map(id => {
                    for (const g of p?.optionGroups ?? []) { const o = g.options?.find((q: any) => q.id === id); if (o) return `${o.name} +${fmtMoney(o.priceAdjustmentCents ?? 0)}`; }
                    return null;
                  }).filter(Boolean);
                  return `${p?.name ?? '…'}${vn ? ` (${vn})` : ''}${ex.length ? ` [extras: ${ex.join(', ')}]` : ''}`;
                }).join(' / ')}
              </Text>
            ))}
            <Text style={{ color: '#9FB0CC', fontSize: 11 }}>Extras are paid on top of the advertised price.</Text>
          </View>
        </ScrollView>

        {picker && (
          <ProductPicker
            onClose={() => setPicker(null)}
            onPick={(productId) => {
              const slotId = picker; setPicker(null);
              setSlot(slotId, z => ({ ...z, selections: [...z.selections, { productId, variantId: null, includedOptionIds: [], extraOptionIds: [] }] }));
            }}
          />
        )}
      </KeyboardAvoidingView>
    </Modal>
  );
}

function SelectionCard({ sel, onChange, onRemove, onLoaded }: { sel: Sel; onChange: (s: Sel) => void; onRemove: () => void; onLoaded: (p: any) => void }) {
  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ['special-product', sel.productId],
    queryFn: () => api.products.get(sel.productId),
    staleTime: 60_000,
  });
  const p: any = data?.data;
  React.useEffect(() => { if (p) onLoaded(p); }, [p]); // eslint-disable-line react-hooks/exhaustive-deps
  const variants: any[] = p?.variants ?? [];
  const groups: any[] = (p?.optionGroups ?? []).filter((g: any) => g.selectionType !== 'text');

  // Auto-pick the only variant so the selection is always concrete.
  React.useEffect(() => {
    if (variants.length === 1 && !sel.variantId) onChange({ ...sel, variantId: variants[0].id });
  }, [variants.length]); // eslint-disable-line react-hooks/exhaustive-deps

  const setOpt = (id: string, mode: 'included' | 'extra') => {
    Haptics.selectionAsync();
    const inc = sel.includedOptionIds.filter(x => x !== id);
    const ext = sel.extraOptionIds.filter(x => x !== id);
    const was = mode === 'included' ? sel.includedOptionIds.includes(id) : sel.extraOptionIds.includes(id);
    if (was) return onChange({ ...sel, includedOptionIds: inc, extraOptionIds: ext });
    onChange({
      ...sel,
      includedOptionIds: mode === 'included' ? [...inc, id] : inc,
      extraOptionIds: mode === 'extra' ? [...ext, id] : ext,
    });
  };

  return (
    <View style={s.selCard}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <Text style={[s.pickTitle, { flex: 1 }]} numberOfLines={1}>{p?.name ?? (isError ? 'Product unavailable' : 'Loading…')}</Text>
        <Pressable hitSlop={8} onPress={onRemove}><Feather name="x" size={17} color={MUTED} /></Pressable>
      </View>
      {isLoading && <View style={[s.skel, { height: 40 }]} />}
      {isError && (
        <Pressable onPress={() => refetch()}><Text style={s.err}>Could not load options. Tap to retry.</Text></Pressable>
      )}
      {p && (
        <>
          {variants.length > 0 && (
            <>
              <Text style={s.label}>Variant</Text>
              <View style={s.chips}>
                {variants.map(vr => {
                  const on = sel.variantId === vr.id;
                  return (
                    <Pressable key={vr.id} onPress={() => onChange({ ...sel, variantId: vr.id })} style={[s.chip, on && s.chipOn]}>
                      <Text style={[s.chipText, on && { color: '#fff' }]}>{vr.name}  {fmtMoney(vr.priceCents)}</Text>
                    </Pressable>
                  );
                })}
              </View>
            </>
          )}
          {groups.map(g => (
            <View key={g.id} style={{ gap: 6 }}>
              <Text style={s.label}>{g.name}{g.isRequired ? '  (required, include one)' : ''}</Text>
              {(g.options ?? []).filter((o: any) => o.isActive !== false).map((o: any) => {
                const inc = sel.includedOptionIds.includes(o.id);
                const ext = sel.extraOptionIds.includes(o.id);
                return (
                  <View key={o.id} style={s.optRow}>
                    <View style={{ flex: 1 }}>
                      <Text style={s.optName}>{o.name}</Text>
                      <Text style={s.hint}>Catalogue {o.priceAdjustmentCents ? `+${fmtMoney(o.priceAdjustmentCents)}` : 'no charge'}</Text>
                    </View>
                    <Pressable onPress={() => setOpt(o.id, 'included')} style={[s.seg, inc && { backgroundColor: GREEN, borderColor: GREEN }]}>
                      <Text style={[s.segText, inc && { color: '#fff' }]}>Included</Text>
                    </Pressable>
                    <Pressable onPress={() => setOpt(o.id, 'extra')} style={[s.seg, ext && { backgroundColor: BLUE, borderColor: BLUE }]}>
                      <Text style={[s.segText, ext && { color: '#fff' }]}>Paid extra</Text>
                    </Pressable>
                  </View>
                );
              })}
            </View>
          ))}
        </>
      )}
    </View>
  );
}

function ProductPicker({ onClose, onPick }: { onClose: () => void; onPick: (id: string) => void }) {
  const insets = useSafeAreaInsets();
  const [q, setQ] = useState('');
  const { data, isLoading, isError, refetch } = useQuery({ queryKey: ['director-products'], queryFn: () => api.director.products() });
  const list = useMemo(() => {
    const all = (data?.data ?? []).filter((p: any) => p.isActive !== false);
    const t = q.trim().toLowerCase();
    return (t ? all.filter((p: any) => p.name.toLowerCase().includes(t) || (p.category ?? '').toLowerCase().includes(t)) : all)
      .sort((a: any, b: any) => a.name.localeCompare(b.name));
  }, [data, q]);
  return (
    <Modal visible animationType="slide" onRequestClose={onClose}>
      <View style={{ flex: 1, backgroundColor: '#F2F2F7' }}>
        <View style={[s.edHead, { paddingTop: insets.top + 10 }]}>
          <Pressable onPress={onClose} hitSlop={10}><Text style={s.ghostText}>Back</Text></Pressable>
          <Text style={s.edTitle}>Choose product</Text>
          <View style={{ width: 40 }} />
        </View>
        <View style={{ padding: 16, paddingBottom: 8 }}>
          <TextInput style={s.input} value={q} onChangeText={setQ} placeholder="Search products" placeholderTextColor={MUTED} autoCapitalize="none" />
        </View>
        {isLoading ? (
          <View style={{ padding: 16, gap: 8 }}>{[0, 1, 2, 3].map(i => <View key={i} style={[s.skel, { height: 52 }]} />)}</View>
        ) : isError ? (
          <View style={{ alignItems: 'center', gap: 10, padding: 30 }}>
            <Text style={s.panelSub}>Products could not load.</Text>
            <Pressable style={s.primary} onPress={() => refetch()}><Text style={s.primaryText}>Retry</Text></Pressable>
          </View>
        ) : (
          <ScrollView contentContainerStyle={{ padding: 16, paddingTop: 4, paddingBottom: insets.bottom + 30 }} keyboardShouldPersistTaps="handled">
            {list.length === 0 ? <Text style={[s.panelSub, { textAlign: 'center', marginTop: 30 }]}>No products match.</Text> : (
              <View style={s.listCard}>
                {list.map((p: any, i: number) => (
                  <Pressable key={p.id} onPress={() => onPick(p.id)} style={[s.pickRowSm, i < list.length - 1 && { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: '#F0F0F0' }]}>
                    <View style={{ flex: 1 }}>
                      <Text style={s.pickTitle}>{p.name}</Text>
                      <Text style={s.hint}>{p.category ?? 'Uncategorised'}  ·  {(p.variants?.length ?? 0) > 0 ? `${p.variants.length} variants` : fmtMoney(p.priceCents ?? 0)}</Text>
                    </View>
                    <Feather name="plus-circle" size={20} color={BLUE} />
                  </Pressable>
                ))}
              </View>
            )}
          </ScrollView>
        )}
      </View>
    </Modal>
  );
}

const s = StyleSheet.create({
  addBtn: { flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: BLUE, borderRadius: 16, paddingHorizontal: 12, height: 32 },
  addBtnText: { color: '#fff', fontWeight: '700', fontSize: 13 },
  panel: { backgroundColor: CARD, borderRadius: 20, padding: 16, gap: 8, borderWidth: StyleSheet.hairlineWidth, borderColor: BORDER },
  panelTitle: { fontSize: 16, fontWeight: '700', color: TEXT },
  panelSub: { fontSize: 13, color: MUTED, lineHeight: 18 },
  rules: { gap: 6, marginTop: 6, paddingTop: 10, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: BORDER },
  price: { fontSize: 24, fontWeight: '800', color: TEXT },
  kind: { fontSize: 12, fontWeight: '600', color: MUTED },
  actions: { flexDirection: 'row', gap: 8, marginTop: 6, alignItems: 'center' },
  ghost: { flexDirection: 'row', alignItems: 'center', gap: 5, height: 36, paddingHorizontal: 14, borderRadius: 18, backgroundColor: '#EAF4FF' },
  ghostText: { color: BLUE, fontWeight: '600', fontSize: 14 },
  solid: { height: 36, minWidth: 84, paddingHorizontal: 16, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  solidText: { color: '#fff', fontWeight: '700', fontSize: 14 },
  primary: { height: 40, paddingHorizontal: 20, borderRadius: 20, backgroundColor: BLUE, alignItems: 'center', justifyContent: 'center' },
  primaryText: { color: '#fff', fontWeight: '700' },
  banner: { flexDirection: 'row', alignItems: 'center', gap: 8, padding: 12, borderRadius: 14 },
  bannerText: { flex: 1, fontSize: 13, color: TEXT },
  skel: { height: 120, borderRadius: 20, backgroundColor: '#E8E8ED' },
  scrim: { flex: 1, backgroundColor: 'rgba(0,0,0,0.4)', justifyContent: 'center', padding: 24 },
  pickCard: { backgroundColor: '#fff', borderRadius: 22, padding: 18, gap: 10 },
  pickRow: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12, borderRadius: 14, backgroundColor: '#F2F2F7' },
  pickRowSm: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingVertical: 13 },
  pickTitle: { fontSize: 15, fontWeight: '600', color: TEXT },
  listCard: { backgroundColor: '#fff', borderRadius: 20, overflow: 'hidden' },
  edHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, paddingBottom: 12, backgroundColor: '#F2F2F7', borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: BORDER },
  edTitle: { fontSize: 16, fontWeight: '700', color: TEXT },
  label: { fontSize: 12, fontWeight: '700', color: MUTED, letterSpacing: 0.3, textTransform: 'uppercase', marginTop: 4 },
  hint: { fontSize: 12, color: MUTED, lineHeight: 16 },
  err: { fontSize: 12, color: RED },
  input: { height: 44, borderRadius: 12, backgroundColor: '#F2F2F7', paddingHorizontal: 12, fontSize: 15, color: TEXT },
  priceRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  dollar: { fontSize: 18, fontWeight: '700', color: TEXT },
  row2: { flexDirection: 'row', gap: 10 },
  slotNum: { width: 26, height: 26, borderRadius: 13, backgroundColor: BLUE, color: '#fff', textAlign: 'center', lineHeight: 26, fontWeight: '700', overflow: 'hidden' },
  dashed: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, height: 44, borderRadius: 14, borderWidth: 1.5, borderStyle: 'dashed', borderColor: '#B8D8F8' },
  selCard: { borderRadius: 14, borderWidth: 1, borderColor: BORDER, padding: 12, gap: 8, backgroundColor: '#FAFAFC' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { paddingHorizontal: 12, paddingVertical: 7, borderRadius: 18, borderWidth: 1.5, borderColor: BORDER, backgroundColor: '#fff' },
  chipOn: { backgroundColor: BLUE, borderColor: BLUE },
  chipText: { fontSize: 13, fontWeight: '500', color: TEXT },
  optRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  optName: { fontSize: 14, color: TEXT, fontWeight: '500' },
  seg: { paddingHorizontal: 10, height: 30, borderRadius: 15, borderWidth: 1.5, borderColor: BORDER, alignItems: 'center', justifyContent: 'center', backgroundColor: '#fff' },
  segText: { fontSize: 12, fontWeight: '600', color: TEXT },
});
