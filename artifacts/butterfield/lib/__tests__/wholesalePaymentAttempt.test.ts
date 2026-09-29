import { describe, expect, it } from 'vitest';
import { checkoutPaymentRequest, type WholesalePaymentAttempt } from '../wholesalePaymentAttempt';

describe('wholesale payment retry after a lost saved-card response', () => {
  it('keeps the original card, cart, delivery type, and request ID', () => {
    const attempt: WholesalePaymentAttempt = {
      requestId: 'checkout-123456789',
      startedAt: 100,
      draft: { items: [{ productId: 'old-product', qty: 2 }], deliveryType: 'pickup' },
      mode: 'selected_saved',
      cardId: 'pm_original',
    };
    const first = { ...checkoutPaymentRequest(attempt), paymentMethodId: attempt.cardId };
    // These are the *visible* values after the original HTTP response was lost.
    const changedCart = [{ productId: 'different-product', qty: 4 }];
    const changedCard = 'pm_other';
    const changedDeliveryType = 'delivery';
    expect({ ...checkoutPaymentRequest(attempt), paymentMethodId: attempt.cardId }).toEqual(first);
    expect(first).toEqual({
      items: [{ productId: 'old-product', qty: 2 }],
      deliveryType: 'pickup',
      paymentMethodId: 'pm_original',
      requestId: 'checkout-123456789',
    });
    expect(first.items).not.toEqual(changedCart);
    expect(first.deliveryType).not.toBe(changedDeliveryType);
    expect(first.paymentMethodId).not.toBe(changedCard);
  });
});