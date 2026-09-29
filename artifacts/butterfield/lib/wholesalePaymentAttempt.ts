export type WholesaleOrderDraft = {
  items: { productId: string; qty: number }[];
  poReference?: string;
  notes?: string;
  deliveryType: 'pickup' | 'delivery';
  scheduledDate?: string;
  deliveryAddress?: string;
};

export type WholesalePaymentAttempt = {
  requestId: string;
  draft: WholesaleOrderDraft;
  mode: 'selected_saved' | 'new_saved' | 'new_once';
  cardId?: string;
  startedAt: number;
};

// A retry must use exactly the original Stripe creation parameters, even if
// the customer has changed the visible cart, delivery method, or selected card.
export function checkoutPaymentRequest(attempt: WholesalePaymentAttempt) {
  return {
    items: attempt.draft.items,
    deliveryType: attempt.draft.deliveryType,
    requestId: attempt.requestId,
  };
}