import AsyncStorage from '@react-native-async-storage/async-storage';
import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import type { CartItem } from '@/types';
import { getProductCategory } from '@/lib/productPairings';
import { api, type ApiProduct } from '@/lib/api';
import { AppState } from 'react-native';
import { quoteAppSpecials } from '@workspace/api-client-react';
import { useAuth } from '@/context/AuthContext';

const CART_STORAGE_KEY = '@butterfield_cart';

// ── nano-id for unique cart line IDs ──────────────────────────────────────
let _counter = 0;
function cartLineId() { return `cli_${Date.now()}_${++_counter}`; }

interface CartContextValue {
  items: CartItem[];
  totalItems: number;
  totalPriceCents: number;
  /** Legacy: price in dollars (backwards compat) */
  totalPrice: number;
  addItemToCart: (item: Omit<CartItem, 'cartItemId' | 'optionsTotalCents' | 'unitPriceCents'>) => void;
  updateItemQuantity: (cartItemId: string, quantity: number) => void;
  removeCartItem: (cartItemId: string) => void;
  clearCart: () => void;
  /** True when cart was rehydrated from a previous session on this device */
  cartRestoredFromSession: boolean;
  dismissCartRestoredBanner: () => void;
  specialPriceMessage: string | null;
  acceptSpecialPriceChanges: () => void;
}

const CartContext = createContext<CartContextValue | null>(null);

