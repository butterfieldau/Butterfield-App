import { useRef, useEffect, useState } from 'react';
import { Alert, Platform, AppState } from 'react-native';
import { quoteAppSpecials } from '@workspace/api-client-react';
import { api } from '@/lib/api';
import { useCart } from '@/context/CartContext';
import AsyncStorage from '@react-native-async-storage/async-storage';

export interface SpecialCheckoutContext {
  storeId?: string;
  scheduledFor?: string;
  deliveryAddress?: string;
  deliveryPostcode?: string;
  deliveryState?: string;
}
export async function approveSpecialTotal(message: string) {
  if (Platform.OS === 'web') return window.confirm(message);
  return new Promise<boolean>(resolve => Alert.alert('Review in-app special total', message, [
    { text: 'Cancel', style: 'cancel', onPress: () => resolve(false) },
    { text: 'Accept total', onPress: () => resolve(true) },
  ], { cancelable: false }));
}
/** Every payment path obtains the same server quote; no client price becomes authority. */
export function useSpecialCheckout(context: SpecialCheckoutContext) {
  const { items: currentCart } = useCart();
  const agreementId = useRef<string | undefined>(undefined);
  const lastApproved = useRef<string | undefined>(undefined);
  const paidIntent = useRef<{ paymentIntentId: string; amountCents: number } | null>(null);
  const prepare = async (data: Record<string, any>) => {
    const body: Record<string, any> = { ...data, ...context };
    const storageKey = JSON.stringify({ cart: currentCart.map(item => item.cartItemId), body: { ...body, paymentMethodId: null, savePaymentMethod: false } });
    if (!agreementId.current) {
      const persisted = await AsyncStorage.getItem('@butterfield_special_agreement');
      if (persisted) {
        const prior = JSON.parse(persisted);
        if (prior.key === storageKey) agreementId.current = prior.id;
      }
    }
    const quote = await quoteAppSpecials({
      ...body, items: body.items, storeId: body.storeId ?? '',
      orderType: body.orderType, paymentMethod: body.paymentMethod ?? 'card',
      priceAgreementId: agreementId.current,
    });
    const replacesSpecialAtHigherPrice = currentCart.some(item => item.specialSnapshot || item.special) && quote.subtotalCents > currentCart.reduce((n, item) => n + item.unitPriceCents * item.quantity, 0);
    if (quote.agreementId || replacesSpecialAtHigherPrice) {
      const approvalKey = JSON.stringify({ items: quote.items, total: quote.totalCents, context });
      if (lastApproved.current !== approvalKey && !await approveSpecialTotal(
        `${replacesSpecialAtHigherPrice ? 'The previous special price is no longer available. Confirm this replacement price before continuing.\n' : ''}Merchandise AUD ${(quote.subtotalCents / 100).toFixed(2)}.\nIncluding delivery, discounts and payment fees: AUD ${(quote.totalCents / 100).toFixed(2)}.\n${quote.agreementId ? 'This exact total is reserved for ten minutes.' : 'This is the current regular price.'}`
      )) throw new Error('Price agreement not accepted. No payment was started.');
      lastApproved.current = approvalKey;
    }
    agreementId.current = quote.agreementId ?? undefined;
    if (agreementId.current) await AsyncStorage.setItem('@butterfield_special_agreement', JSON.stringify({ key: storageKey, id: agreementId.current }));
    else await AsyncStorage.removeItem('@butterfield_special_agreement');
    paidIntent.current = quote.paymentAlreadySucceeded && typeof quote.paymentIntentId === 'string'
      ? { paymentIntentId: quote.paymentIntentId, amountCents: quote.totalCents } : null;
    return { ...body, priceAgreementId: agreementId.current, agreedTotalCents: quote.totalCents } as Record<string, any> & { priceAgreementId?: string; agreedTotalCents: number };
  };
  return {
    agreementId,
    prepare,
    createIntent: async (data: Parameters<typeof api.payment.createIntent>[0]) => {
      const prepared = await prepare({ ...data, paymentMethod: 'card' });
      if (paidIntent.current) return { ...paidIntent.current, clientSecret: null, paymentRequired: true, requiresServerConfirmation: true, paymentAlreadySucceeded: true };
      return api.payment.createIntent({ ...data, ...prepared });
    },
    confirmSavedMethod: async (data: Parameters<typeof api.payment.confirmSavedMethod>[0]) => {
      const prepared = await prepare({ ...data, paymentMethod: 'card' });
      if (paidIntent.current) return { ...paidIntent.current, success: true, requiresAction: false, clientSecret: null, paymentRequired: true };
      return api.payment.confirmSavedMethod({ ...data, ...prepared });
    },
  };
}

export function useSpecialCheckoutPreview(context: SpecialCheckoutContext, data: Record<string, any>, enabled: boolean) {
  const [preview, setPreview] = useState<{ totalCents: number; subtotalCents: number; stripeFeeCents: number; deliveryFeeCents: number; discountCents: number } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const signature = JSON.stringify({ context, data, enabled });
  useEffect(() => {
    if (!enabled) { setPreview(null); setError(null); return; }
    let disposed = false;
    const refresh = async () => {
      setPending(true);
      try {
        const quote = await quoteAppSpecials({ ...data, ...context, previewOnly: true, items: data.items, storeId: context.storeId ?? '', orderType: data.orderType, paymentMethod: data.paymentMethod });
        if (!disposed) {
          setPreview({ totalCents: quote.totalCents, subtotalCents: quote.subtotalCents, stripeFeeCents: Number(quote.stripeFeeCents), deliveryFeeCents: Number(quote.deliveryFeeCents), discountCents: Number(quote.discountCents) });
          setError(null);
        }
      } catch (e) { if (!disposed) { setPreview(null); setError((e as Error).message); } }
      finally { if (!disposed) setPending(false); }
    };
    const timeout = setTimeout(refresh, 300), interval = setInterval(refresh, 60_000);
    const subscription = AppState.addEventListener('change', state => { if (state === 'active') void refresh(); });
    return () => { disposed = true; clearTimeout(timeout); clearInterval(interval); subscription.remove(); };
  }, [signature]);
  return { preview, error, pending };
}
