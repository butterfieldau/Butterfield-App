import type Stripe from 'stripe';

export function invoiceIntentDecision(
  prior: Pick<Stripe.PaymentIntent, 'status' | 'payment_method'>,
  requestedMethodId?: string,
): 'reuse' | 'confirm' | 'cancel' | 'create' {
  if (prior.status === 'requires_confirmation') {
    const methodId = typeof prior.payment_method === 'string'
      ? prior.payment_method : prior.payment_method?.id;
    return methodId === requestedMethodId ? 'confirm' : 'cancel';
  }
  if (prior.status === 'succeeded' || prior.status === 'processing') return 'reuse';
  if (prior.status === 'requires_action') {
    const methodId = typeof prior.payment_method === 'string'
      ? prior.payment_method : prior.payment_method?.id;
    return methodId === requestedMethodId ? 'reuse' : 'cancel';
  }
  return 'create';
}

export function invoiceIntentKey(orderId: string, previousIntentId: string | null, methodId?: string): string {
  // Stable even if the database transaction rolls back after Stripe accepted
  // the create request; a terminal attempt changes the key for the next try.
  return `wholesale-invoice-${orderId}-${previousIntentId ?? 'initial'}-${methodId ?? 'new'}`;
}