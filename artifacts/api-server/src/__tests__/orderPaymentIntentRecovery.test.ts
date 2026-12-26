import { describe, expect, it } from 'vitest';
import { existingPaymentIntentOrderBelongsToCustomer } from '../lib/orderPaymentIntentRecovery.js';

describe('payment intent order recovery ownership', () => {
  it('allows an authenticated customer to recover their existing order', () => {
    expect(existingPaymentIntentOrderBelongsToCustomer({ userId: 'customer-1' }, 'customer-1')).toBe(true);
  });

  it('does not expose another customer order or treat a missing order as recoverable', () => {
    expect(existingPaymentIntentOrderBelongsToCustomer({ userId: 'customer-2' }, 'customer-1')).toBe(false);
    expect(existingPaymentIntentOrderBelongsToCustomer(null, 'customer-1')).toBe(false);
  });
});
