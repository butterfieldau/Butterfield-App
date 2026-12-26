import { Feather } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import * as LocalAuthentication from 'expo-local-authentication';
import { router } from 'expo-router';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  ActivityIndicator, FlatList,
  Alert,
  Platform,
  Animated,
  Modal,
  Pressable,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useVault } from '@/context/VaultContext';
import { useAuth } from '@/context/AuthContext';
import { api, ApiError } from '@/lib/api';
import { Body, Card, Row, Stats, SearchBox, Dropdown, Tabs, Button, Empty, Loading, Section, TextField, Actions, Touch, HeaderButton, Badge, Toolbar } from '@/components/director/kit';
import { DirectorStandaloneScreen } from '@/components/DirectorStandaloneScreen';
import * as T from '@/components/director/kit/theme';

const BG = T.BG;
const SURFACE = T.RAISED;
const BORD = T.BORDER;
const TEXT = T.TEXT;
const TEXTD = T.MUTED;
const MUTED = T.FAINT;
const GOLD = T.BLUE;
const GOLD_BG = T.BLUE_SOFT;
const ERROR = T.RED;

const DEFAULT_CATEGORIES = ['cookies', 'coffee', 'desserts', 'sauces', 'seasonal'];
const CAT_STORAGE_KEY    = 'vault:categories';

/* ─────────────────────────── PIN PAD ─────────────────────────── */

type PinMode = 'lock' | 'create' | 'confirm';

function PinDots({ filled, total = 6 }: { filled: number; total?: number }) {
  return (
    <View style={{ flexDirection: 'row', gap: 12, alignItems: 'center', justifyContent: 'center' }}>
      {Array.from({ length: total }).map((_, i) => (
        <View
          key={i}
          style={{
            width: 14, height: 14, borderRadius: 7,
            backgroundColor: i < filled ? GOLD : 'transparent',
            borderWidth: 2, borderColor: i < filled ? GOLD : MUTED,
          }}
        />
      ))}
    </View>
  );
}

function PinPad({ onDigit, onDelete }: { onDigit: (d: string) => void; onDelete: () => void }) {
  const keys = ['1','2','3','4','5','6','7','8','9','','0','⌫'];
  return (
    <View style={{ gap: 10 }}>
      {[keys.slice(0,3), keys.slice(3,6), keys.slice(6,9), keys.slice(9,12)].map((row, ri) => (
        <View key={ri} style={{ flexDirection: 'row', gap: 10 }}>
          {row.map((k, ki) => {
            if (!k) return <View key={ki} style={{ flex: 1 }} />;
            const isDel = k === '⌫';
            return (
              <Pressable
                key={ki}
                onPress={() => { Haptics.selectionAsync(); isDel ? onDelete() : onDigit(k); }}
                style={({ pressed }) => [
                  pin_s.key,
                  isDel && { backgroundColor: SURFACE, borderColor: BORD },
                  pressed && { opacity: 0.6 },
                ]}
              >
                <Text style={[pin_s.keyText, isDel && { fontSize: 22, color: MUTED }]}>{k}</Text>
              </Pressable>
            );
          })}
        </View>
      ))}
    </View>
  );
}

const pin_s = StyleSheet.create({
  key: {
    flex: 1, aspectRatio: 1.6, borderRadius: 14,
    backgroundColor: GOLD_BG, borderWidth: 1, borderColor: T.BORDER,
    alignItems: 'center', justifyContent: 'center',
  },
  keyText: { fontSize: 22, fontWeight: '600', color: TEXT },
});

/* ─────────────────────────── LOCK VIEW ─────────────────────────── */

