import { Feather } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import React, { useEffect, useState, useMemo } from 'react';
import { useLocalSearchParams } from 'expo-router';
import {
  ActivityIndicator, Alert, Modal, Platform, Pressable,
  RefreshControl, ScrollView, StyleSheet, Switch, Text, View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { keepPreviousData, useQuery, useQueryClient } from '@tanstack/react-query';
import { useRefreshControl } from '@/hooks/useRefreshControl';
import { useAuth } from '@/context/AuthContext';
import { DirectorTabScreen } from '@/components/DirectorTabScreen';
import { api } from '@/lib/api';
import { hasDirectorPermission } from '@/lib/directorNavigation';
import {
  AdminButton,
  AdminCard,
  AdminEmptyState,
  AdminSearchFilterBar,
  AdminSegmentedControl,
  AdminStatusBadge,
  CatalogTab,
  OptionsTab,
  ProductModal,
  type AdminFilterChip,
  type AdminSegmentOption,
} from '@/components/director';
import {
  ADMIN_COLORS,
  ADMIN_RADII,
  ADMIN_SPACING,
  AMBER,
  BG,
  BLUE,
  BORDER,
  CARD,
  GREEN,
  MUTED,
  RED,
  TEXT,
} from '@/components/director/directorColors';
import DirectorPricing from './pricing';
import DirectorDiscountsScreen from './discounts';
import StockScreen from './stock';

type ProductsTab = 'catalogue' | 'categories' | 'pricing' | 'inventory' | 'availability';
type CategoriesSubTab = 'categories' | 'options';
type PricingSubTab = 'wholesale' | 'discounts';
type StatusOption = 'All' | 'Active' | 'Draft' | 'Archived';
type AvailabilityFilter = 'all' | 'available' | 'sold_out' | 'hidden' | 'featured';

function resolveRequestedTab(raw?: string): { tab: ProductsTab; catSub?: CategoriesSubTab; pricingSub?: PricingSubTab } {
  switch (raw) {
    case 'catalog':
    case 'categories':
      return { tab: 'categories', catSub: 'categories' };
    case 'options':
      return { tab: 'categories', catSub: 'options' };
    case 'pricing':
      return { tab: 'pricing', pricingSub: 'wholesale' };
    case 'discounts':
      return { tab: 'pricing', pricingSub: 'discounts' };
    case 'stock':
    case 'inventory':
      return { tab: 'inventory' };
    case 'availability':
      return { tab: 'availability' };
    case 'products':
    case 'catalogue':
    default:
      return { tab: 'catalogue' };
  }
}

export default function DirectorProductsScreen() {
  const insets = useSafeAreaInsets();
  const qc = useQueryClient();
  const { user } = useAuth();
  const isManager = user?.role === 'manager';
  const isWeb = Platform.OS === 'web';

  const { data: managerProfileData } = useQuery({
    queryKey: ['manager-profile'],
    queryFn: () => api.manager.profile(),
    enabled: isManager,
    staleTime: 60_000,
  });
  const managerPerms = useMemo(
    () => managerProfileData?.data?.permissions ?? [],
    [managerProfileData],
  );
  const canPricing = hasDirectorPermission({ role: user?.role, permissions: managerPerms, permission: 'pricing', isWeb });
  const canStock   = hasDirectorPermission({ role: user?.role, permissions: managerPerms, permission: 'stock',   isWeb });

  const { tab: rawTabParam } = useLocalSearchParams<{ tab?: string }>();
  const resolved = resolveRequestedTab(rawTabParam);

  const [activeTab, setActiveTab] = useState<ProductsTab>(resolved.tab);
  const [catSubTab, setCatSubTab] = useState<CategoriesSubTab>(resolved.catSub ?? 'categories');
  const [pricingSubTab, setPricingSubTab] = useState<PricingSubTab>(resolved.pricingSub ?? 'wholesale');

  // Catalogue filters
  const [statusFilter, setStatusFilter] = useState<StatusOption>('All');
  const [catFilter, setCatFilter] = useState('all');
  const [search, setSearch] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [editTarget, setEditTarget] = useState<any>(null);

  // Availability filters
  const [availSearch, setAvailSearch] = useState('');
  const [availFilter, setAvailFilter] = useState<AvailabilityFilter>('all');

  // Web action modal state
  const [actionProduct, setActionProduct] = useState<any>(null);
  const [confirmMode, setConfirmMode] = useState<'archive' | 'delete' | null>(null);
  const [actionBusy, setActionBusy] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  useEffect(() => {
    const next = resolveRequestedTab(rawTabParam);
    if (next.tab === 'pricing' && !canPricing) return;
    if (next.tab === 'inventory' && !canStock) return;
    setActiveTab(next.tab);
    if (next.catSub) setCatSubTab(next.catSub);
    if (next.pricingSub) setPricingSubTab(next.pricingSub);
  }, [rawTabParam, canPricing, canStock]);

  const { data, isLoading, refetch } = useQuery({
    queryKey: ['director-products'],
    queryFn: () => api.director.products(),
    placeholderData: keepPreviousData,
  });
  const { refreshing: productsRefreshing, onRefresh: onRefreshProducts } = useRefreshControl(refetch);
  const { data: catsData } = useQuery({
    queryKey: ['director-categories'],
    queryFn: () => api.director.categories(),
  });

  const dbCategories: any[] = catsData?.data ?? [];
  const all: any[] = data?.data ?? [];

  const counts = useMemo(() => ({
    all:      all.length,
    active:   all.filter((p) => p.isActive && (p.isAvailable ?? true)).length,
    draft:    all.filter((p) => p.isActive && !(p.isAvailable ?? true)).length,
    archived: all.filter((p) => !p.isActive).length,
  }), [all]);

  const products = useMemo(() => {
    let list = [...all];
    if (statusFilter === 'Active')   list = list.filter((p) => p.isActive && (p.isAvailable ?? true));
    else if (statusFilter === 'Draft')    list = list.filter((p) => p.isActive && !(p.isAvailable ?? true));
    else if (statusFilter === 'Archived') list = list.filter((p) => !p.isActive);
    if (catFilter !== 'all') list = list.filter((p) => (p.category ?? '') === catFilter);
    if (search.trim()) {
      const q = search.toLowerCase();
      list = list.filter((p) =>
        p.name.toLowerCase().includes(q) ||
        (p.sku ?? '').toLowerCase().includes(q) ||
        (p.category ?? '').toLowerCase().includes(q),
      );
    }
    list.sort((a, b) => a.name.localeCompare(b.name));
    return list;
  }, [all, statusFilter, catFilter, search]);

  const activeProducts = useMemo(() => all.filter((p) => p.isActive), [all]);
  const availCounts = useMemo(() => ({
    all:       activeProducts.length,
    available: activeProducts.filter((p) => (p.isAvailable ?? true) && !p.isSoldOut).length,
    sold_out:  activeProducts.filter((p) => !!p.isSoldOut).length,
    hidden:    activeProducts.filter((p) => !(p.isAvailable ?? true)).length,
    featured:  activeProducts.filter((p) => !!p.isFeatured).length,
  }), [activeProducts]);

  const availabilityProducts = useMemo(() => {
    let list = [...activeProducts];
    if (availFilter === 'available') list = list.filter((p) => (p.isAvailable ?? true) && !p.isSoldOut);
    else if (availFilter === 'sold_out') list = list.filter((p) => !!p.isSoldOut);
    else if (availFilter === 'hidden') list = list.filter((p) => !(p.isAvailable ?? true));
    else if (availFilter === 'featured') list = list.filter((p) => !!p.isFeatured);
    if (availSearch.trim()) {
      const q = availSearch.toLowerCase();
      list = list.filter((p) =>
        p.name.toLowerCase().includes(q) ||
        (p.category ?? '').toLowerCase().includes(q),
      );
    }
    list.sort((a, b) => a.name.localeCompare(b.name));
    return list;
  }, [activeProducts, availFilter, availSearch]);

  const toggle = async (product: any, field: string, value: boolean) => {
    Haptics.selectionAsync();
    try {
      await api.director.updateProduct(product.id, { [field]: value });
      await qc.invalidateQueries({ queryKey: ['director-products'] });
    } catch (e: any) {
      Alert.alert('Error', e.message);
    }
  };

  const handleArchive = (product: any) => {
    Alert.alert('Archive Product', `Archive "${product.name}"? It will be hidden from all views.`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Archive',
        style: 'destructive',
        onPress: async () => {
          try {
            await api.director.archiveProduct(product.id);
            await qc.invalidateQueries({ queryKey: ['director-products'] });
          } catch (e: any) {
            Alert.alert('Error', e.message);
          }
        },
      },
    ]);
  };

  const handleDeletePermanent = (product: any) => {
    Alert.alert(
      'Delete permanently?',
      `This will completely remove "${product.name}" from the system. This cannot be undone.\n\nIf the product appears in any past orders it cannot be deleted — archive it instead.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Yes, delete permanently',
          style: 'destructive',
          onPress: () => {
            Alert.alert('Are you sure?', `"${product.name}" will be permanently deleted.`, [
              { text: 'Cancel', style: 'cancel' },
              {
                text: 'Delete',
                style: 'destructive',
                onPress: async () => {
                  try {
                    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
                    await api.director.deleteProductPermanent(product.id);
                    await qc.invalidateQueries({ queryKey: ['director-products'] });
                  } catch (e: any) {
                    Alert.alert('Cannot delete', e.message ?? 'Delete failed. Please try again.');
                  }
                },
              },
            ]);
          },
        },
      ],
    );
  };

  const handleRestore = async (product: any) => {
    Haptics.selectionAsync();
    try {
      await api.director.updateProduct(product.id, { isActive: true, isAvailable: true });
      await qc.invalidateQueries({ queryKey: ['director-products'] });
    } catch (e: any) {
      Alert.alert('Error', e.message);
    }
  };

  const handleSave = async (payload: any) => {
    try {
      if (editTarget) await api.director.updateProduct(editTarget.id, payload);
      else await api.director.createProduct(payload);
      await Promise.all([
        qc.invalidateQueries({ queryKey: ['director-products'] }),
        qc.invalidateQueries({ queryKey: ['director-categories'] }),
      ]);
      setModalOpen(false);
      setEditTarget(null);
    } catch (e: any) {
      Alert.alert('Error', e.message);
      throw e;
    }
  };

  const openEdit = (product: any) => { setEditTarget(product); setModalOpen(true); };
  const openAdd  = () => { setEditTarget(null); setModalOpen(true); };

  const openProductActions = (product: any) => {
    if (Platform.OS === 'web') {
      setActionError(null);
      setConfirmMode(null);
      setActionProduct(product);
      return;
    }
    const actions = [
      { text: 'Edit product', onPress: () => openEdit(product) },
      { text: product.isFeatured ? 'Remove featured' : 'Mark as featured', onPress: () => toggle(product, 'isFeatured', !product.isFeatured) },
      { text: product.isSoldOut ? 'Mark back in stock' : 'Mark sold out', onPress: () => toggle(product, 'isSoldOut', !product.isSoldOut) },
      { text: product.isAvailable ? 'Move to draft' : 'Make active', onPress: () => toggle(product, 'isAvailable', !product.isAvailable) },
      { text: product.isActive ? 'Archive' : 'Restore', style: (product.isActive ? 'destructive' : 'default') as any, onPress: () => (product.isActive ? handleArchive(product) : handleRestore(product)) },
      { text: 'Delete permanently', style: 'destructive' as const, onPress: () => handleDeletePermanent(product) },
      { text: 'Cancel', style: 'cancel' as const },
    ];
    Alert.alert(product.name, 'Choose an action', actions);
  };

  const runWebProductAction = async (fn: () => Promise<void>) => {
    setActionError(null);
    setActionBusy(true);
    try {
      await fn();
      setActionProduct(null);
      setConfirmMode(null);
    } catch (e: any) {
      setActionError(e?.message ?? 'Action failed. Please try again.');
    } finally {
      setActionBusy(false);
    }
  };

  const tabOptions: AdminSegmentOption<ProductsTab>[] = useMemo(() => [
    { key: 'catalogue',    label: 'Catalogue',    icon: 'package' },
    { key: 'categories',   label: 'Categories',   icon: 'folder' },
    ...(canPricing ? [{ key: 'pricing' as const, label: 'Pricing', icon: 'tag' as const }] : []),
    ...(canStock   ? [{ key: 'inventory' as const, label: 'Inventory', icon: 'archive' as const }] : []),
    { key: 'availability', label: 'Availability', icon: 'toggle-right' },
  ], [canPricing, canStock]);

  const statusChips: AdminFilterChip<StatusOption>[] = useMemo(() => [
    { key: 'All',      label: 'All',      count: counts.all },
    { key: 'Active',   label: 'Active',   count: counts.active },
    { key: 'Draft',    label: 'Draft',    count: counts.draft },
    { key: 'Archived', label: 'Archived', count: counts.archived },
  ], [counts]);

  const availabilityChips: AdminFilterChip<AvailabilityFilter>[] = useMemo(() => [
    { key: 'all',       label: 'All Active', count: availCounts.all },
    { key: 'available', label: 'Available',  count: availCounts.available },
    { key: 'sold_out',  label: 'Sold Out',   count: availCounts.sold_out },
    { key: 'hidden',    label: 'Hidden',     count: availCounts.hidden },
    { key: 'featured',  label: 'Featured',   count: availCounts.featured },
  ], [availCounts]);

  return (
    <DirectorTabScreen
      title="Products"
      subtitle="Catalogue, categories, pricing, inventory & availability"
      headerRight={
        activeTab === 'catalogue' ? (
          <AdminButton label="New" icon="plus" size="sm" onPress={openAdd} />
        ) : undefined
      }
      headerBottom={
        <View style={p$.tabWrap}>
          <AdminSegmentedControl
            options={tabOptions}
            value={activeTab}
            onChange={(next) => {
              Haptics.selectionAsync();
              setActiveTab(next);
            }}
            scrollable
          />
        </View>
      }
    >

      {/* ── Categories & Options Tab ──────────────────────────────────────── */}
      {activeTab === 'categories' && (
        <View style={{ flex: 1 }}>
          <View style={p$.subTabWrap}>
            <AdminSegmentedControl<CategoriesSubTab>
              options={[
                { key: 'categories', label: 'Categories' },
                { key: 'options',    label: 'Options & Modifiers' },
              ]}
              value={catSubTab}
              onChange={(val) => { Haptics.selectionAsync(); setCatSubTab(val); }}
            />
          </View>
          <View style={{ flex: 1 }}>
            {catSubTab === 'categories' ? <CatalogTab /> : <OptionsTab />}
          </View>
        </View>
      )}

      {/* ── Pricing & Discounts Tab ───────────────────────────────────────── */}
      {activeTab === 'pricing' && canPricing && (
        <View style={{ flex: 1 }}>
          <View style={p$.subTabWrap}>
            <AdminSegmentedControl<PricingSubTab>
              options={[
                { key: 'wholesale', label: 'Wholesale Pricing' },
                { key: 'discounts', label: 'Discount Codes' },
              ]}
              value={pricingSubTab}
              onChange={(val) => { Haptics.selectionAsync(); setPricingSubTab(val); }}
            />
          </View>
          <View style={{ flex: 1 }}>
            {pricingSubTab === 'wholesale'
              ? <DirectorPricing embedded />
              : <DirectorDiscountsScreen embedded />}
          </View>
        </View>
      )}

      {/* ── Inventory Tab ─────────────────────────────────────────────────── */}
      {activeTab === 'inventory' && canStock && (
        <StockScreen embedded />
      )}

      {/* ── Availability Tab ──────────────────────────────────────────────── */}
      {activeTab === 'availability' && (
        <View style={{ flex: 1 }}>
          <AdminSearchFilterBar
            value={availSearch}
            onChangeText={setAvailSearch}
            placeholder="Filter active products…"
            filters={availabilityChips}
            selectedFilter={availFilter}
            onSelectFilter={(k) => { Haptics.selectionAsync(); setAvailFilter(k); }}
          />
          {isLoading ? (
            <View style={p$.center}>
              <ActivityIndicator color={BLUE} />
            </View>
          ) : (
            <ScrollView
              showsVerticalScrollIndicator={false}
              style={{ flex: 1 }}
              contentContainerStyle={{ padding: ADMIN_SPACING.lg, paddingBottom: Math.max(insets.bottom + 96, 120), gap: ADMIN_SPACING.md }}
              refreshControl={<RefreshControl refreshing={productsRefreshing} onRefresh={onRefreshProducts} tintColor={BLUE} />}
            >
              {availabilityProducts.length === 0 ? (
                <AdminEmptyState
                  icon="toggle-right"
                  title="No products match this availability filter"
                  description="Try clearing the search or choosing another status filter."
                />
              ) : (
                <AdminCard padded={false}>
                  {availabilityProducts.map((p, idx) => {
                    const isLast = idx === availabilityProducts.length - 1;
                    const isAvailable = p.isAvailable ?? true;
                    const isSoldOut = !!p.isSoldOut;
                    const isFeatured = !!p.isFeatured;
                    const statusLabel = isSoldOut ? 'Sold Out' : !isAvailable ? 'Hidden' : 'Available';
                    const statusTone = isSoldOut ? 'danger' : !isAvailable ? 'warning' : 'success';

                    return (
                      <View key={p.id} style={[p$.availRow, !isLast && p$.rowBorder]}>
                        <View style={{ flex: 1, minWidth: 0, gap: 4 }}>
                          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                            <Text style={p$.name} numberOfLines={1}>{p.name}</Text>
                            <AdminStatusBadge label={statusLabel} tone={statusTone} size="sm" showDot />
                          </View>
                          <Text style={p$.meta}>
                            ${((p.priceCents ?? 0) / 100).toFixed(2)}
                            {p.category ? ` · ${p.category}` : ''}
                          </Text>
                        </View>

                        <View style={p$.availControls}>
                          <Pressable
                            onPress={() => toggle(p, 'isSoldOut', !isSoldOut)}
                            style={[p$.availPill, isSoldOut && p$.availPillDanger]}
                          >
                            <Text style={[p$.availPillText, isSoldOut && { color: ADMIN_COLORS.dangerText }]}>
                              {isSoldOut ? 'Sold Out' : 'In Stock'}
                            </Text>
                          </Pressable>
                          <Pressable
                            onPress={() => toggle(p, 'isFeatured', !isFeatured)}
                            style={[p$.availPill, isFeatured && p$.availPillBrand]}
                          >
                            <Feather name="star" size={12} color={isFeatured ? BLUE : MUTED} />
                          </Pressable>
                          <Switch
                            value={isAvailable && !isSoldOut}
                            onValueChange={(val) => toggle(p, 'isAvailable', val)}
                            trackColor={{ false: '#E5E5EA', true: '#34C759' }}
                            thumbColor="#fff"
                            ios_backgroundColor="#E5E5EA"
                          />
                        </View>
                      </View>
                    );
                  })}
                </AdminCard>
              )}
            </ScrollView>
          )}
        </View>
      )}

      {/* ── Catalogue Tab ─────────────────────────────────────────────────── */}
      {activeTab === 'catalogue' && (
        <>
          <AdminSearchFilterBar
            value={search}
            onChangeText={setSearch}
            placeholder="Search products, SKU, category…"
            filters={statusChips}
            selectedFilter={statusFilter}
            onSelectFilter={(opt) => {
              Haptics.selectionAsync();
              setStatusFilter(opt);
              setCatFilter('all');
            }}
          />

          {/* Category filter row */}
          {dbCategories.length > 0 && (
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              style={{ flexGrow: 0, flexShrink: 0, backgroundColor: ADMIN_COLORS.surface, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: ADMIN_COLORS.border }}
              contentContainerStyle={{ paddingHorizontal: ADMIN_SPACING.lg, paddingVertical: 8, gap: 8, alignItems: 'center' }}
            >
              <Pressable
                onPress={() => { setCatFilter('all'); Haptics.selectionAsync(); }}
                style={[p$.catChip, catFilter === 'all' && p$.catChipActive]}
              >
                <Text style={[p$.catChipText, catFilter === 'all' && p$.catChipTextActive]}>All Categories</Text>
              </Pressable>
              {dbCategories.map((c: any) => {
                const active = catFilter === c.slug;
                return (
                  <Pressable
                    key={c.slug}
                    onPress={() => { setCatFilter(active ? 'all' : c.slug); setStatusFilter('All'); Haptics.selectionAsync(); }}
                    style={[p$.catChip, active && p$.catChipActive]}
                  >
                    <Text numberOfLines={1} style={[p$.catChipText, active && p$.catChipTextActive]}>{c.name}</Text>
                  </Pressable>
                );
              })}
            </ScrollView>
          )}

          {isLoading ? (
            <View style={p$.center}>
              <ActivityIndicator color={BLUE} />
            </View>
          ) : (
            <ScrollView
              showsVerticalScrollIndicator={false}
              style={{ flex: 1 }}
              contentContainerStyle={{ paddingHorizontal: ADMIN_SPACING.lg, paddingTop: ADMIN_SPACING.md, paddingBottom: 140 }}
              refreshControl={<RefreshControl refreshing={productsRefreshing} onRefresh={onRefreshProducts} tintColor={BLUE} />}
              nestedScrollEnabled
            >
              <Text style={p$.countText}>
                {products.length} product{products.length !== 1 ? 's' : ''}
              </Text>
              {products.length === 0 ? (
                <AdminEmptyState
                  icon="package"
                  title={`No products${statusFilter !== 'All' ? ` in "${statusFilter}"` : catFilter !== 'all' ? ` in "${dbCategories.find((c: any) => c.slug === catFilter)?.name ?? catFilter}"` : ''}`}
                  description="Tap + New to add a product to the catalogue"
                  action={{ label: 'Add first product', onPress: openAdd }}
                />
              ) : (
                <AdminCard padded={false}>
                  {products.map((p, index) => {
                    const isLast   = index === products.length - 1;
                    const priceFmt = `$${((p.priceCents ?? 0) / 100).toFixed(2)}`;
                    const wsPrice  = p.wholesalePriceCents != null ? ` · WS $${(p.wholesalePriceCents / 100).toFixed(2)}` : '';
                    const isAvail  = p.isActive && (p.isAvailable ?? true) && !p.isSoldOut;
                    return (
                      <Pressable
                        key={p.id}
                        onPress={() => { Haptics.selectionAsync(); openEdit(p); }}
                        onLongPress={() => openProductActions(p)}
                        style={({ pressed }) => [
                          p$.row,
                          !isLast && p$.rowBorder,
                          !p.isActive && { opacity: 0.5 },
                          pressed && { backgroundColor: ADMIN_COLORS.surfaceSubtle },
                        ]}
                      >
                        <View style={{ flex: 1, minWidth: 0, gap: 3 }}>
                          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                            <Text style={p$.name} numberOfLines={1}>{p.name}</Text>
                            {p.isFeatured && <AdminStatusBadge label="Featured" tone="brand" size="sm" />}
                            {p.isNew && <AdminStatusBadge label="New" tone="warning" size="sm" />}
                            {p.isSoldOut && <AdminStatusBadge label="Sold Out" tone="danger" size="sm" />}
                            {!p.isActive && <AdminStatusBadge label="Archived" tone="neutral" size="sm" />}
                          </View>
                          <Text style={p$.meta}>
                            {priceFmt}{wsPrice}{p.category ? ` · ${p.category}` : ''}
                          </Text>
                        </View>

                        <Switch
                          value={isAvail}
                          onValueChange={(val) => toggle(p, 'isAvailable', val)}
                          trackColor={{ false: '#E5E5EA', true: '#34C759' }}
                          thumbColor="#fff"
                          ios_backgroundColor="#E5E5EA"
                          style={{ marginRight: 6 }}
                        />
                        {Platform.OS === 'web' && (
                          <Pressable
                            onPress={(e: any) => { e?.stopPropagation?.(); openProductActions(p); }}
                            hitSlop={8}
                            accessibilityLabel={`More actions for ${p.name}`}
                            style={p$.webMoreBtn}
                          >
                            <Feather name="more-horizontal" size={16} color={MUTED} />
                          </Pressable>
                        )}
                        <Feather name="chevron-right" size={17} color={ADMIN_COLORS.inkFaint} />
                      </Pressable>
                    );
                  })}
                </AdminCard>
              )}
            </ScrollView>
          )}

          <ProductModal
            visible={modalOpen}
            onClose={() => { setModalOpen(false); setEditTarget(null); }}
            onSave={handleSave}
            initial={editTarget}
            editing={!!editTarget}
            categories={dbCategories}
          />

          {/* Web Product Actions / Archive / Permanent Delete Modal */}
          {Platform.OS === 'web' && (
            <Modal
              visible={!!actionProduct}
              transparent
              animationType="fade"
              onRequestClose={() => { if (!actionBusy) { setActionProduct(null); setConfirmMode(null); } }}
            >
              <View style={p$.modalOverlay}>
                <View style={p$.modalSheet}>
                  <View style={p$.modalHeader}>
                    <Text style={p$.modalTitle} numberOfLines={1}>{actionProduct?.name}</Text>
                    <Pressable onPress={() => { if (!actionBusy) { setActionProduct(null); setConfirmMode(null); } }} style={{ padding: 4 }}>
                      <Feather name="x" size={18} color={MUTED} />
                    </Pressable>
                  </View>

                  <View style={{ padding: 16, gap: 8 }}>
                    {actionError && (
                      <View style={p$.modalError}>
                        <Feather name="alert-circle" size={15} color="#DC2626" />
                        <Text style={{ fontSize: 13, color: '#DC2626', flex: 1 }}>{actionError}</Text>
                      </View>
                    )}

                    {confirmMode === 'archive' ? (
                      <View style={{ gap: 12 }}>
                        <Text style={{ fontSize: 14, color: TEXT, lineHeight: 20 }}>
                          Archive "{actionProduct?.name}"? It will be hidden from all customer and POS menus while keeping order history intact.
                        </Text>
                        <View style={{ flexDirection: 'row', gap: 10 }}>
                          <Pressable onPress={() => setConfirmMode(null)} disabled={actionBusy} style={p$.modalCancelBtn}>
                            <Text style={{ fontSize: 14, fontWeight: '600', color: TEXT }}>Cancel</Text>
                          </Pressable>
                          <Pressable
                            onPress={() => runWebProductAction(async () => {
                              await api.director.archiveProduct(actionProduct.id);
                              await qc.invalidateQueries({ queryKey: ['director-products'] });
                            })}
                            disabled={actionBusy}
                            style={[p$.modalConfirmBtn, { backgroundColor: AMBER, opacity: actionBusy ? 0.6 : 1 }]}
                          >
                            {actionBusy ? <ActivityIndicator size="small" color="#fff" /> : <Text style={{ fontSize: 14, fontWeight: '700', color: '#fff' }}>Archive Product</Text>}
                          </Pressable>
                        </View>
                      </View>
                    ) : confirmMode === 'delete' ? (
                      <View style={{ gap: 12 }}>
                        <Text style={{ fontSize: 14, color: TEXT, lineHeight: 20 }}>
                          Permanently delete "{actionProduct?.name}"? This cannot be undone. If it appears in past orders, archive it instead.
                        </Text>
                        <View style={{ flexDirection: 'row', gap: 10 }}>
                          <Pressable onPress={() => setConfirmMode(null)} disabled={actionBusy} style={p$.modalCancelBtn}>
                            <Text style={{ fontSize: 14, fontWeight: '600', color: TEXT }}>Cancel</Text>
                          </Pressable>
                          <Pressable
                            onPress={() => runWebProductAction(async () => {
                              await api.director.deleteProductPermanent(actionProduct.id);
                              await qc.invalidateQueries({ queryKey: ['director-products'] });
                            })}
                            disabled={actionBusy}
                            style={[p$.modalConfirmBtn, { backgroundColor: '#DC2626', opacity: actionBusy ? 0.6 : 1 }]}
                          >
                            {actionBusy ? <ActivityIndicator size="small" color="#fff" /> : <Text style={{ fontSize: 14, fontWeight: '700', color: '#fff' }}>Delete Permanently</Text>}
                          </Pressable>
                        </View>
                      </View>
                    ) : actionProduct ? (
                      <>
                        <Pressable onPress={() => { const prod = actionProduct; setActionProduct(null); openEdit(prod); }} style={p$.modalAction}>
                          <Feather name="edit-2" size={15} color={TEXT} />
                          <Text style={p$.modalActionText}>Edit product & pricing</Text>
                        </Pressable>
                        <Pressable onPress={() => runWebProductAction(() => toggle(actionProduct, 'isFeatured', !actionProduct.isFeatured))} disabled={actionBusy} style={p$.modalAction}>
                          <Feather name="star" size={15} color={BLUE} />
                          <Text style={p$.modalActionText}>{actionProduct.isFeatured ? 'Remove featured' : 'Mark as featured'}</Text>
                        </Pressable>
                        <Pressable onPress={() => runWebProductAction(() => toggle(actionProduct, 'isSoldOut', !actionProduct.isSoldOut))} disabled={actionBusy} style={p$.modalAction}>
                          <Feather name="alert-triangle" size={15} color={AMBER} />
                          <Text style={p$.modalActionText}>{actionProduct.isSoldOut ? 'Mark back in stock' : 'Mark sold out'}</Text>
                        </Pressable>
                        <Pressable onPress={() => runWebProductAction(() => toggle(actionProduct, 'isAvailable', !actionProduct.isAvailable))} disabled={actionBusy} style={p$.modalAction}>
                          <Feather name="eye" size={15} color={MUTED} />
                          <Text style={p$.modalActionText}>{actionProduct.isAvailable ? 'Move to draft' : 'Make active'}</Text>
                        </Pressable>
                        <Pressable
                          onPress={() => (actionProduct.isActive ? setConfirmMode('archive') : runWebProductAction(() => handleRestore(actionProduct)))}
                          disabled={actionBusy}
                          style={[p$.modalAction, { backgroundColor: actionProduct.isActive ? '#FFF7ED' : '#ECFDF5' }]}
                        >
                          <Feather name={actionProduct.isActive ? 'archive' : 'rotate-ccw'} size={15} color={actionProduct.isActive ? AMBER : GREEN} />
                          <Text style={[p$.modalActionText, { color: actionProduct.isActive ? AMBER : GREEN }]}>
                            {actionProduct.isActive ? 'Archive product' : 'Restore product'}
                          </Text>
                        </Pressable>
                        <Pressable onPress={() => setConfirmMode('delete')} disabled={actionBusy} style={[p$.modalAction, { backgroundColor: '#FEF2F2' }]}>
                          <Feather name="trash-2" size={15} color="#DC2626" />
                          <Text style={[p$.modalActionText, { color: '#DC2626', fontWeight: '700' }]}>Delete permanently</Text>
                        </Pressable>
                      </>
                    ) : null}
                  </View>
                </View>
              </View>
            </Modal>
          )}
        </>
      )}
    </DirectorTabScreen>
  );
}

const p$ = StyleSheet.create({
  tabWrap: {
    paddingHorizontal: ADMIN_SPACING.lg,
    paddingBottom: ADMIN_SPACING.sm,
  },
  subTabWrap: {
    paddingHorizontal: ADMIN_SPACING.lg,
    paddingVertical: ADMIN_SPACING.sm,
    backgroundColor: ADMIN_COLORS.surface,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: ADMIN_COLORS.border,
  },
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 40,
  },
  countText: {
    fontSize: 12,
    fontWeight: '600',
    color: ADMIN_COLORS.inkMuted,
    marginBottom: ADMIN_SPACING.sm,
  },
  catChip: {
    height: 30,
    paddingHorizontal: 12,
    borderRadius: ADMIN_RADII.pill,
    backgroundColor: ADMIN_COLORS.surfaceSubtle,
    borderWidth: 1,
    borderColor: ADMIN_COLORS.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  catChipActive: {
    backgroundColor: ADMIN_COLORS.navy,
    borderColor: ADMIN_COLORS.navy,
  },
  catChipText: {
    fontSize: 12,
    fontWeight: '600',
    color: ADMIN_COLORS.inkSecondary,
  },
  catChipTextActive: {
    color: '#FFFFFF',
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: ADMIN_SPACING.lg,
    paddingVertical: 13,
    backgroundColor: ADMIN_COLORS.surface,
    gap: 8,
  },
  availRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: ADMIN_SPACING.lg,
    paddingVertical: 12,
    backgroundColor: ADMIN_COLORS.surface,
    gap: 10,
  },
  availControls: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  availPill: {
    height: 30,
    paddingHorizontal: 10,
    borderRadius: ADMIN_RADII.sm,
    backgroundColor: ADMIN_COLORS.surfaceMuted,
    borderWidth: 1,
    borderColor: ADMIN_COLORS.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  availPillDanger: {
    backgroundColor: ADMIN_COLORS.dangerBg,
    borderColor: ADMIN_COLORS.dangerBorder,
  },
  availPillBrand: {
    backgroundColor: ADMIN_COLORS.brandSoft,
    borderColor: ADMIN_COLORS.brandBorder,
  },
  availPillText: {
    fontSize: 11,
    fontWeight: '600',
    color: ADMIN_COLORS.inkSecondary,
  },
  rowBorder: {
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: ADMIN_COLORS.borderSubtle,
  },
  name: {
    fontSize: 15,
    fontWeight: '600',
    color: ADMIN_COLORS.ink,
    flexShrink: 1,
  },
  meta: {
    fontSize: 13,
    color: ADMIN_COLORS.inkMuted,
    fontWeight: '500',
  },
  webMoreBtn: {
    width: 32,
    height: 32,
    borderRadius: ADMIN_RADII.sm,
    backgroundColor: ADMIN_COLORS.surfaceMuted,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 4,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(15,23,42,0.45)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 20,
  },
  modalSheet: {
    width: '100%',
    maxWidth: 420,
    backgroundColor: CARD,
    borderRadius: ADMIN_RADII.lg,
    borderWidth: 1,
    borderColor: BORDER,
    overflow: 'hidden',
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 18,
    paddingVertical: 14,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: BORDER,
  },
  modalTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: TEXT,
    flex: 1,
  },
  modalError: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    padding: 10,
    borderRadius: 10,
    backgroundColor: '#FEF2F2',
    borderWidth: 1,
    borderColor: '#FCA5A5',
  },
  modalCancelBtn: {
    flex: 1,
    paddingVertical: 11,
    borderRadius: 10,
    backgroundColor: BG,
    borderWidth: 1,
    borderColor: BORDER,
    alignItems: 'center',
  },
  modalConfirmBtn: {
    flex: 1,
    paddingVertical: 11,
    borderRadius: 10,
    alignItems: 'center',
  },
  modalAction: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 12,
    borderRadius: 10,
    backgroundColor: BG,
  },
  modalActionText: {
    fontSize: 14,
    fontWeight: '600',
    color: TEXT,
  },
});
