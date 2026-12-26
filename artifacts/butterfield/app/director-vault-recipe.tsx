import { Feather } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { router, useLocalSearchParams } from 'expo-router';
import React, { useState } from 'react';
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
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useVault } from '@/context/VaultContext';
import { api } from '@/lib/api';
import { DirectorStandaloneScreen } from '@/components/DirectorStandaloneScreen';
import { HeaderButton, Loading, Hero } from '@/components/director/kit';
import * as T from '@/components/director/kit/theme';

const BG = T.BG;
const SURFACE = T.RAISED;
const SURF2 = T.TRACK;
const BORD = T.BORDER;
const TEXT = T.TEXT;
const TEXTD = T.MUTED;
const MUTED = T.FAINT;
const GOLD = T.BLUE;
const GOLD_BG = T.BLUE_SOFT;
const ERROR = T.RED;

const CATEGORY_COLORS: Record<string, string> = {
  cookies: T.AMBER, coffee: T.NAVY, desserts: T.RED, sauces: T.GREEN, seasonal: T.BLUE,
};

function fmt(cents: number) { return `$${(cents / 100).toFixed(2)}`; }

type Ingredient = {
  id: string; name: string; quantity: string; unit: string;
  costCentsPerUnit: number; supplier?: string | null; notes?: string | null; sortOrder: number;
};
type Recipe = {
  id: string; name: string; category: string; description?: string | null;
  yieldCount: number; yieldUnit: string; prepTimeMin?: number | null;
  bakeTimeMin?: number | null; notes?: string | null; status: string;
  sellingPriceCents?: number | null; ingredients: Ingredient[];
};