function VaultLockView({ onUnlocked }: { onUnlocked: () => void }) {
  const { user } = useAuth();
  const { unlock, getBiometricPin } = useVault();
  const [statusData, setStatusData] = useState<{ isPinSet: boolean } | null>(null);
  const [mode, setMode]     = useState<PinMode>('lock');
  const [pin, setPin]       = useState('');
  const [confirm, setConfirm] = useState('');
  const [error, setError]   = useState('');
  const [loading, setLoading] = useState(false);
  const [hasBiometrics, setHasBiometrics] = useState(false);
  const shakeAnim = useRef(new Animated.Value(0)).current;
  // Stores the PIN entered during the 'create' step so the 'confirm' comparison
  // is always against the exact string captured at transition time — not a
  // potentially stale closure value of `pin` state.
  const createPinRef = useRef('');

  const loadStatus = () => {
    if (!user || (user.role !== 'director' && user.role !== 'manager' && user.role !== 'master')) return;
    setError('');
    return api.vault.status().then(r => {
      const data = r.data as unknown as { isPinSet: boolean };
      setStatusData(data);
      setMode(data.isPinSet ? 'lock' : 'create');
    }).catch((e: unknown) => {
      if (e instanceof ApiError && e.status === 403) {
        setError('Access denied — director account required');
        return;
      }
      setError('The Vault status could not be loaded. Retry before entering or creating a PIN.');
    });
  };

  useEffect(() => {
    void loadStatus();
    if (Platform.OS !== 'web') LocalAuthentication.hasHardwareAsync().then(hw => {
      if (!hw) return;
      LocalAuthentication.isEnrolledAsync().then(ok => setHasBiometrics(ok));
    });
  }, []);

  function shake() {
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
    Animated.sequence([
      Animated.timing(shakeAnim, { toValue: 10, duration: 60, useNativeDriver: true }),
      Animated.timing(shakeAnim, { toValue: -10, duration: 60, useNativeDriver: true }),
      Animated.timing(shakeAnim, { toValue: 8, duration: 60, useNativeDriver: true }),
      Animated.timing(shakeAnim, { toValue: 0, duration: 60, useNativeDriver: true }),
    ]).start();
  }

  async function handleBiometric() {
    const storedPin = await getBiometricPin();
    if (!storedPin) {
      setError('Unlock with your PIN first to enable Face ID / Touch ID');
      return;
    }
    const result = await LocalAuthentication.authenticateAsync({
      promptMessage: 'Unlock Recipe Vault',
      fallbackLabel: 'Use PIN',
    });
    if (!result.success) return;
    setLoading(true);
    try {
      const res = await api.vault.unlock({ pin: storedPin }) as any;
      await unlock(res.vaultToken ?? res.data?.vaultToken, storedPin);
      onUnlocked();
    } catch {
      setError('Biometric unlock failed — use PIN');
    } finally { setLoading(false); }
  }

  function handleDigit(d: string) {
    setError('');
    if (mode === 'confirm') {
      if (confirm.length >= 6) return;
      setConfirm(prev => prev + d);
    } else {
      if (pin.length >= 6) return;
      setPin(prev => prev + d);
    }
  }

  function handleDelete() {
    setError('');
    if (mode === 'confirm') setConfirm(prev => prev.slice(0, -1));
    else setPin(prev => prev.slice(0, -1));
  }

  useEffect(() => {
    const current = mode === 'confirm' ? confirm : pin;
    if (current.length < 6) return;

    (async () => {
      setLoading(true);
      setError('');
      try {
        if (mode === 'create') {
          // Snapshot the PIN into a ref BEFORE transitioning to confirm mode so
          // the confirm step always compares against the exact value entered here,
          // not a potentially stale `pin` state closure.
          createPinRef.current = pin;
          setMode('confirm');
          setLoading(false);
          return;
        }

        if (mode === 'confirm') {
          // Compare confirm input against the ref snapshot captured at create time.
          if (createPinRef.current !== confirm) {
            shake();
            setError('PINs don\'t match — try again');
            setConfirm('');
            setLoading(false);
            return;
          }
          await api.vault.setupPin({ newPin: createPinRef.current }) as any;
          const res = await api.vault.unlock({ pin: createPinRef.current }) as any;
          await unlock(res.vaultToken ?? res.data?.vaultToken, createPinRef.current);
          onUnlocked();
          return;
        }

        // mode === 'lock'
        const res = await api.vault.unlock({ pin }) as any;
        await unlock(res.vaultToken ?? res.data?.vaultToken, pin);
        onUnlocked();
      } catch (e: any) {
        shake();
        setError(e?.message ?? 'Invalid PIN');
        setPin('');
        setConfirm('');
        createPinRef.current = '';
        if (mode === 'confirm') setMode('create');
      } finally { setLoading(false); }
    })();
  // mode added so the effect re-evaluates correctly when mode changes externally
  // (e.g. status check completes and transitions lock→create).
  }, [pin, confirm, mode]);

  const title    = mode === 'create'  ? 'Create Vault PIN'
                 : mode === 'confirm' ? 'Confirm PIN'
                 :                     'Enter PIN';
  const subtitle = mode === 'create'  ? 'Set a 6-digit PIN to protect your recipes'
                 : mode === 'confirm' ? 'Re-enter your PIN to confirm'
                 :                     'Enter your 6-digit vault PIN';
  const filled   = mode === 'confirm' ? confirm.length : pin.length;

  if (!statusData) return (
    <View style={{ flex: 1, backgroundColor: BG, alignItems: 'center', justifyContent: 'center', padding: 32, gap: 16 }}>
      {error ? <>
        <Text accessibilityRole="alert" style={{ color: ERROR, textAlign: 'center' }}>{error}</Text>
        <Pressable accessibilityRole="button" onPress={() => void loadStatus()} style={{ padding: 14 }}>
          <Text style={{ color: GOLD }}>Retry Vault status</Text>
        </Pressable>
      </> : <ActivityIndicator color={GOLD} />}
    </View>
  );

  return (
    <DirectorStandaloneScreen title="Recipe Vault" subtitle="Locked" headerRight={<Badge label="LOCKED" tone="amber" />}>
      <ScrollView contentContainerStyle={{ padding: 32, alignItems: 'center', gap: 28 }}>
        {/* Lock icon */}
        <View style={{ width: 80, height: 80, borderRadius: 24, backgroundColor: GOLD_BG, borderWidth: 1.5, borderColor: T.BORDER, alignItems: 'center', justifyContent: 'center' }}>
          <Feather name={mode === 'lock' ? 'lock' : 'key'} size={34} color={GOLD} />
        </View>

        <View style={{ alignItems: 'center', gap: 6 }}>
          <Text style={{ fontSize: 22, fontWeight: '700', color: TEXT }}>{title}</Text>
          <Text style={{ fontSize: 14, color: TEXTD, textAlign: 'center' }}>{subtitle}</Text>
        </View>

        <Animated.View style={{ transform: [{ translateX: shakeAnim }] }}>
          <PinDots filled={filled} />
        </Animated.View>

        {error ? (
          <View style={{ backgroundColor: T.RED_SOFT, borderRadius: 10, paddingHorizontal: 16, paddingVertical: 8 }}>
            <Text style={{ color: ERROR, fontSize: 13, textAlign: 'center' }}>{error}</Text>
          </View>
        ) : null}

        {loading ? (
          <Text style={{ color: MUTED, fontSize: 13 }}>Verifying…</Text>
        ) : null}

        <View style={{ width: '100%' }}>
          <PinPad onDigit={handleDigit} onDelete={handleDelete} />
        </View>

        {hasBiometrics && mode === 'lock' && (
          <Pressable
            onPress={handleBiometric}
            style={{ flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 12, paddingHorizontal: 20, borderRadius: 12, borderWidth: 1, borderColor: BORD, backgroundColor: SURFACE }}
          >
            <Feather name="eye" size={18} color={GOLD} />
            <Text style={{ color: TEXTD, fontWeight: '500', fontSize: 14 }}>Use Face ID / Touch ID</Text>
          </Pressable>
        )}

        {mode === 'confirm' && (
          <Pressable onPress={() => { createPinRef.current = ''; setMode('create'); setPin(''); setConfirm(''); setError(''); }}>
            <Text style={{ color: TEXTD, fontSize: 13 }}>← Start over</Text>
          </Pressable>
        )}
      </ScrollView>
    </DirectorStandaloneScreen>
  );
}

