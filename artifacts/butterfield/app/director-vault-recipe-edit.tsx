import { Feather } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { router, useLocalSearchParams } from 'expo-router';
import React, { useEffect, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  Alert,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useVault } from '@/context/VaultContext';
import { api } from '@/lib/api';
import { DirectorStandaloneScreen } from '@/components/DirectorStandaloneScreen';
import { Tabs, Button, Footer, FormCard, Section, Dropdown } from '@/components/director/kit';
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

type IngredientRow = {
  id?: string; name: string; quantity: string;
  unit: string; costCentsPerUnit: string; supplier: string;
};

function emptyIngredient(): IngredientRow {
  return { name: '', quantity: '', unit: 'g', costCentsPerUnit: '', supplier: '' };
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <View style={s.field}>
      <Text style={s.fieldLabel}>{label}</Text>
      {children}
    </View>
  );
}

function Input(props: React.ComponentProps<typeof TextInput>) {
  return (
    <TextInput {...props} style={[s.input, props.style]} placeholderTextColor={MUTED} />
  );
}

export default function VaultRecipeEditScreen() {
  const insets = useSafeAreaInsets();
  const { id } = useLocalSearchParams<{ id?: string }>();
  const isEdit = !!id;
  const { isUnlocked, vaultToken, resetInactivityTimer } = useVault();
  const queryClient = useQueryClient();

  const [step, setStep]       = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError]     = useState('');
  const [dirty, setDirty]     = useState(false);

  const [name, setName]               = useState('');
  const [category, setCategory]       = useState('cookies');
  const [description, setDescription] = useState('');
  const [yieldCount, setYieldCount]   = useState('12');
  const [yieldUnit, setYieldUnit]     = useState('cookies');
  const [prepTime, setPrepTime]       = useState('');
  const [bakeTime, setBakeTime]       = useState('');
  const [notes, setNotes]             = useState('');
  const [ingredients, setIngredients] = useState<IngredientRow[]>([emptyIngredient()]);
  const [deletedIngredientIds, setDeletedIngredientIds] = useState<string[]>([]);
  const [categories, setCategories] = useState<string[]>(DEFAULT_CATEGORIES);

  useEffect(() => {
    AsyncStorage.getItem(CAT_STORAGE_KEY).then(raw => {
      if (raw) { try { setCategories(JSON.parse(raw)); } catch {} }
    });
  }, []);

  const { data: existingData } = useQuery({
    queryKey: ['vault-recipe', id],
    queryFn: () => api.vault.recipe(vaultToken!, id!),
    enabled: isEdit && isUnlocked && !!vaultToken,
    staleTime: 30_000,
  });

  useEffect(() => {
    const recipe = (existingData as any)?.data;
    if (!recipe) return;
    setName(recipe.name);
    setCategory(recipe.category);
    setDescription(recipe.description ?? '');
    setYieldCount(String(recipe.yieldCount));
    setYieldUnit(recipe.yieldUnit);
    setPrepTime(recipe.prepTimeMin ? String(recipe.prepTimeMin) : '');
    setBakeTime(recipe.bakeTimeMin ? String(recipe.bakeTimeMin) : '');
    setNotes(recipe.notes ?? '');
    if (recipe.ingredients?.length > 0) {
      setIngredients(recipe.ingredients.map((ing: any) => ({
        id: ing.id, name: ing.name, quantity: ing.quantity, unit: ing.unit,
        costCentsPerUnit: String(ing.costCentsPerUnit / 100), supplier: ing.supplier ?? '',
      })));
    }
  }, [existingData]);

  function mark() { setDirty(true); resetInactivityTimer(); }
  function addIngredient() { mark(); setIngredients(prev => [...prev, emptyIngredient()]); }
  function removeIngredient(i: number) {
    mark();
    setIngredients(prev => {
      const ing = prev[i];
      if (ing?.id) setDeletedIngredientIds(ids => [...ids, ing.id!]);
      return prev.filter((_, idx) => idx !== i);
    });
  }
  function updateIngredient(i: number, field: keyof IngredientRow, val: string) {
    mark();
    setIngredients(prev => prev.map((ing, idx) => idx === i ? { ...ing, [field]: val } : ing));
  }

  function computeLineCost(ing: IngredientRow) {
    return (parseFloat(ing.quantity) || 0) * (parseFloat(ing.costCentsPerUnit) || 0) * 100;
  }
  const totalBatchCostCents = ingredients.reduce((sum, ing) => sum + computeLineCost(ing), 0);

  function handleBack() {
    if (dirty) {
      Alert.alert('Discard Changes', 'Discard unsaved changes?', [
        { text: 'Keep editing', style: 'cancel' },
        { text: 'Discard', style: 'destructive', onPress: () => router.back() },
      ]);
    } else { router.back(); }
  }

  async function handleSave() {
    if (!name.trim()) { setError('Recipe name is required'); setStep(0); return; }
    setLoading(true); setError('');
    try {
      const payload = {
        name: name.trim(), category,
        description: description || null,
        yieldCount: parseInt(yieldCount) || 1, yieldUnit,
        prepTimeMin: prepTime ? parseInt(prepTime) : null,
        bakeTimeMin: bakeTime ? parseInt(bakeTime) : null,
        notes: notes || null,
        ingredients: ingredients
          .filter(i => i.name.trim())
          .map((ing, idx) => ({
            id: ing.id, name: ing.name.trim(),
            quantity: ing.quantity || '0', unit: ing.unit,
            costCentsPerUnit: Math.round((parseFloat(ing.costCentsPerUnit) || 0) * 100),
            supplier: ing.supplier || null, sortOrder: idx,
          })),
      };

      if (isEdit) {
        await api.vault.updateRecipe(vaultToken!, id!, payload);
        for (const deletedId of deletedIngredientIds) {
          await api.vault.deleteIngredient(vaultToken!, deletedId);
        }
        for (const ing of payload.ingredients) {
          if (ing.id) { await api.vault.updateIngredient(vaultToken!, ing.id, ing); }
          else { await api.vault.addIngredient(vaultToken!, id!, ing); }
        }
      } else {
        await api.vault.createRecipe(vaultToken!, payload);
      }

      queryClient.invalidateQueries({ queryKey: ['vault-recipes'] });
      queryClient.invalidateQueries({ queryKey: ['vault-recipe', id] });
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      router.back();
    } catch (e: any) { setError(e.message ?? 'Save failed'); }
    finally { setLoading(false); }
  }

  if (!isUnlocked) { router.back(); return null; }

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <DirectorStandaloneScreen title={isEdit ? 'Edit Recipe' : 'New Recipe'} onBack={handleBack}
        headerRight={<Button title={loading ? 'Saving…' : 'Save'} onPress={handleSave} disabled={loading} />}>
      <View style={s.container}>
        <View style={{ paddingHorizontal: 18, paddingTop: 8 }}>
          <Tabs items={[{ key: '0', label: 'Details' }, { key: '1', label: 'Ingredients' }]}
            value={String(step)} onChange={value => setStep(Number(value))} />
        </View>

        {error ? <Text style={s.error}>{error}</Text> : null}

        <ScrollView
          contentContainerStyle={{ padding: 18, gap: 14, paddingBottom: insets.bottom + 100 }}
          keyboardShouldPersistTaps="handled"
        >
          {/* ── Details step ── */}
          {step === 0 && (
            <>
              <FormCard title="Recipe details">
              <Field label="Recipe Name *">
                <Input value={name} onChangeText={t => { setName(t); mark(); }} placeholder="e.g. Classic Choc Chip" />
              </Field>

              <Field label="Category">
                <Dropdown items={categories.map(cat => ({ key: cat, label: cat.charAt(0).toUpperCase() + cat.slice(1) }))}
                  value={category} onChange={cat => { setCategory(cat); mark(); }} />
              </Field>

              <Field label="Description">
                <Input value={description} onChangeText={t => { setDescription(t); mark(); }}
                  placeholder="Brief description…" multiline numberOfLines={3}
                  style={{ height: 72, textAlignVertical: 'top' }} />
              </Field>

              <View style={{ flexDirection: 'row', gap: 12 }}>
                <View style={{ flex: 2 }}>
                  <Field label="Yield Count">
                    <Input value={yieldCount} onChangeText={t => { setYieldCount(t); mark(); }}
                      keyboardType="number-pad" placeholder="12" />
                  </Field>
                </View>
                <View style={{ flex: 3 }}>
                  <Field label="Yield Unit">
                    <Input value={yieldUnit} onChangeText={t => { setYieldUnit(t); mark(); }} placeholder="cookies" />
                  </Field>
                </View>
              </View>

              <View style={{ flexDirection: 'row', gap: 12 }}>
                <View style={{ flex: 1 }}>
                  <Field label="Prep Time (min)">
                    <Input value={prepTime} onChangeText={t => { setPrepTime(t); mark(); }} keyboardType="number-pad" placeholder="15" />
                  </Field>
                </View>
                <View style={{ flex: 1 }}>
                  <Field label="Bake Time (min)">
                    <Input value={bakeTime} onChangeText={t => { setBakeTime(t); mark(); }} keyboardType="number-pad" placeholder="12" />
                  </Field>
                </View>
              </View>

              <Field label="Chef Notes">
                <Input value={notes} onChangeText={t => { setNotes(t); mark(); }}
                  placeholder="Tips, variations, allergens…" multiline numberOfLines={4}
                  style={{ height: 90, textAlignVertical: 'top' }} />
              </Field>
              </FormCard>
            </>
          )}

          {/* ── Ingredients step ── */}
          {step === 1 && (
            <>
              <Section title={`Ingredients (${ingredients.length})`}>
              <View style={s.ingHeader}>
                <Text style={s.sectionLabel}>Cost per unit in AUD (e.g. 0.05 = 5¢)</Text>
              </View>

              {ingredients.map((ing, i) => (
                <View key={i} style={s.ingCard}>
                  <View style={s.ingCardHeader}>
                    <View style={s.ingNumBadge}>
                      <Text style={s.ingNumText}>#{i + 1}</Text>
                    </View>
                    <Text style={s.ingCardName} numberOfLines={1}>{ing.name || 'Untitled ingredient'}</Text>
                    <Pressable onPress={() => removeIngredient(i)} style={s.ingDeleteBtn}>
                      <Feather name="trash-2" size={15} color={ERROR} />
                    </Pressable>
                  </View>

                  <Input value={ing.name} onChangeText={t => updateIngredient(i, 'name', t)}
                    placeholder="Ingredient name (e.g. Butter)" style={{ marginBottom: 8 }} />

                  <View style={{ flexDirection: 'row', gap: 8, marginBottom: 8 }}>
                    <View style={{ flex: 1 }}>
                      <Text style={s.miniLabel}>Quantity</Text>
                      <Input value={ing.quantity} onChangeText={t => updateIngredient(i, 'quantity', t)}
                        placeholder="0" keyboardType="decimal-pad" />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={s.miniLabel}>Unit</Text>
                      <Input value={ing.unit} onChangeText={t => updateIngredient(i, 'unit', t)} placeholder="g" />
                    </View>
                    <View style={{ flex: 1.2 }}>
                      <Text style={s.miniLabel}>Cost/unit (AUD)</Text>
                      <Input value={ing.costCentsPerUnit} onChangeText={t => updateIngredient(i, 'costCentsPerUnit', t)}
                        placeholder="0.00" keyboardType="decimal-pad" />
                    </View>
                  </View>

                  <Input value={ing.supplier} onChangeText={t => updateIngredient(i, 'supplier', t)}
                    placeholder="Supplier (optional)" />

                  {ing.name && ing.quantity && ing.costCentsPerUnit ? (
                    <View style={s.lineTotalRow}>
                      <Text style={s.lineTotalLabel}>Line total</Text>
                      <Text style={s.lineTotalValue}>${(computeLineCost(ing) / 100).toFixed(4)}</Text>
                    </View>
                  ) : null}
                </View>
              ))}

              <Pressable onPress={() => { Haptics.selectionAsync(); addIngredient(); }} style={s.addIngBtn}>
                <Feather name="plus" size={16} color={GOLD} />
                <Text style={s.addIngText}>Add Ingredient</Text>
              </Pressable>

              {totalBatchCostCents > 0 && (
                <View style={s.totalCard}>
                  <Text style={s.totalLabel}>Estimated Batch Cost</Text>
                  <Text style={s.totalValue}>${(totalBatchCostCents / 100).toFixed(2)}</Text>
                </View>
              )}
              </Section>
            </>
          )}
        </ScrollView>

        {/* ── Sticky save button ── */}
        <Footer><Button title={loading ? 'Saving…' : 'Save Recipe'} icon="check" onPress={handleSave} disabled={loading} /></Footer>
      </View>
      </DirectorStandaloneScreen>
    </KeyboardAvoidingView>
  );
}