export default function VaultRecipeScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { isUnlocked, vaultToken, resetInactivityTimer } = useVault();
  const queryClient = useQueryClient();
  const [retailPrice, setRetailPrice] = useState('');
  const [savingPrice, setSavingPrice] = useState(false);

  const { data, isLoading } = useQuery({
    queryKey: ['vault-recipe', id],
    queryFn: () => api.vault.recipe(vaultToken!, id),
    enabled: isUnlocked && !!vaultToken && !!id,
    staleTime: 30_000,
  });

  const recipe: Recipe | undefined = (data as any)?.data;
  const ingredients: Ingredient[] = recipe?.ingredients ?? [];
  const totalBatchCostCents = ingredients.reduce((sum, ing) => {
    const qty = parseFloat(ing.quantity) || 0;
    return sum + Math.round(qty * ing.costCentsPerUnit);
  }, 0);
  const costPerItem = recipe ? totalBatchCostCents / (recipe.yieldCount || 1) : 0;

  // Pre-fill from saved selling price (only on first load)
  React.useEffect(() => {
    if (recipe?.sellingPriceCents && !retailPrice) {
      setRetailPrice((recipe.sellingPriceCents / 100).toFixed(2));
    }
  }, [recipe?.sellingPriceCents]);

  const retailCents = parseFloat(retailPrice) * 100;
  const margin = retailCents > 0 ? ((retailCents - costPerItem) / retailCents) * 100 : null;

  async function handleSavePrice() {
    if (!recipe || !retailPrice) return;
    const cents = Math.round(parseFloat(retailPrice) * 100);
    if (isNaN(cents) || cents <= 0) return;
    setSavingPrice(true);
    try {
      await api.vault.updateRecipe(vaultToken!, id, { sellingPriceCents: cents });
      queryClient.invalidateQueries({ queryKey: ['vault-recipe', id] });
      queryClient.invalidateQueries({ queryKey: ['vault-recipes'] });
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    } catch {
      Alert.alert('Error', 'Could not save price.');
    } finally {
      setSavingPrice(false);
    }
  }

  async function handleArchive() {
    if (!recipe) return;
    Alert.alert('Archive Recipe', `Archive "${recipe.name}"? It will be hidden from the main list.`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Archive', style: 'destructive',
        onPress: async () => {
          try {
            await api.vault.archiveRecipe(vaultToken!, recipe.id);
            queryClient.invalidateQueries({ queryKey: ['vault-recipes'] });
            router.back();
          } catch (e: any) { Alert.alert('Error', e.message ?? 'Could not archive recipe'); }
        },
      },
    ]);
  }

  React.useEffect(() => {
    if (!isUnlocked) router.back();
  }, [isUnlocked]);

  if (!isUnlocked) return null;

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
    <DirectorStandaloneScreen title={recipe?.name ?? 'Recipe Detail'} subtitle={recipe ? `${recipe.yieldCount} ${recipe.yieldUnit}` : undefined}
      headerRight={recipe ? <View style={{ flexDirection: 'row', gap: 8 }}>
        <HeaderButton icon="edit-2" label="Edit recipe" onPress={() => {
          Haptics.selectionAsync();
          router.push({ pathname: '/director-vault-recipe-edit', params: { id: recipe.id } } as any);
        }} />
        <HeaderButton icon="archive" label="Archive recipe" onPress={handleArchive} />
      </View> : undefined}>
    <View style={{ flex: 1 }} onTouchStart={resetInactivityTimer}>

      {isLoading && (
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
          <Loading />
        </View>
      )}

      {recipe && (
        <ScrollView contentContainerStyle={{ padding: 18, gap: 14, paddingBottom: 40 }}>
          {/* Recipe metadata */}
          <View style={s.metaCard}>
            <View style={{ flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between' }}>
              <View style={{ flex: 1 }}>
                <View style={[
                  s.catBadge,
                  {
                    backgroundColor: GOLD_BG,
                    borderColor: T.BORDER,
                    alignSelf: 'flex-start', marginBottom: 8,
                  }
                ]}>
                  <Text style={[s.catBadgeText, { color: CATEGORY_COLORS[recipe.category] ?? GOLD }]}>
                    {recipe.category.toUpperCase()}
                  </Text>
                </View>
                <Text style={s.recipeName}>{recipe.name}</Text>
                {recipe.description ? <Text style={s.recipeDesc}>{recipe.description}</Text> : null}
              </View>
            </View>

            <View style={s.metaGrid}>
              <View style={s.metaItem}>
                <Feather name="layers" size={14} color={GOLD} />
                <Text style={s.metaLabel}>Yield</Text>
                <Text style={s.metaValue}>{recipe.yieldCount} {recipe.yieldUnit}</Text>
              </View>
              {recipe.prepTimeMin ? (
                <View style={s.metaItem}>
                  <Feather name="clock" size={14} color={GOLD} />
                  <Text style={s.metaLabel}>Prep</Text>
                  <Text style={s.metaValue}>{recipe.prepTimeMin} min</Text>
                </View>
              ) : null}
              {recipe.bakeTimeMin ? (
                <View style={s.metaItem}>
                  <Feather name="thermometer" size={14} color={GOLD} />
                  <Text style={s.metaLabel}>Bake</Text>
                  <Text style={s.metaValue}>{recipe.bakeTimeMin} min</Text>
                </View>
              ) : null}
            </View>

            {recipe.notes ? (
              <View style={s.notesBox}>
                <Text style={s.notesText}>{recipe.notes}</Text>
              </View>
            ) : null}
          </View>

          {/* Ingredients table */}
          <View style={s.tableCard}>
            <Text style={s.sectionLabel}>INGREDIENTS</Text>
            <View style={s.tableHeader}>
              <Text style={[s.colHead, { flex: 3 }]}>Ingredient</Text>
              <Text style={[s.colHead, { flex: 1, textAlign: 'right' }]}>Qty</Text>
              <Text style={[s.colHead, { flex: 1, textAlign: 'center' }]}>Unit</Text>
              <Text style={[s.colHead, { flex: 1.5, textAlign: 'right' }]}>$/unit</Text>
              <Text style={[s.colHead, { flex: 1.5, textAlign: 'right' }]}>Total</Text>
            </View>
            {ingredients.map((ing, i) => {
              const qty = parseFloat(ing.quantity) || 0;
              const lineTotal = Math.round(qty * ing.costCentsPerUnit);
              return (
                <View key={ing.id} style={[s.tableRow, i % 2 === 0 && s.tableRowAlt]}>
                  <Text style={[s.cellText, { flex: 3 }]} numberOfLines={1}>{ing.name}</Text>
                  <Text style={[s.cellText, { flex: 1, textAlign: 'right' }]}>{ing.quantity}</Text>
                  <Text style={[s.cellText, { flex: 1, textAlign: 'center' }]}>{ing.unit}</Text>
                  <Text style={[s.cellText, { flex: 1.5, textAlign: 'right' }]}>{fmt(ing.costCentsPerUnit)}</Text>
                  <Text style={[s.cellText, { flex: 1.5, textAlign: 'right', color: GOLD, fontWeight: '600' }]}>{fmt(lineTotal)}</Text>
                </View>
              );
            })}
            {ingredients.length === 0 && (
              <Text style={{ color: MUTED, textAlign: 'center', paddingVertical: 20 }}>No ingredients yet</Text>
            )}
          </View>

          {/* Cost summary */}
          <Hero label="Batch cost" value={fmt(totalBatchCostCents)}
            note={`${fmt(Math.round(costPerItem))} per ${recipe.yieldUnit.replace(/s$/, '')}`} />

          {/* Margin calculator */}
          <View style={s.marginCard}>
            <Text style={s.sectionLabel}>MARGIN CALCULATOR</Text>
            <Text style={[s.costLabel, { marginBottom: 8 }]}>Retail price per item (AUD)</Text>
            <View style={s.marginInputRow}>
              <Text style={s.dollarSign}>$</Text>
              <TextInput
                style={s.marginInput}
                value={retailPrice}
                onChangeText={setRetailPrice}
                placeholder="0.00"
                placeholderTextColor={MUTED}
                keyboardType="decimal-pad"
              />
              <Pressable
                onPress={handleSavePrice}
                disabled={savingPrice || !retailPrice || parseFloat(retailPrice) <= 0}
                style={[s.savePriceBtn, (savingPrice || !retailPrice || parseFloat(retailPrice) <= 0) && { opacity: 0.4 }]}
              >
                <Text style={s.savePriceBtnText}>{savingPrice ? 'Saving…' : 'Save'}</Text>
              </Pressable>
            </View>
            {margin !== null && (
              <View style={[s.marginResult, { backgroundColor: margin > 0 ? T.GREEN_SOFT : T.RED_SOFT }]}>
                <Text style={[s.marginPct, { color: margin > 0 ? T.GREEN : ERROR }]}>
                  {margin.toFixed(1)}%
                </Text>
                <Text style={s.marginLabel}>gross margin</Text>
              </View>
            )}
          </View>
        </ScrollView>
      )}
    </View>
    </DirectorStandaloneScreen>
    </KeyboardAvoidingView>
  );
}