/* ─────────────────────────── RECIPE LIST ─────────────────────────── */

type Recipe = {
  id: string; name: string; category: string; yieldCount: number;
  yieldUnit: string; status: string; ingredientCount: number;
  totalCostCents: number;
};

const VIEWS = ['Recipes', 'Settings'] as const;

type ChangePinStep = 'idle' | 'current' | 'new' | 'confirm';

export default function VaultScreen() {
  const insets = useSafeAreaInsets();
  const { user } = useAuth();
  const { isUnlocked, vaultToken, resetInactivityTimer, lock, unlock } = useVault();
  const queryClient = useQueryClient();

  const [unlocked, setUnlocked] = useState(isUnlocked);
  const [view, setView]         = useState<'Recipes' | 'Settings'>('Recipes');
  const [catFilter, setCatFilter] = useState('all');
  const [search, setSearch]     = useState('');
  const [showArchived, setShowArchived] = useState(false);
  const [categories, setCategories] = useState<string[]>(DEFAULT_CATEGORIES);
  const [newCatName, setNewCatName] = useState('');

  const [changePinStep, setChangePinStep] = useState<ChangePinStep>('idle');
  const [changePinCurrent, setChangePinCurrent] = useState('');
  const [changePinNew, setChangePinNew]         = useState('');
  const [changePinConfirm, setChangePinConfirm] = useState('');
  const changePinNewRef = useRef('');
  const changePinCurrentRef = useRef('');
  const [changePinError, setChangePinError]   = useState('');
  const [changePinLoading, setChangePinLoading] = useState(false);
  const changePinShakeAnim = useRef(new Animated.Value(0)).current;

  useEffect(() => { setUnlocked(isUnlocked); }, [isUnlocked]);

  useEffect(() => {
    AsyncStorage.getItem(CAT_STORAGE_KEY).then(raw => {
      if (raw) try { setCategories(JSON.parse(raw)); } catch {}
    });
  }, []);

  async function saveCategories(cats: string[]) {
    setCategories(cats);
    await AsyncStorage.setItem(CAT_STORAGE_KEY, JSON.stringify(cats));
  }

  async function addCategory() {
    const name = newCatName.trim().toLowerCase();
    if (!name || categories.includes(name)) return;
    await saveCategories([...categories, name]);
    setNewCatName('');
    Haptics.selectionAsync();
  }

  async function removeCategory(cat: string) {
    Alert.alert('Remove Category', `Remove "${cat}" from the category list?`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Remove', style: 'destructive',
        onPress: async () => {
          await saveCategories(categories.filter(c => c !== cat));
          if (catFilter === cat) setCatFilter('all');
        },
      },
    ]);
  }

  const { data, isLoading, refetch } = useQuery({
    queryKey: ['vault-recipes', showArchived],
    queryFn: () => (api.vault.recipes as any)(vaultToken!, showArchived ? {} : { status: 'active' }),
    enabled: unlocked && !!vaultToken,
    staleTime: 30_000,
  });

  const allRecipes: Recipe[] = (data as any)?.data ?? [];
  const filtered = allRecipes.filter(r =>
    (catFilter === 'all' || r.category === catFilter) &&
    (!search || r.name.toLowerCase().includes(search.toLowerCase()))
  );

  const totalRecipes = allRecipes.length;
  const avgCost = totalRecipes > 0
    ? Math.round(allRecipes.reduce((s, r) => s + (r.totalCostCents ?? 0), 0) / totalRecipes)
    : 0;

  function handleLock() {
    Alert.alert('Lock Vault', 'Lock the Recipe Vault?', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Lock', onPress: () => { lock(); setUnlocked(false); } },
    ]);
  }

  function shakeChangePinAnim() {
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
    Animated.sequence([
      Animated.timing(changePinShakeAnim, { toValue: 10, duration: 60, useNativeDriver: true }),
      Animated.timing(changePinShakeAnim, { toValue: -10, duration: 60, useNativeDriver: true }),
      Animated.timing(changePinShakeAnim, { toValue: 8, duration: 60, useNativeDriver: true }),
      Animated.timing(changePinShakeAnim, { toValue: 0, duration: 60, useNativeDriver: true }),
    ]).start();
  }

  function openChangePinFlow() {
    setChangePinStep('current');
    setChangePinCurrent('');
    setChangePinNew('');
    setChangePinConfirm('');
    changePinNewRef.current = '';
    changePinCurrentRef.current = '';
    setChangePinError('');
    setChangePinLoading(false);
    Haptics.selectionAsync();
  }

  function closeChangePinFlow() {
    setChangePinStep('idle');
    setChangePinCurrent('');
    setChangePinNew('');
    setChangePinConfirm('');
    changePinNewRef.current = '';
    changePinCurrentRef.current = '';
    setChangePinError('');
    setChangePinLoading(false);
  }

  function handleChangePinDigit(d: string) {
    setChangePinError('');
    if (changePinStep === 'current') {
      setChangePinCurrent(prev => prev.length >= 6 ? prev : prev + d);
    } else if (changePinStep === 'new') {
      setChangePinNew(prev => prev.length >= 6 ? prev : prev + d);
    } else if (changePinStep === 'confirm') {
      setChangePinConfirm(prev => prev.length >= 6 ? prev : prev + d);
    }
  }

  function handleChangePinDelete() {
    setChangePinError('');
    if (changePinStep === 'current') setChangePinCurrent(prev => prev.slice(0, -1));
    else if (changePinStep === 'new') setChangePinNew(prev => prev.slice(0, -1));
    else if (changePinStep === 'confirm') setChangePinConfirm(prev => prev.slice(0, -1));
  }

  useEffect(() => {
    if (changePinStep === 'idle') return;
    const activePin =
      changePinStep === 'current' ? changePinCurrent :
      changePinStep === 'new'     ? changePinNew :
                                    changePinConfirm;
    if (activePin.length < 6) return;

    (async () => {
      setChangePinLoading(true);
      setChangePinError('');
      try {
        if (changePinStep === 'current') {
          changePinCurrentRef.current = changePinCurrent;
          setChangePinStep('new');
          setChangePinLoading(false);
          return;
        }
        if (changePinStep === 'new') {
          changePinNewRef.current = changePinNew;
          setChangePinStep('confirm');
          setChangePinLoading(false);
          return;
        }
        if (changePinStep === 'confirm') {
          if (changePinNewRef.current !== changePinConfirm) {
            shakeChangePinAnim();
            setChangePinError("PINs don't match — try again");
            setChangePinConfirm('');
            setChangePinLoading(false);
            return;
          }
          await api.vault.changePin({
            currentPin: changePinCurrentRef.current,
            newPin: changePinNewRef.current,
          });
          await unlock(vaultToken!, changePinNewRef.current);
          Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
          closeChangePinFlow();
          Alert.alert('PIN Changed', 'Your vault PIN has been updated successfully.');
        }
      } catch (e: any) {
        shakeChangePinAnim();
        const msg = e?.message ?? 'Incorrect PIN';
        setChangePinError(msg);
        if (changePinStep === 'current') {
          setChangePinCurrent('');
          changePinCurrentRef.current = '';
        } else if (changePinStep === 'confirm') {
          setChangePinConfirm('');
        } else {
          setChangePinNew('');
          changePinNewRef.current = '';
        }
        setChangePinLoading(false);
      }
    })();
  }, [changePinCurrent, changePinNew, changePinConfirm, changePinStep]);

  const changePinFilled =
    changePinStep === 'current' ? changePinCurrent.length :
    changePinStep === 'new'     ? changePinNew.length :
    changePinStep === 'confirm' ? changePinConfirm.length : 0;

  const changePinTitle =
    changePinStep === 'current' ? 'Enter Current PIN' :
    changePinStep === 'new'     ? 'Enter New PIN' :
                                  'Confirm New PIN';

  const changePinSubtitle =
    changePinStep === 'current' ? 'Enter your existing 6-digit vault PIN' :
    changePinStep === 'new'     ? 'Choose a new 6-digit PIN for the vault' :
                                  'Re-enter your new PIN to confirm';

  if (!user || (user.role !== 'director' && user.role !== 'manager' && user.role !== 'master')) {
    return (
      <View style={{ flex: 1, backgroundColor: BG, alignItems: 'center', justifyContent: 'center', padding: 32 }}>
        <StatusBar barStyle="dark-content" backgroundColor={BG} />
        <Feather name="lock" size={40} color={MUTED} style={{ marginBottom: 16 }} />
        <Text style={{ fontSize: 18, fontWeight: '600', color: TEXT, marginBottom: 8, textAlign: 'center' }}>
          Director Access Only
        </Text>
        <Text style={{ fontSize: 14, color: TEXTD, textAlign: 'center', marginBottom: 24 }}>
          The Recipe Vault is only accessible to directors and managers.
        </Text>
        <Pressable onPress={() => router.back()} style={{ paddingHorizontal: 24, paddingVertical: 12, backgroundColor: GOLD, borderRadius: 10 }}>
          <Text style={{ color: T.CARD, fontWeight: '600' }}>Go Back</Text>
        </Pressable>
      </View>
    );
  }

  if (!unlocked) {
    return <VaultLockView onUnlocked={() => { setUnlocked(true); }} />;
  }

  return (
    <DirectorStandaloneScreen title="Recipe Vault" subtitle="Recipes and batch costs"
      headerRight={<View style={{ flexDirection: 'row', gap: 8 }}>
        <HeaderButton icon="plus" label="New recipe" onPress={() => router.push('/director-vault-recipe-edit' as any)} />
        <HeaderButton icon="lock" label="Lock vault" onPress={handleLock} />
      </View>}>
      <View style={{ flex: 1 }} onTouchStart={() => resetInactivityTimer()}>

      {/* View toggle */}
      <View style={{ paddingHorizontal: 18, paddingVertical: 6 }}>
        <Tabs items={VIEWS.map(v => ({ key: v, label: v }))} value={view} onChange={setView} />
      </View>

      {/* ── Recipes view ── */}
      {view === 'Recipes' && (
        <FlatList
          data={filtered}
          keyExtractor={recipe => recipe.id}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={{ paddingHorizontal: 18, paddingTop: 14, gap: 12, paddingBottom: insets.bottom + 24 }}
          ListHeaderComponent={<View style={{ gap: 12, paddingBottom: 4 }}>
            <Stats items={[
              { label: 'Recipes', value: totalRecipes },
              { label: 'Avg batch cost', value: `$${(avgCost / 100).toFixed(2)}` },
              { label: 'Categories', value: categories.length },
            ]} />
            <Toolbar>
            <SearchBox value={search} onChangeText={setSearch} placeholder="Search recipes" />
            <Dropdown items={[{ key: 'all', label: 'All' }, ...categories.map(category => ({ key: category, label: category[0].toUpperCase() + category.slice(1) }))]}
              value={catFilter} onChange={setCatFilter} />
            </Toolbar>
          </View>}
          renderItem={({ item: recipe }) => (
            <Card>
              <Row title={recipe.name}
                subtitle={`${recipe.category[0].toUpperCase() + recipe.category.slice(1)} · ${recipe.yieldCount} ${recipe.yieldUnit} · ${recipe.ingredientCount} ingredients`}
                value={recipe.totalCostCents > 0 ? `Batch cost $${(recipe.totalCostCents / 100).toFixed(2)}` : undefined}
                icon="book-open" tone="amber" onPress={() => {
                  Haptics.selectionAsync();
                  router.push({ pathname: '/director-vault-recipe', params: { id: recipe.id } } as any);
                }} />
            </Card>
          )}
          ListEmptyComponent={isLoading ? <Loading /> : <Empty icon="book-open" title="No recipes found" action="Add First Recipe"
            onAction={() => router.push('/director-vault-recipe-edit' as any)} />}
          ListFooterComponent={<Button title={showArchived ? 'Hide archived' : 'Show archived'} kind="secondary"
            onPress={() => setShowArchived(a => !a)} />}
        />
      )}

      {/* ── Change PIN modal ── */}
      <Modal
        visible={changePinStep !== 'idle'}
        animationType="slide"
        presentationStyle="fullScreen"
        onRequestClose={closeChangePinFlow}
      >
        <View style={{ flex: 1, backgroundColor: BG, paddingTop: insets.top }}>
          <StatusBar barStyle="dark-content" backgroundColor={BG} />
          <View style={{ flexDirection: 'row', alignItems: 'center', padding: 16, borderBottomWidth: 1, borderBottomColor: BORD }}>
            <Pressable onPress={closeChangePinFlow} style={{ padding: 6 }}>
              <Feather name="x" size={22} color={MUTED} />
            </Pressable>
            <Text style={{ flex: 1, fontSize: 18, fontWeight: '700', color: TEXT, marginLeft: 8 }}>Change Vault PIN</Text>
            <View style={{ flexDirection: 'row', gap: 6 }}>
              {(['current', 'new', 'confirm'] as const).map((step, i) => (
                <View
                  key={step}
                  style={{
                    width: 8, height: 8, borderRadius: 4,
                    backgroundColor:
                      step === changePinStep ? GOLD :
                      (['current', 'new', 'confirm'].indexOf(changePinStep) > i) ? GOLD : BORD,
                  }}
                />
              ))}
            </View>
          </View>

          <ScrollView contentContainerStyle={{ padding: 32, alignItems: 'center', gap: 28 }}>
            <View style={{ width: 80, height: 80, borderRadius: 24, backgroundColor: GOLD_BG, borderWidth: 1.5, borderColor: T.BORDER, alignItems: 'center', justifyContent: 'center' }}>
              <Feather name="key" size={34} color={GOLD} />
            </View>

            <View style={{ alignItems: 'center', gap: 6 }}>
              <Text style={{ fontSize: 22, fontWeight: '700', color: TEXT }}>{changePinTitle}</Text>
              <Text style={{ fontSize: 14, color: TEXTD, textAlign: 'center' }}>{changePinSubtitle}</Text>
            </View>

            <Animated.View style={{ transform: [{ translateX: changePinShakeAnim }] }}>
              <PinDots filled={changePinFilled} />
            </Animated.View>

            {changePinError ? (
              <View style={{ backgroundColor: T.RED_SOFT, borderRadius: 10, paddingHorizontal: 16, paddingVertical: 8 }}>
                <Text style={{ color: ERROR, fontSize: 13, textAlign: 'center' }}>{changePinError}</Text>
              </View>
            ) : null}

            {changePinLoading ? (
              <Text style={{ color: MUTED, fontSize: 13 }}>Updating…</Text>
            ) : null}

            <View style={{ width: '100%' }}>
              <PinPad onDigit={handleChangePinDigit} onDelete={handleChangePinDelete} />
            </View>

            {changePinStep === 'confirm' && (
              <Pressable onPress={() => { setChangePinStep('new'); setChangePinNew(''); setChangePinConfirm(''); setChangePinError(''); changePinNewRef.current = ''; }}>
                <Text style={{ color: TEXTD, fontSize: 13 }}>← Re-enter new PIN</Text>
              </Pressable>
            )}
          </ScrollView>
        </View>
      </Modal>

      {/* ── Settings view ── */}
      {view === 'Settings' && (
        <Body contentStyle={{ paddingBottom: insets.bottom + 40 }}>
          <Section title="Manage Categories">
            <Card>
              {categories.map((cat, idx) => <Row key={cat} title={cat.charAt(0).toUpperCase() + cat.slice(1)}
                icon="folder" tone={(['amber', 'navy', 'red', 'green', 'blue'] as const)[idx % 5]}
                first={idx === 0} right={<Touch label={`Remove ${cat}`} onPress={() => removeCategory(cat)}><Feather name="trash-2" size={16} color={ERROR} /></Touch>} />)}
            </Card>
            <TextField label="New category name" placeholder="New category name…" value={newCatName}
              onChangeText={setNewCatName} autoCapitalize="none" onSubmitEditing={addCategory} />
            <Button title="Add category" icon="plus" onPress={addCategory} />
            <Text style={{ fontSize: 13, color: TEXTD }}>
              Add or remove recipe categories. These appear as filter chips and in the edit form.
            </Text>
          </Section>
          <Section title="Vault Security">
            <Card style={{ padding: 16, gap: 12 }}>
              <Text style={{ fontSize: 13, color: TEXTD }}>
                The vault auto-locks after 2 minutes of inactivity or when the app goes to background.
              </Text>
              <Actions>
                <Button title="Change PIN" icon="key" kind="secondary" onPress={openChangePinFlow} />
                <Button title="Lock Vault Now" icon="lock" kind="danger" onPress={handleLock} />
              </Actions>
            </Card>
          </Section>
        </Body>
      )}
      </View>
    </DirectorStandaloneScreen>
  );
}