const s = StyleSheet.create({
  container: { flex: 1, backgroundColor: BG },
  error: { color: ERROR, fontSize: 12, textAlign: 'center', marginHorizontal: 16, marginVertical: 4 },

  field: { gap: 6 },
  fieldLabel: { fontSize: 12, fontWeight: '600', color: TEXTD, letterSpacing: 0.4 },
  input: {
    backgroundColor: SURFACE, borderRadius: T.RADIUS.control, paddingHorizontal: 12, paddingVertical: 10,
    color: TEXT, fontSize: 14, borderWidth: 1, borderColor: BORD,
  },

  sectionLabel: { fontSize: 11, fontWeight: '700', color: MUTED, letterSpacing: 0.8 },
  ingHeader: { gap: 4 },

  ingCard: { backgroundColor: T.CARD, borderRadius: T.RADIUS.card, padding: 14, borderWidth: 1, borderColor: BORD, gap: 0, ...T.SHADOW },
  ingCardHeader: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 12 },
  ingNumBadge: { backgroundColor: GOLD_BG, borderRadius: T.RADIUS.control, paddingHorizontal: 8, paddingVertical: 3, borderWidth: 1, borderColor: T.BORDER },
  ingNumText: { fontSize: 11, fontWeight: '700', color: GOLD },
  ingCardName: { flex: 1, fontSize: 13, fontWeight: '500', color: TEXTD },
  ingDeleteBtn: { padding: 6, backgroundColor: T.RED_SOFT, borderRadius: T.RADIUS.control },

  miniLabel: { fontSize: 11, fontWeight: '600', color: MUTED, marginBottom: 4, letterSpacing: 0.3 },

  lineTotalRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 10, paddingTop: 10, borderTopWidth: 1, borderTopColor: BORD },
  lineTotalLabel: { fontSize: 12, color: TEXTD },
  lineTotalValue: { fontSize: 13, fontWeight: '700', color: GOLD },

  addIngBtn: {
    flexDirection: 'row', alignItems: 'center', gap: 8, justifyContent: 'center',
    borderRadius: T.RADIUS.control, borderWidth: 1.5, borderColor: T.BORDER, borderStyle: 'dashed',
    paddingVertical: 14, backgroundColor: GOLD_BG,
  },
  addIngText: { color: GOLD, fontWeight: '600', fontSize: 14 },

  totalCard: {
    backgroundColor: GOLD_BG, borderRadius: T.RADIUS.card, padding: 16, borderWidth: 1, borderColor: T.BORDER,
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
  },
  totalLabel: { color: TEXTD, fontSize: 14 },
  totalValue: { color: GOLD, fontSize: 22, fontWeight: '800' },

});