const s = StyleSheet.create({
  metaCard: { backgroundColor: SURFACE, borderRadius: T.RADIUS.card, padding: 16, borderWidth: 1, borderColor: BORD, gap: 12 },
  catBadge: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 20, borderWidth: 1 },
  catBadgeText: { fontSize: 10, fontWeight: '700', letterSpacing: 0.4 },
  recipeName: { fontSize: 22, fontWeight: '700', color: TEXT },
  recipeDesc: { fontSize: 14, color: TEXTD, lineHeight: 20, marginTop: 4 },
  metaGrid: { flexDirection: 'row', gap: 10, flexWrap: 'wrap' },
  metaItem: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: GOLD_BG, borderRadius: T.RADIUS.control, paddingHorizontal: 10, paddingVertical: 6, borderWidth: 1, borderColor: T.BORDER },
  metaLabel: { fontSize: 11, color: MUTED },
  metaValue: { fontSize: 13, fontWeight: '600', color: TEXT },
  notesBox: { backgroundColor: BG, borderRadius: 10, padding: 12, borderLeftWidth: 3, borderLeftColor: GOLD, borderWidth: 1, borderColor: BORD },
  notesText: { fontSize: 13, color: TEXTD, lineHeight: 18 },

  sectionLabel: { fontSize: 11, fontWeight: '700', color: MUTED, letterSpacing: 0.8, marginBottom: 10 },

  tableCard: { backgroundColor: SURFACE, borderRadius: 16, padding: 16, borderWidth: 1, borderColor: BORD },
  tableHeader: { flexDirection: 'row', paddingBottom: 8, borderBottomWidth: 1, borderBottomColor: BORD, marginBottom: 4 },
  colHead: { fontSize: 10, fontWeight: '700', color: MUTED, letterSpacing: 0.4 },
  tableRow: { flexDirection: 'row', paddingVertical: 8, borderRadius: 6, paddingHorizontal: 4 },
  tableRowAlt: { backgroundColor: SURF2 },
  cellText: { fontSize: 12, color: TEXTD },

  costLabel: { fontSize: 14, color: TEXTD },
  marginCard: { backgroundColor: T.CARD, borderRadius: T.RADIUS.card, padding: 16, borderWidth: 1, borderColor: BORD, gap: 10, ...T.SHADOW },
  marginInputRow: { flexDirection: 'row', alignItems: 'center', backgroundColor: BG, borderRadius: 10, borderWidth: 1, borderColor: BORD },
  dollarSign: { fontSize: 18, color: GOLD, paddingLeft: 12, fontWeight: '600' },
  marginInput: { flex: 1, fontSize: 18, color: TEXT, padding: 12, fontWeight: '600' },
  savePriceBtn: { backgroundColor: GOLD, borderRadius: 8, paddingHorizontal: 16, paddingVertical: 10, margin: 6 },
  savePriceBtnText: { color: T.CARD, fontSize: 14, fontWeight: '700' },
  marginResult: { borderRadius: 12, padding: 16, alignItems: 'center', gap: 4 },
  marginPct: { fontSize: 32, fontWeight: '800' },
  marginLabel: { fontSize: 13, color: TEXTD },
});
