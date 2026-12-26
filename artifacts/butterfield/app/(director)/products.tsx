import { Feather } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import React, { useEffect, useState, useMemo, useRef } from 'react';
import { useLocalSearchParams } from 'expo-router';
import {
  ActivityIndicator, Alert, Modal,
  FlatList, Platform, Pressable, RefreshControl, StyleSheet,
  Text, View,
} from 'react-native';
import { useRefreshControl } from '@/hooks/useRefreshControl';
import { DirectorTabScreen } from '@/components/DirectorTabScreen';
import { keepPreviousData, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { OptionsTab, ProductModal, CatalogTab } from '@/components/director';
import { DirectorEmptyState } from '@/components/DirectorEmptyState';
import { Card, Chips, HeaderButton, Loading, Row, SearchBox, Tabs } from '@/components/director/kit';
import * as Theme from '@/components/director/kit/theme';

// ─── Data constants ────────────────────────────────────────────────────────────
const STATUS_OPTIONS = ['All','Active','Draft','Archived'] as const;
type StatusOption = typeof STATUS_OPTIONS[number];

// ─── Main Screen ──────────────────────────────────────────────────────────────
export default function DirectorProductsScreen() {
  const qc = useQueryClient();
  const { tab } = useLocalSearchParams<{ tab?: string }>();
  const requestedTab: 'products' | 'catalog' | 'options' =
    tab === 'catalog' || tab === 'options' ? tab : 'products';
  const [activeTab, setActiveTab] = useState<'products' | 'catalog' | 'options'>(requestedTab);
  const [statusFilter, setStatusFilter] = useState<StatusOption>('All');
  const [catFilter, setCatFilter] = useState('all');
  const [sortBy] = useState('Name A → Z');
  const [search, setSearch] = useState('');
  const [searchOpen, setSearchOpen] = useState(false);
  const [modalOpen, setModalOpen] = useState(false);
  const [editTarget, setEditTarget] = useState<any>(null);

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

  const products = useMemo(() => {
    let list = [...all];
    if (statusFilter === 'Active')   list = list.filter(p => p.isActive && (p.isAvailable ?? true));
    else if (statusFilter === 'Draft')    list = list.filter(p => p.isActive && !(p.isAvailable ?? true));
    else if (statusFilter === 'Archived') list = list.filter(p => !p.isActive);
    if (catFilter !== 'all') list = list.filter(p => (p.category ?? '') === catFilter);
    if (search.trim()) {
      const q = search.toLowerCase();
      list = list.filter(p => p.name.toLowerCase().includes(q) || (p.sku ?? '').toLowerCase().includes(q) || (p.category ?? '').toLowerCase().includes(q));
    }
    if (sortBy === 'Name A → Z')         list.sort((a, b) => a.name.localeCompare(b.name));
    else if (sortBy === 'Name Z → A')    list.sort((a, b) => b.name.localeCompare(a.name));
    else if (sortBy === 'Price: Low → High')  list.sort((a, b) => (a.priceCents ?? 0) - (b.priceCents ?? 0));
    else if (sortBy === 'Price: High → Low')  list.sort((a, b) => (b.priceCents ?? 0) - (a.priceCents ?? 0));
    else if (sortBy === 'Newest First')  list.sort((a, b) => new Date(b.createdAt ?? 0).getTime() - new Date(a.createdAt ?? 0).getTime());
    return list;
  }, [all, statusFilter, catFilter, sortBy, search]);

  const toggle = async (product: any, field: string, value: boolean) => {
    Haptics.selectionAsync();
    try {
      await api.director.updateProduct(product.id, { [field]: value });
      await qc.invalidateQueries({ queryKey: ['director-products'] });
    } catch (e: any) { Alert.alert('Error', e.message); }
  };
  const handleArchive = (product: any) => {
    Alert.alert('Archive Product', `Archive "${product.name}"? It will be hidden from all views.`, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Archive', style: 'destructive', onPress: async () => {
        try { await api.director.archiveProduct(product.id); await qc.invalidateQueries({ queryKey: ['director-products'] }); }
        catch (e: any) { Alert.alert('Error', e.message); }
      }},
    ]);
  };
  const handleDeletePermanent = (product: any) => {
    Alert.alert(
      'Delete permanently?',
      `This will completely remove "${product.name}" from the system. This cannot be undone.\n\nIf the product appears in any past orders it cannot be deleted — archive it instead.`,
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Yes, delete permanently', style: 'destructive', onPress: () => {
          Alert.alert('Are you sure?', `"${product.name}" will be permanently deleted.`, [
            { text: 'Cancel', style: 'cancel' },
            { text: 'Delete', style: 'destructive', onPress: async () => {
              try {
                Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
                await api.director.deleteProductPermanent(product.id);
                await qc.invalidateQueries({ queryKey: ['director-products'] });
              } catch (e: any) { Alert.alert('Cannot delete', e.message ?? 'Delete failed. Please try again.'); }
            }},
          ]);
        }},
      ],
    );
  };
  const handleRestore = async (product: any) => {
    Haptics.selectionAsync();
    try {
      await api.director.updateProduct(product.id, { isActive: true, isAvailable: true });
      await qc.invalidateQueries({ queryKey: ['director-products'] });
    } catch (e: any) { Alert.alert('Error', e.message); }
  };
  const handleSave = async (data: any) => {
    try {
      if (editTarget) { await api.director.updateProduct(editTarget.id, data); }
      else            { await api.director.createProduct(data); }
      await Promise.all([
        qc.invalidateQueries({ queryKey: ['director-products'] }),
        qc.invalidateQueries({ queryKey: ['director-categories'] }),
      ]);
      setModalOpen(false);
      setEditTarget(null);
    } catch (e: any) { Alert.alert('Error', e.message); throw e; }
  };
  const openEdit = (product: any) => { setEditTarget(product); setModalOpen(true); };
  const openAdd  = () => { setEditTarget(null); setModalOpen(true); };

  useEffect(() => {
    setActiveTab((prev) => (prev === requestedTab ? prev : requestedTab));
  }, [requestedTab]);
  useEffect(() => {
    if (search.trim()) setSearchOpen(true);
  }, [search]);

  const [actionProduct, setActionProduct] = useState<any>(null);
  const [confirmMode, setConfirmMode] = useState<'archive' | 'delete' | null>(null);
  const [actionBusy, setActionBusy] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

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
      { text: product.isActive ? 'Archive' : 'Restore', style: (product.isActive ? 'destructive' : 'default') as any, onPress: () => product.isActive ? handleArchive(product) : handleRestore(product) },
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

  const TAB_ITEMS = [
    { key: 'products' as const, label: 'Products'   },
    { key: 'catalog'  as const, label: 'Categories' },
    { key: 'options'  as const, label: 'Options'    },
  ] as const;

  return (
    <DirectorTabScreen
      title="Products"
      subtitle={activeTab === 'products' ? `${all.length} products` : activeTab === 'catalog' ? 'Menu order and visibility' : 'Option groups'}
      headerRight={
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <HeaderButton icon="search" label={searchOpen ? 'Close product search' : 'Search products'}
            onPress={() => { setSearchOpen(prev => !prev); Haptics.selectionAsync(); }} />
          {activeTab === 'products' && (
            <HeaderButton icon="plus" label="Add product" onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium); openAdd(); }} />
          )}
        </View>
      }
      headerBottom={
        <View style={{ paddingHorizontal: 18, paddingBottom: 8 }}>
          <Tabs items={TAB_ITEMS} value={activeTab} onChange={setActiveTab} />
        </View>
      }
    >

      {/* ── Catalog / Options tabs ─────────────────────────────────────────── */}
      {activeTab === 'catalog' && <CatalogTab />}
      {activeTab === 'options'  && <OptionsTab />}

      {/* ── Products tab ──────────────────────────────────────────────────── */}
      {activeTab === 'products' && (
        <>
          {/* Search bar */}
          {(searchOpen || search.trim().length > 0) && (
            <SearchBox
              value={search}
              onChangeText={value => { setSearch(value); if (!value) setSearchOpen(false); }}
              placeholder="Search products, SKU, category…"
            />
          )}

          {/* Filter pills — black/white iOS style */}
          <View style={{ paddingHorizontal: 18, paddingVertical: 10, gap: 8 }}>
            <Chips
              items={[
                ...STATUS_OPTIONS.map(value => ({ key: `status:${value}`, label: value })),
                ...dbCategories.map((category: any) => ({ key: `category:${category.slug}`, label: category.name })),
              ]}
              value={catFilter === 'all' ? `status:${statusFilter}` : `category:${catFilter}`}
              onChange={key => {
                if (key.startsWith('status:')) {
                  setStatusFilter(key.slice(7) as StatusOption);
                  setCatFilter('all');
                } else {
                  setCatFilter(key.slice(9));
                  setStatusFilter('All');
                }
                Haptics.selectionAsync();
              }}
            />
          </View>

          {/* Product list — grouped white card */}
          {isLoading ? (
            <Loading />
          ) : (
            <FlatList
              data={products}
              keyExtractor={product => product.id}
              style={{ flex: 1 }}
              contentContainerStyle={{ paddingHorizontal: 16, paddingTop: 4, paddingBottom: 170, gap: 8 }}
              refreshControl={<RefreshControl refreshing={productsRefreshing} onRefresh={onRefreshProducts} tintColor={Theme.BLUE} />}
              ListHeaderComponent={
                <Text style={{ fontSize: 13, color: Theme.MUTED, fontWeight: '400', marginBottom: 10 }}>
                  {products.length} product{products.length !== 1 ? 's' : ''}
                </Text>
              }
              ListEmptyComponent={
                <DirectorEmptyState
                  icon="package"
                  title={`No products${statusFilter !== 'All' ? ` in "${statusFilter}"` : catFilter !== 'all' ? ` in "${dbCategories.find((c: any) => c.slug === catFilter)?.name ?? catFilter}"` : ''}`}
                  description="Tap + New to add a product"
                  action={{ label: 'Add first product', onPress: openAdd }}
                />
              }
              renderItem={({ item: p }) => {
                const priceFmt = `$${((p.priceCents ?? 0) / 100).toFixed(2)}`;
                const isAvail = p.isActive && (p.isAvailable ?? true) && !p.isSoldOut;
                return (
                  <Card style={{ padding: 0, overflow: 'hidden' }}>
                    <Row
                      title={p.name}
                      subtitle={`${p.category ?? 'Uncategorised'} · ${!p.isActive ? 'archived' : p.isSoldOut ? 'sold out' : isAvail ? 'available' : 'draft'}`}
                      value={priceFmt}
                      badge={p.isFeatured ? { label: 'Featured', tone: 'blue' } : p.isNew ? { label: 'New', tone: 'amber' } : p.isSoldOut ? { label: 'Sold out', tone: 'red' } : undefined}
                      icon="package"
                      tone={p.isSoldOut ? 'red' : 'blue'}
                      onPress={() => { Haptics.selectionAsync(); openEdit(p); }}
                      onLongPress={() => openProductActions(p)}
                      toggle={{
                        value: isAvail,
                        onChange: val => toggle(p, 'isAvailable', val),
                        disabled: !p.isActive,
                      }}
                      right={Platform.OS === 'web' ? (
                        <Pressable
                          onPress={(e: any) => { e?.stopPropagation?.(); openProductActions(p); }}
                          hitSlop={8}
                          accessibilityLabel={`More actions for ${p.name}`}
                          style={{ padding: 8 }}
                        >
                          <Feather name="more-horizontal" size={18} color={Theme.MUTED} />
                        </Pressable>
                      ) : null}
                    />
                  </Card>
                );
              }}
            />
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
              <View style={{ flex: 1, backgroundColor: Theme.NAVY_SOFT, alignItems: 'center', justifyContent: 'center', padding: 20 }}>
                <View style={{ width: '100%', maxWidth: 420, backgroundColor: Theme.CARD, borderRadius: 18, borderWidth: 1, borderColor: Theme.BORDER, overflow: 'hidden' }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 18, paddingVertical: 14, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: Theme.BORDER }}>
                    <Text style={{ fontSize: 16, fontWeight: '700', color: Theme.TEXT, flex: 1 }} numberOfLines={1}>
                      {actionProduct?.name}
                    </Text>
                    <Pressable onPress={() => { if (!actionBusy) { setActionProduct(null); setConfirmMode(null); } }} style={{ padding: 4 }}>
                      <Feather name="x" size={18} color={Theme.MUTED} />
                    </Pressable>
                  </View>

                  <View style={{ padding: 16, gap: 8 }}>
                    {!!(actionError) && (
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, padding: 10, borderRadius: 10, backgroundColor: Theme.RED_SOFT, borderWidth: 1, borderColor: Theme.RED }}>
                          <Feather name="alert-circle" size={15} color={Theme.RED} />
                          <Text style={{ fontSize: 13, color: Theme.RED, flex: 1 }}>{actionError}</Text>
                      </View>
                    )}

                    {confirmMode === 'archive' ? (
                      <View style={{ gap: 12 }}>
                        <Text style={{ fontSize: 14, color: Theme.TEXT, lineHeight: 20 }}>
                          Archive "{actionProduct?.name}"? It will be hidden from all customer and POS menus while keeping order history intact.
                        </Text>
                        <View style={{ flexDirection: 'row', gap: 10 }}>
                          <Pressable onPress={() => setConfirmMode(null)} disabled={actionBusy}
                            style={{ flex: 1, paddingVertical: 11, borderRadius: 10, backgroundColor: Theme.BG, borderWidth: 1, borderColor: Theme.BORDER, alignItems: 'center' }}>
                            <Text style={{ fontSize: 14, fontWeight: '600', color: Theme.TEXT }}>Cancel</Text>
                          </Pressable>
                          <Pressable
                            onPress={() => runWebProductAction(async () => {
                              await api.director.archiveProduct(actionProduct.id);
                              await qc.invalidateQueries({ queryKey: ['director-products'] });
                            })}
                            disabled={actionBusy}
                            style={{ flex: 1, paddingVertical: 11, borderRadius: 10, backgroundColor: Theme.AMBER, alignItems: 'center', opacity: actionBusy ? 0.6 : 1 }}
                          >
                            {actionBusy ? <ActivityIndicator size="small" color={Theme.CARD} /> : <Text style={{ fontSize: 14, fontWeight: '700', color: Theme.CARD }}>Archive Product</Text>}
                          </Pressable>
                        </View>
                      </View>
                    ) : confirmMode === 'delete' ? (
                      <View style={{ gap: 12 }}>
                        <Text style={{ fontSize: 14, color: Theme.TEXT, lineHeight: 20 }}>
                          Permanently delete "{actionProduct?.name}"? This cannot be undone. If it appears in past orders, archive it instead.
                        </Text>
                        <View style={{ flexDirection: 'row', gap: 10 }}>
                          <Pressable onPress={() => setConfirmMode(null)} disabled={actionBusy}
                            style={{ flex: 1, paddingVertical: 11, borderRadius: 10, backgroundColor: Theme.BG, borderWidth: 1, borderColor: Theme.BORDER, alignItems: 'center' }}>
                            <Text style={{ fontSize: 14, fontWeight: '600', color: Theme.TEXT }}>Cancel</Text>
                          </Pressable>
                          <Pressable
                            onPress={() => runWebProductAction(async () => {
                              await api.director.deleteProductPermanent(actionProduct.id);
                              await qc.invalidateQueries({ queryKey: ['director-products'] });
                            })}
                            disabled={actionBusy}
                            style={{ flex: 1, paddingVertical: 11, borderRadius: 10, backgroundColor: Theme.RED, alignItems: 'center', opacity: actionBusy ? 0.6 : 1 }}
                          >
                            {actionBusy ? <ActivityIndicator size="small" color={Theme.CARD} /> : <Text style={{ fontSize: 14, fontWeight: '700', color: Theme.CARD }}>Delete Permanently</Text>}
                          </Pressable>
                        </View>
                      </View>
                    ) : actionProduct ? (
                      <>
                        <Pressable onPress={() => { const p = actionProduct; setActionProduct(null); openEdit(p); }}
                          style={{ flexDirection: 'row', alignItems: 'center', gap: 10, padding: 12, borderRadius: 10, backgroundColor: Theme.BG }}>
                          <Feather name="edit-2" size={15} color={Theme.TEXT} />
                          <Text style={{ fontSize: 14, fontWeight: '600', color: Theme.TEXT }}>Edit product & pricing</Text>
                        </Pressable>
                        <Pressable onPress={() => runWebProductAction(() => toggle(actionProduct, 'isFeatured', !actionProduct.isFeatured))} disabled={actionBusy}
                          style={{ flexDirection: 'row', alignItems: 'center', gap: 10, padding: 12, borderRadius: 10, backgroundColor: Theme.BG }}>
                          <Feather name="star" size={15} color={Theme.BLUE} />
                          <Text style={{ fontSize: 14, fontWeight: '600', color: Theme.TEXT }}>{actionProduct.isFeatured ? 'Remove featured' : 'Mark as featured'}</Text>
                        </Pressable>
                        <Pressable onPress={() => runWebProductAction(() => toggle(actionProduct, 'isSoldOut', !actionProduct.isSoldOut))} disabled={actionBusy}
                          style={{ flexDirection: 'row', alignItems: 'center', gap: 10, padding: 12, borderRadius: 10, backgroundColor: Theme.BG }}>
                          <Feather name="alert-triangle" size={15} color={Theme.AMBER} />
                          <Text style={{ fontSize: 14, fontWeight: '600', color: Theme.TEXT }}>{actionProduct.isSoldOut ? 'Mark back in stock' : 'Mark sold out'}</Text>
                        </Pressable>
                        <Pressable onPress={() => runWebProductAction(() => toggle(actionProduct, 'isAvailable', !actionProduct.isAvailable))} disabled={actionBusy}
                          style={{ flexDirection: 'row', alignItems: 'center', gap: 10, padding: 12, borderRadius: 10, backgroundColor: Theme.BG }}>
                          <Feather name="eye" size={15} color={Theme.MUTED} />
                          <Text style={{ fontSize: 14, fontWeight: '600', color: Theme.TEXT }}>{actionProduct.isAvailable ? 'Move to draft' : 'Make active'}</Text>
                        </Pressable>
                        <Pressable
                          onPress={() => actionProduct.isActive ? setConfirmMode('archive') : runWebProductAction(() => handleRestore(actionProduct))}
                          disabled={actionBusy}
                          style={{ flexDirection: 'row', alignItems: 'center', gap: 10, padding: 12, borderRadius: 10, backgroundColor: actionProduct.isActive ? Theme.AMBER_SOFT : Theme.GREEN_SOFT }}
                        >
                          <Feather name={actionProduct.isActive ? 'archive' : 'rotate-ccw'} size={15} color={actionProduct.isActive ? Theme.AMBER : Theme.GREEN} />
                          <Text style={{ fontSize: 14, fontWeight: '600', color: actionProduct.isActive ? Theme.AMBER : Theme.GREEN }}>
                            {actionProduct.isActive ? 'Archive product' : 'Restore product'}
                          </Text>
                        </Pressable>
                        <Pressable onPress={() => setConfirmMode('delete')} disabled={actionBusy}
                          style={{ flexDirection: 'row', alignItems: 'center', gap: 10, padding: 12, borderRadius: 10, backgroundColor: Theme.RED_SOFT }}>
                          <Feather name="trash-2" size={15} color={Theme.RED} />
                          <Text style={{ fontSize: 14, fontWeight: '700', color: Theme.RED }}>Delete permanently</Text>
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
