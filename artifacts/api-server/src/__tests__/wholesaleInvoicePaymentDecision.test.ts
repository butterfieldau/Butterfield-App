import { describe, expect, it } from 'vitest';
import type Stripe from 'stripe';
import { invoiceIntentDecision, invoiceIntentKey } from '../lib/wholesaleInvoicePaymentDecision.js';

function prior(status: Stripe.PaymentIntent.Status, payment_method: string | null = 'pm_saved') {
  return { status, payment_method };
}

describe('wholesale invoice payment retry', () => {
  it('reuses a successful intent when the confirmation response was lost', () => {
    expect(invoiceIntentDecision(prior('succeeded'), 'pm_other')).toBe('reuse');
  });
  it('does not create another intent while the first is processing', () => {
    expect(invoiceIntentDecision(prior('processing'), 'pm_other')).toBe('reuse');
  });
  it('resumes the same authentication challenge', () => {
    expect(invoiceIntentDecision(prior('requires_action'), 'pm_saved')).toBe('reuse');
  });
  it('cancels the old challenge before changing cards', () => {
    expect(invoiceIntentDecision(prior('requires_action'), 'pm_other')).toBe('cancel');
  });
  it('finishes manual confirmation after authentication', () => {
    expect(invoiceIntentDecision(prior('requires_confirmation'), 'pm_saved')).toBe('confirm');
  });
  it('does not charge the old card after authentication if the customer selected another', () => {
    expect(invoiceIntentDecision(prior('requires_confirmation'), 'pm_other')).toBe('cancel');
    expect(invoiceIntentDecision(prior('requires_confirmation'))).toBe('cancel');
  });
  it('permits a fresh card after a failed or cancelled attempt', () => {
    expect(invoiceIntentDecision(prior('requires_payment_method'))).toBe('create');
    expect(invoiceIntentDecision(prior('canceled'))).toBe('create');
  });
  it('reuses the same Stripe creation key after a lost response or DB rollback', () => {
    expect(invoiceIntentKey('order-1', null, 'pm-1')).toBe(invoiceIntentKey('order-1', null, 'pm-1'));
    expect(invoiceIntentKey('order-1', 'pi_failed', 'pm-1')).not.toBe(invoiceIntentKey('order-1', null, 'pm-1'));
    expect(invoiceIntentKey('order-1', null, 'pm-2')).not.toBe(invoiceIntentKey('order-1', null, 'pm-1'));
  });
});