import { Feather } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { router, useLocalSearchParams } from 'expo-router';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useFocusStatusBar } from '@/hooks/useScrollStatusBar';
import { useScrollToTopCompat as useScrollToTop } from '@/hooks/useScrollToTopCompat';
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  RefreshControl,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  TextInput,
  useWindowDimensions,
  View,
} from 'react-native';
import Reanimated, {
  cancelAnimation,
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';
import { useNavScrollHandler } from '@/hooks/useNavScroll';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRefreshControl } from '@/hooks/useRefreshControl';
import { useAdaptiveLayout } from '@/hooks/useAdaptiveLayout';
import { useCart } from '@/context/CartContext';
import { useInfiniteQuery, useQuery, useQueryClient } from '@tanstack/react-query';
import { api, type ApiProduct, type ProductCategory } from '@/lib/api';
import SharedProductTile, { PRODUCT_IMAGES } from '@/components/ProductTile';
import OfflineBanner from '@/components/OfflineBanner';
import { setSelectedProduct } from '@/lib/selectedProduct';
import { MenuShimmerGrid } from '@/components/customer/MenuShimmerGrid';
import { DietaryTagFilter } from '@/components/customer/DietaryTagFilter';
import { CategoryFilterBar } from '@/components/customer/CategoryFilterBar';
import { AppSpecials } from '@/components/customer/AppSpecials';
import BuildABoxBanner from '@/components/BuildABox/BuildABoxBanner';
import { getProductCategory } from '@/lib/productPairings';

const BLUE   = '#40C0F2';
const CHERRY = '#D20001';

const CAT_ICON_MAP: Record<string, string> = {
  coffee: 'coffee', matcha: 'mc:leaf', tea: 'mc:cup-water', cookies: 'mc:cookie-outline',
  'cold-drinks': 'mc:snowflake', 'soft-serve': 'mc:ice-cream', specials: 'zap', seasonal: 'sun',
  merch: 'tag', boxes: 'svg:box', desserts: 'mc:cake-variant-outline', sandwiches: 'layers',
  pastries: 'mc:croissant', drinks: 'droplet', bundles: 'gift', milkshakes: 'svg:milkshake',
  fusions: 'svg:fusion', 'iced-drinks': 'svg:iced-drink', 'cookie-frappes': 'svg:frappe',
};
const DIETARY_ICONS: Record<string, string> = {
  Vegan: '🌱', Vegetarian: '🥦', 'Gluten-Free': '🌾', 'Dairy-Free': '🥛', 'Nut-Free': '🥜',
};
function toCategoryImageUrl(url: string | null | undefined): string | null {
  if (!url) return null;
  if (url.startsWith('http')) return url;
  return process.env.EXPO_PUBLIC_DOMAIN ? `https://${process.env.EXPO_PUBLIC_DOMAIN}${url}` : null;
}
function parseArr(val: any): string[] {
  if (Array.isArray(val)) return val;
  if (typeof val === 'string' && val) {
    try { const r = JSON.parse(val); if (Array.isArray(r)) return r; } catch {}
    return val.split(',').map((s: string) => s.trim()).filter(Boolean);
  }
  return [];
}

const PAGE_SIZE = 24;
const SEARCH_DEBOUNCE_MS = 350;

function useDebouncedValue<T>(value: T, delayMs: number): T {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const id = setTimeout(() => setDebounced(value), delayMs);
    return () => clearTimeout(id);
  }, [value, delayMs]);
  return debounced;
}