export function CartProvider({ children }: { children: React.ReactNode }) {
  const [items, setItems]                             = useState<CartItem[]>([]);
  const [hydrated, setHydrated]                       = useState(false);
  const [cartRestoredFromSession, setCartRestoredFromSession] = useState(false);
  const isFirstWrite = useRef(true);
  const qc = useQueryClient();
  const { user } = useAuth();
  const [specialPriceMessage, setSpecialPriceMessage] = useState<string | null>(null);
  const pendingPrices = useRef<CartItem[] | null>(null);
  const currentItems = useRef(items);
  currentItems.current = items;
  // Revalidate restored/offline carts and on resume. Never silently increase a preview.
  useEffect(() => {
    if (!hydrated || user?.role !== 'customer') return;
    let disposed = false;
    const refresh = async () => {
      const basket = currentItems.current;
      if (!basket.length) { setSpecialPriceMessage(null); return; }
      try {
        const quote = await quoteAppSpecials({ items: basket as unknown as Record<string, unknown>[], storeId: '', orderType: 'pickup', paymentMethod: 'pay_at_pickup', previewOnly: true });
        if (disposed || currentItems.current !== basket) return;
        const updated = basket.map((item, n) => {
          const priced = quote.items[n] as { unitCents?: number; specialSnapshot?: CartItem['specialSnapshot'] };
          return { ...item, unitPriceCents: priced.unitCents ?? item.unitPriceCents, specialSnapshot: priced.specialSnapshot };
        });
        if (updated.some((i, n) => i.unitPriceCents > basket[n]!.unitPriceCents)) {
          pendingPrices.current = updated;
          const previous = basket.reduce((n, item) => n + item.unitPriceCents * item.quantity, 0);
          const revised = updated.reduce((n, item) => n + item.unitPriceCents * item.quantity, 0);
          setSpecialPriceMessage(`A special changed or ended. Merchandise was AUD ${(previous / 100).toFixed(2)}; the replacement total is AUD ${(revised / 100).toFixed(2)}. Review and accept before checkout.`);
        } else {
          pendingPrices.current = null;
          setSpecialPriceMessage(null);
          if (JSON.stringify(updated) !== JSON.stringify(basket)) setItems(updated);
        }
      } catch (error) {
        if (!disposed) {
          pendingPrices.current = null;
          setSpecialPriceMessage((error as Error).message || 'Connect to check current special prices before paying.');
        }
      }
    };
    void refresh();
    const interval = setInterval(refresh, 60_000);
    const subscription = AppState.addEventListener('change', state => {
      if (state === 'active') {
        qc.invalidateQueries({ queryKey: ['/api/specials'] });
        void refresh();
      }
    });
    return () => { disposed = true; clearInterval(interval); subscription.remove(); };
  }, [hydrated, user?.id, user?.role, items.map(i => `${i.cartItemId}:${i.quantity}`).join('|'), qc]);
  const acceptSpecialPriceChanges = useCallback(() => {
    if (pendingPrices.current) { setItems(pendingPrices.current); pendingPrices.current = null; setSpecialPriceMessage(null); }
  }, []);

  // ── Rehydrate from AsyncStorage on mount ──────────────────────────────
  useEffect(() => {
    let cancelled = false;

    async function hydrate() {
      const val = await AsyncStorage.getItem(CART_STORAGE_KEY).catch(() => null);
      if (!val || cancelled) return;

      let parsed: CartItem[];
      try {
        const raw = JSON.parse(val);
        if (!Array.isArray(raw) || raw.length === 0) return;
        parsed = raw as CartItem[];
      } catch {
        return;
      }

      // Normalise items that are missing a category field (e.g. from old cache entries)
      // by looking them up first in the React Query in-memory cache, then falling back
      // to a real API fetch so cold-start restores are also covered.
      const hasMissing = parsed.some(item => !item.category);
      if (hasMissing) {
        let productMap = new Map<string, ApiProduct>();

        // 1. Try the in-memory React Query cache (warm start)
        const cached = qc.getQueryData<ApiProduct[]>(['products']);
        if (cached && cached.length > 0) {
          productMap = new Map(cached.map(p => [p.id, p]));
        }

        // 2. If cache was cold, fetch from API so we always get a real category
        const stillMissing = parsed.some(item => !item.category && !productMap.has(item.productId));
        if (stillMissing) {
          try {
            const res = await api.products.list();
            const fetched = res?.data ?? [];
            productMap = new Map(fetched.map(p => [p.id, p]));
            // Populate RQ cache for other consumers
            if (fetched.length > 0) {
              qc.setQueryData(['products'], fetched);
            }
          } catch {
            // Network unavailable — proceed with partial map; categories stay missing
          }
        }

        parsed = parsed.map(item => {
          if (item.category) return item;
          const prod = productMap.get(item.productId);
          return prod ? { ...item, category: getProductCategory(prod) } : item;
        });
      }

      if (!cancelled) {
        setItems(parsed);
        setCartRestoredFromSession(true);
      }
    }

    hydrate().finally(() => {
      if (!cancelled) {
        setHydrated(true);
        isFirstWrite.current = false;
      }
    });

    return () => { cancelled = true; };
  }, []);

  // ── Persist to AsyncStorage on every items change (after hydration) ───
  useEffect(() => {
    if (!hydrated) return;
    if (isFirstWrite.current) { isFirstWrite.current = false; return; }
    if (items.length === 0) {
      AsyncStorage.removeItem(CART_STORAGE_KEY).catch(() => {});
    } else {
      AsyncStorage.setItem(CART_STORAGE_KEY, JSON.stringify(items)).catch(() => {});
    }
  }, [items, hydrated]);

  const addItemToCart = useCallback((raw: Omit<CartItem, 'cartItemId' | 'optionsTotalCents' | 'unitPriceCents'>) => {
    const optionsTotalCents = (raw.selectedOptions ?? []).reduce((s, o) => s + o.priceAdjustmentCents, 0);
    const unitPriceCents    = raw.basePriceCents + optionsTotalCents;

    // Two items with identical product + variant + options = merge quantity
    setItems(prev => {
      const match = prev.find(i =>
        i.productId === raw.productId &&
        i.variantId === raw.variantId &&
        JSON.stringify(i.special ?? null) === JSON.stringify(raw.special ?? null) &&
        JSON.stringify(i.selectedOptions) === JSON.stringify(raw.selectedOptions ?? [])
      );
      if (match) {
        return prev.map(i => i.cartItemId === match.cartItemId ? { ...i, quantity: i.quantity + raw.quantity } : i);
      }
      return [...prev, { ...raw, cartItemId: cartLineId(), optionsTotalCents, unitPriceCents }];
    });
  }, []);

  const updateItemQuantity = useCallback((cartItemId: string, quantity: number) => {
    const groupId = currentItems.current.find(i => i.cartItemId === cartItemId)?.special?.groupId;
    const matches = (i: CartItem) => groupId ? i.special?.groupId === groupId : i.cartItemId === cartItemId;
    if (quantity <= 0) {
      setItems(prev => prev.filter(i => !matches(i)));
    } else {
      setItems(prev => prev.map(i => matches(i) ? { ...i, quantity } : i));
    }
  }, []);

  const removeCartItem = useCallback((cartItemId: string) => {
    setItems(prev => {
      const groupId = prev.find(i => i.cartItemId === cartItemId)?.special?.groupId;
      return prev.filter(i => groupId ? i.special?.groupId !== groupId : i.cartItemId !== cartItemId);
    });
  }, []);

  const clearCart = useCallback(() => {
    setItems([]);
    pendingPrices.current = null;
    setSpecialPriceMessage(null);
    setCartRestoredFromSession(false);
    AsyncStorage.removeItem(CART_STORAGE_KEY).catch(() => {});
  }, []);

  const dismissCartRestoredBanner = useCallback(() => {
    setCartRestoredFromSession(false);
  }, []);

  const totalItems      = useMemo(() => items.reduce((s, i) => s + i.quantity, 0), [items]);
  const totalPriceCents = useMemo(() => items.reduce((s, i) => s + i.unitPriceCents * i.quantity, 0), [items]);
  const totalPrice      = useMemo(() => totalPriceCents / 100, [totalPriceCents]);

  const value = useMemo(() => ({
    items, totalItems, totalPriceCents, totalPrice,
    addItemToCart, updateItemQuantity, removeCartItem, clearCart,
    cartRestoredFromSession, dismissCartRestoredBanner,
    specialPriceMessage, acceptSpecialPriceChanges,
  }), [items, totalItems, totalPriceCents, totalPrice,
    addItemToCart, updateItemQuantity, removeCartItem, clearCart,
    cartRestoredFromSession, dismissCartRestoredBanner, specialPriceMessage, acceptSpecialPriceChanges]);

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}

export function useCart() {
  const ctx = useContext(CartContext);
  if (!ctx) throw new Error('useCart must be used within CartProvider');
  return ctx;
}
