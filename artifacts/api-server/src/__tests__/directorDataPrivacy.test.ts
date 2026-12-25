import { describe, expect, it } from 'vitest';
import { redactWholesaleOrderFinancials } from '../lib/directorDataPrivacy.js';

describe('redactWholesaleOrderFinancials', () => {
  it('removes account-level amounts, payment details, and invoice fields', () => {
    const safe = redactWholesaleOrderFinancials({
      id: 'order-1',
      status: 'processing',
      totalCents: 12500,
      deliveryFeeCents: 500,
      isPaid: false,
      paymentReference: 'private-reference',
      invoicePdfUrl: 'https://example.invalid/invoice.pdf',
      scheduledDate: '2026-12-25',
    });

    expect(safe).toEqual({
      id: 'order-1',
      status: 'processing',
      scheduledDate: '2026-12-25',
      financialsRestricted: true,
    });
  });

  it('keeps item names and quantities while removing nested prices', () => {
    const safe = redactWholesaleOrderFinancials({
      items: [{
        productName: 'Cookie box',
        quantity: 4,
        unitPriceCents: 2500,
        lineTotalCents: 10000,
        priceSource: 'tier',
      }],
    });

    expect(safe.items).toEqual([{ productName: 'Cookie box', quantity: 4 }]);
    expect(safe.financialsRestricted).toBe(true);
  });
});