export default function MenuScreen() {
  const layout = useAdaptiveLayout();
  const insets = layout.safeInsets;
  useFocusStatusBar('dark-content');
  const { addItemToCart } = useCart();
  const params = useLocalSearchParams<{ category?: string }>();
  const [search, setSearch]                   = useState('');
  const [activeCategory, setActiveCategory]   = useState(params.category ?? 'all');
  const [selectedDietaryTags, setSelectedDietaryTags] = useState<string[]>([]);

  const { width, height } = layout;
  const isTablet    = layout.isExpanded;
  const isLandscape = isTablet && width > height;
  const hPad        = Math.max(isTablet ? (isLandscape ? 28 : 24) : 16, insets.left, insets.right);
  const tileGap     = isTablet ? 14 : 12;
  const numColumns  = isLandscape ? 4 : isTablet ? 3 : layout.getGridColumns(160, 2, tileGap, hPad);
  const qc          = useQueryClient();

  useEffect(() => {
    if (params.category) { setActiveCategory(params.category); setSelectedDietaryTags([]); }
  }, [params.category]);

  const debouncedSearch = useDebouncedValue(search, SEARCH_DEBOUNCE_MS);

  const {
    data,
    isLoading,
    isRefetching,
    refetch,
    fetchNextPage,
    hasNextPage,
    isFetchingNextPage,
  } = useInfiniteQuery({
    queryKey: ['products', 'menu', activeCategory, debouncedSearch, selectedDietaryTags.slice().sort().join(',')],
    queryFn: ({ pageParam }) => api.products.list({
      category:    activeCategory === 'all' ? undefined : activeCategory,
      search:      debouncedSearch || undefined,
      dietaryTags: selectedDietaryTags.length > 0 ? selectedDietaryTags : undefined,
      limit:       PAGE_SIZE,
      offset:      pageParam,
    }),
    initialPageParam: 0,
    getNextPageParam: (lastPage) => (lastPage.hasMore ? (lastPage.nextOffset ?? undefined) : undefined),
    staleTime: 5 * 60 * 1000,
    retry: 2,
  });
  const { refreshing, onRefresh }    = useRefreshControl(refetch);
  const { data: categoriesData }     = useQuery({ queryKey: ['categories'], queryFn: () => api.products.categories(), staleTime: 5 * 60 * 1000 });

  const categories = useMemo(() => {
    const backendCats: ProductCategory[] = categoriesData?.data ?? [];
    const items = backendCats
      .filter(c => c.slug !== 'boxes' && c.slug !== 'bundles')
      .map(c => ({
        id: c.slug, label: c.name,
        icon: (CAT_ICON_MAP[c.slug] ?? 'tag') as string,
        imageUrl: toCategoryImageUrl(c.imageUrl),
        color: c.color ?? null,
      }));
    return [...items, { id: 'all', label: 'All', icon: 'grid' as string, imageUrl: null, color: null }];
  }, [categoriesData]);

  useEffect(() => {
    if (!params.category && categories.length > 1) {
      setActiveCategory(categories[0].id);
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [categories]);

  const listRef = useRef(null);
  useScrollToTop(listRef);
  const scrollHandler = useNavScrollHandler();

  const shimmerProgress = useSharedValue(0);
  const contentOpacity  = useSharedValue(isLoading ? 0 : 1);
  useEffect(() => {
    if (isLoading) {
      contentOpacity.value = 0;
      shimmerProgress.value = withRepeat(withTiming(1, { duration: 900, easing: Easing.inOut(Easing.sin) }), -1, true);
    } else {
      cancelAnimation(shimmerProgress);
      contentOpacity.value = withTiming(1, { duration: 350, easing: Easing.out(Easing.quad) });
    }
  }, [isLoading]);
  const contentAnimStyle = useAnimatedStyle(() => ({ opacity: contentOpacity.value }));

  // Server already applies category/search/dietaryTags filtering + pagination;
  // we just flatten the loaded pages here.
  const products = useMemo(() => data?.pages.flatMap(page => page.data) ?? [], [data]);
  const total = data?.pages[0]?.total ?? products.length;

  // Build a set of slugs that are visible to customers. When no categories
  // have loaded yet (null) we skip the filter so nothing disappears on first load.
  const visibleSlugs = useMemo<Set<string> | null>(() => {
    const backendCats: ProductCategory[] = categoriesData?.data ?? [];
    if (!categoriesData || backendCats.length === 0) return null;
    return new Set(backendCats.map(c => c.slug));
  }, [categoriesData]);

  // Only a client-side safety net for categories the director has hidden
  // since the page was fetched — the heavy category/search/dietary filtering
  // itself now happens server-side.
  const filtered = useMemo(() => products.filter(p => {
    const cat = p.metadata?.category as string | undefined;
    if (visibleSlugs && cat && !visibleSlugs.has(cat)) return false;
    return true;
  }), [products, visibleSlugs]);

  // Available dietary chips are derived from the currently loaded page(s) for
  // this category/search — good enough for chip visibility without requiring
  // a separate full-catalog fetch (facet pre-aggregation is out of scope).
  const availableChips = useMemo(() => {
    const tagSet = new Set<string>();
    for (const p of filtered) {
      const tags = p.dietaryTags ?? parseArr(p.metadata?.dietaryTags);
      for (const t of tags) if (t) tagSet.add(t);
    }
    for (const t of selectedDietaryTags) tagSet.add(t);
    return Object.keys(DIETARY_ICONS).filter(k => tagSet.has(k));
  }, [filtered, selectedDietaryTags]);

  const catalogHasDietaryTags = useMemo(
    () => filtered.some(p => (p.dietaryTags ?? parseArr(p.metadata?.dietaryTags)).length > 0) || selectedDietaryTags.length > 0,
    [filtered, selectedDietaryTags],
  );

  const handleEndReached = () => {
    if (hasNextPage && !isFetchingNextPage) fetchNextPage();
  };

  const toggleDietaryTag = (tag: string) => {
    setSelectedDietaryTags(prev => prev.includes(tag) ? prev.filter(t => t !== tag) : [...prev, tag]);
  };
  const handleTilePress = (p: ApiProduct) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    qc.prefetchQuery({ queryKey: ['product-detail-route', p.id], queryFn: () => api.products.get(p.id), staleTime: 60_000 });
    setSelectedProduct(p);
    router.push({ pathname: '/product', params: { id: p.id } } as any);
  };
  const handleAddToCart = (p: ApiProduct) => {
    const raw = p as any;
    addItemToCart({
      productId: p.id, productName: p.name,
      variantId: undefined, variantName: undefined,
      basePriceCents: raw.priceCents ?? p.prices?.[0]?.unit_amount ?? 0,
      selectedOptions: [], quantity: 1,
      imageUrl: p.images?.[0] ?? PRODUCT_IMAGES[p.name],
      category: getProductCategory(p),
    });
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
  };

  return (
    <View style={s.root}>
      <StatusBar barStyle="dark-content" translucent backgroundColor="transparent" />
      <OfflineBanner />

      {/* ── Header ── */}
      <View style={[s.header, { paddingTop: insets.top + 16, paddingHorizontal: hPad }]}>
        <View style={s.headerTop}>
          <Text style={[s.headerTitle, { fontWeight: '700', fontSize: isTablet ? 36 : 32 }]}>Menu</Text>
        </View>

        {/* Search */}
        <View style={[s.searchBar, isTablet && { height: 50, borderRadius: 18 }]}>
          <Feather name="search" size={16} color="#8E8E93" />
          <TextInput
            style={[s.searchInput, { fontWeight: '400', fontSize: isTablet ? 16 : 15 }]}
            placeholder="Search cookies, coffee…"
            placeholderTextColor="#8E8E93"
            value={search}
            onChangeText={setSearch}
          />
          {search ? <Pressable onPress={() => setSearch('')}><Feather name="x" size={16} color="#8E8E93" /></Pressable> : null}
        </View>

        {/* Category carousel */}
        <CategoryFilterBar
          categories={categories}
          activeCategory={activeCategory}
          onCategoryChange={(id) => {
            setActiveCategory(id);
            setSearch('');
            setSelectedDietaryTags([]);
          }}
          isTablet={isTablet}
        />

        {/* Dietary filter chips */}
        {catalogHasDietaryTags && availableChips.length > 0 && (
          <DietaryTagFilter chips={availableChips} selectedTags={selectedDietaryTags} onToggle={toggleDietaryTag} hPad={0} />
        )}
      </View>

      {isLoading ? (
        <MenuShimmerGrid shimmerProgress={shimmerProgress} numColumns={numColumns} hPad={hPad} tileGap={tileGap} />
      ) : (
        <Reanimated.View style={[{ flex: 1 }, contentAnimStyle]}>
          <Reanimated.FlatList
            ref={listRef}
            key={numColumns}
            data={filtered}
            keyExtractor={p => p.id}
            numColumns={numColumns}
            columnWrapperStyle={numColumns > 1 ? { gap: tileGap } : undefined}
            contentContainerStyle={{ paddingHorizontal: hPad, paddingTop: hPad, gap: tileGap, paddingBottom: insets.bottom + 110 }}
            showsVerticalScrollIndicator={false}
            scrollEventThrottle={16}
            onScroll={scrollHandler}
            onEndReached={handleEndReached}
            onEndReachedThreshold={0.5}
            refreshControl={<RefreshControl refreshing={refreshing && !isRefetching} onRefresh={onRefresh} tintColor={BLUE} />}
            ListHeaderComponent={
              <>
                <AppSpecials />
                {activeCategory === 'cookies' && <BuildABoxBanner />}
                <Text style={[s.count, { fontWeight: '400' }]}>
                  {total} item{total !== 1 ? 's' : ''}
                  {activeCategory !== 'all' ? ` · ${categories.find((c: any) => c.id === activeCategory)?.label ?? activeCategory}` : ''}
                  {selectedDietaryTags.length > 0 ? ` · ${selectedDietaryTags.join(', ')}` : ''}
                </Text>
              </>
            }
            ListEmptyComponent={
              <View style={{ alignItems: 'center', marginTop: 60, gap: 10 }}>
                <Feather name={selectedDietaryTags.length > 0 ? 'filter' : 'search'} size={36} color="#8E8E93" />
                <Text style={{ color: '#1C1C1E', fontWeight: '600', fontSize: 15, textAlign: 'center' }}>
                  {selectedDietaryTags.length > 0
                    ? `No ${activeCategory !== 'all' ? (categories.find((c: any) => c.id === activeCategory)?.label ?? activeCategory) + ' ' : ''}items match your filters`
                    : 'No items found'}
                </Text>
                {selectedDietaryTags.length > 0 && (
                  <Pressable onPress={() => { setSelectedDietaryTags([]); Haptics.selectionAsync(); }} style={s.clearFiltersBtn}>
                    <Text style={[s.clearFiltersText, { fontWeight: '600' }]}>Clear filters</Text>
                  </Pressable>
                )}
              </View>
            }
            ListFooterComponent={
              isFetchingNextPage
                ? <ActivityIndicator style={{ marginVertical: 20 }} color={BLUE} />
                : null
            }
            renderItem={({ item: p }) => (
              <View style={{ width: Math.floor((width - 2 * hPad - (numColumns - 1) * tileGap) / numColumns) }}>
                <SharedProductTile product={p} onPress={() => handleTilePress(p)} onAddToCart={() => handleAddToCart(p)} />
              </View>
            )}
          />
        </Reanimated.View>
      )}
    </View>
  );
}

const s = StyleSheet.create({
  root:   { flex: 1, backgroundColor: '#fff' },
  header: {
    paddingBottom: 16, gap: 14, backgroundColor: '#fff',
    borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: '#E5E5EA',
    shadowColor: '#000', shadowOffset: { width: 0, height: 1 }, shadowOpacity: 0.04, shadowRadius: 6, elevation: 2, zIndex: 10,
  },
  headerTop: { flexDirection: 'row', alignItems: 'center' },
  headerTitle: { color: '#1C1C1E' },
  // Search
  searchBar:   { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 14, height: 44, backgroundColor: '#F2F2F7', borderRadius: 16 },
  searchInput: { flex: 1, color: '#1C1C1E' },
  // Count row
  count: { color: '#8E8E93', fontSize: 13, marginBottom: 4 },
  // Clear filters button
  clearFiltersBtn:  { paddingHorizontal: 20, paddingVertical: 9, borderRadius: 20, backgroundColor: '#EBF7FD', borderWidth: 1.5, borderColor: '#40C0F2' },
  clearFiltersText: { color: '#0D8FC4', fontSize: 14 },
});
