type ApplePayCheckoutItem = {
  productId: string;
  variantId?: string | null;
  quantity: number;
  selectedOptions?: Array<{ optionId?: string; groupId?: string; priceAdjustmentCents?: number }>;
};

export type ApplePayIntentSnapshot = {
  clientSecret: string;
  paymentIntentId: string;
  amountCents: number;
  checkoutKey: string;
};

export function buildApplePayCheckoutKey(input: {
  items: ApplePayCheckoutItem[];
  orderType: string;
  discountCode?: string;
  claimedRewardId?: string | null;
  loyaltyPointsUsed: number;
  useFreeCoffeeReward: boolean;
  storeId?: string;
  scheduledFor?: string;
  deliveryAddress?: string;
  deliveryPostcode?: string;
  deliveryState?: string;
}): string {
  return JSON.stringify({
    items: input.items.map((item) => ({
      productId: item.productId,
      variantId: item.variantId ?? null,
      quantity: item.quantity,
      selectedOptions: item.selectedOptions ?? [],
    })),
    orderType: input.orderType,
    discountCode: input.discountCode?.trim().toUpperCase() ?? null,
    claimedRewardId: input.claimedRewardId ?? null,
    loyaltyPointsUsed: input.loyaltyPointsUsed,
    useFreeCoffeeReward: input.useFreeCoffeeReward,
    storeId: input.storeId ?? null,
    scheduledFor: input.scheduledFor ?? null,
    deliveryAddress: input.deliveryAddress ?? null,
    deliveryPostcode: input.deliveryPostcode ?? null,
    deliveryState: input.deliveryState ?? null,
  });
}

export function isUsableApplePayIntent(
  intent: ApplePayIntentSnapshot | null | undefined,
  checkoutKey: string,
): boolean {
  return Boolean(
    intent &&
    intent.checkoutKey === checkoutKey &&
    intent.clientSecret &&
    intent.paymentIntentId &&
    Number.isSafeInteger(intent.amountCents) &&
    intent.amountCents >= 50,
  );
}

export function formatApplePayAmount(amountCents: number): string {
  if (!Number.isSafeInteger(amountCents) || amountCents < 0) {
    throw new Error('Apple Pay amount must be a non-negative integer number of cents.');
  }
  return (amountCents / 100).toFixed(2);
}

export async function runApplePayConfirmation(
  confirm: () => Promise<{ error?: { message?: string; code?: string } | null }>,
  onSuccess?: () => void | Promise<void>,
  onError?: (message: string, cancelled?: boolean) => void,
): Promise<boolean> {
  try {
    const { error } = await confirm();
    if (error) {
      onError?.(error.message ?? 'Apple Pay payment failed.', error.code === 'Canceled');
      return false;
    }
    await onSuccess?.();
    return true;
  } catch (error) {
    onError?.(error instanceof Error ? error.message : 'Something went wrong with Apple Pay.');
    return false;
  }
}
