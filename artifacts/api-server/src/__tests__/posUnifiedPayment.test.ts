import { describe, expect, it } from 'vitest';
import { allocatePaymentBreakdown, normalizeSplitPayments } from '../lib/registers.js';
import { buildReceiptBytes, buildTaxInvoiceBytes } from '../lib/printer.js';
import { buildPosReceiptEmail } from '../lib/emailService.js';

describe('POS unified payment breakdown and receipts', () => {
  it('normalizeSplitPayments supports cash, eftpos, other, and legacy card', () => {
    const result = normalizeSplitPayments([
      { method: 'cash', amountCents: 1000 },
      { method: 'eftpos', amountCents: 1500 },
      { method: 'other', amountCents: 500 },
      { method: 'card', amountCents: 250 },
      { method: 'invalid', amountCents: 999 },
      { method: 'cash', amountCents: 0 },
    ]);
    expect(result).toEqual([
      { method: 'cash', amountCents: 1000 },
      { method: 'eftpos', amountCents: 1500 },
      { method: 'other', amountCents: 500 },
      { method: 'eftpos', amountCents: 250 },
    ]);
  });

  it('allocatePaymentBreakdown allocates cash, eftpos, other, and 3-way split accurately', () => {
    expect(allocatePaymentBreakdown(1200, 'cash', null)).toEqual({ cash: 1200, card: 0, other: 0 });
    expect(allocatePaymentBreakdown(1200, 'eftpos', null)).toEqual({ cash: 0, card: 1200, other: 0 });
    expect(allocatePaymentBreakdown(1200, 'other', null)).toEqual({ cash: 0, card: 0, other: 1200 });
    expect(
      allocatePaymentBreakdown(3000, 'split', [
        { method: 'cash', amountCents: 1000 },
        { method: 'eftpos', amountCents: 1250 },
        { method: 'other', amountCents: 750 },
      ]),
    ).toEqual({ cash: 1000, card: 1250, other: 750 });
  });

  it('buildReceiptBytes and buildTaxInvoiceBytes render Other and Split breakdowns', () => {
    const otherReceipt = buildReceiptBytes({
      orderId: 'ORD-OTHER-1',
      customerName: 'Walk-in',
      type: 'pickup',
      items: [{ name: 'Choc Chip Cookie', quantity: 2, unitPriceCents: 550 }],
      totalCents: 1100,
      paymentMethod: 'other',
    }).toString('latin1');
    expect(otherReceipt).toMatch(/Payment\s+Other/);

    const splitInvoice = buildTaxInvoiceBytes({
      orderId: 'ORD-SPLIT-1',
      invoiceNumber: 'INV-1001',
      customerName: 'Jane Doe',
      type: 'pickup',
      items: [{ name: 'Box of 6', quantity: 1, unitPriceCents: 3000 }],
      totalCents: 3000,
      paymentMethod: 'split',
      splitPayments: [
        { method: 'cash', amountCents: 1000 },
        { method: 'eftpos', amountCents: 1500 },
        { method: 'other', amountCents: 500 },
      ],
    }).toString('latin1');
    expect(splitInvoice).toMatch(/Payment\s+Split Payment/);
    expect(splitInvoice).toMatch(/Cash\s+\$10\.00/);
    expect(splitInvoice).toMatch(/EFTPOS\s+\$15\.00/);
    expect(splitInvoice).toMatch(/Other\s+\$5\.00/);
  });

  it('buildPosReceiptEmail renders Other and Split payment breakdowns', () => {
    const otherHtml = buildPosReceiptEmail({
      orderNumber: 'INV-2001',
      customerName: 'Sam',
      items: [{ name: 'Flat White', quantity: 1, unitPriceCents: 500 }],
      subtotalCents: 500,
      surchargeCents: 0,
      discountCents: 0,
      totalCents: 500,
      paymentMethod: 'other',
      date: '19 Dec 2026',
    });
    expect(otherHtml).toMatch(/>Other<\/td>/);

    const splitHtml = buildPosReceiptEmail({
      orderNumber: 'INV-2002',
      customerName: 'Sam',
      items: [{ name: 'Box of 6', quantity: 1, unitPriceCents: 3000 }],
      subtotalCents: 3000,
      surchargeCents: 0,
      discountCents: 0,
      totalCents: 3000,
      paymentMethod: 'split',
      splitPayments: [
        { method: 'cash', amountCents: 1000 },
        { method: 'eftpos', amountCents: 1200 },
        { method: 'other', amountCents: 800 },
      ],
      date: '19 Dec 2026',
    });
    expect(splitHtml).toMatch(/>Split Payment<\/td>/);
    expect(splitHtml).toMatch(/>Cash<\/td>/);
    expect(splitHtml).toMatch(/\$10\.00/);
    expect(splitHtml).toMatch(/>EFTPOS<\/td>/);
    expect(splitHtml).toMatch(/>Other<\/td>/);
    expect(splitHtml).toMatch(/\$8\.00/);
  });
});
