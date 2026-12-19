import { describe, expect, it } from 'vitest';
import {
  aggregateReconciledItemSales,
  calculateGstBreakdown,
  computeOperatingSummary,
  computeTenderBreakdown,
  extractItemLineCents,
  getPreviousSydneyDateRange,
  isActiveOrderStatus,
  parseSydneyDateRange,
  sydneyYmdBoundaryToUtc,
} from '../lib/financialService.js';

describe('financialService — Sydney DST-aware date boundaries', () => {
  it('resolves AEST (UTC+10) winter day boundaries accurately', () => {
    const start = sydneyYmdBoundaryToUtc('2026-07-15', false);
    const end = sydneyYmdBoundaryToUtc('2026-07-15', true);
    expect(start.toISOString()).toBe('2026-07-14T14:00:00.000Z');
    expect(end.toISOString()).toBe('2026-07-15T13:59:59.999Z');
  });

  it('resolves AEDT (UTC+11) summer day boundaries accurately (no hardcoded +10:00)', () => {
    const start = sydneyYmdBoundaryToUtc('2026-12-19', false);
    const end = sydneyYmdBoundaryToUtc('2026-12-19', true);
    expect(start.toISOString()).toBe('2026-12-18T13:00:00.000Z');
    expect(end.toISOString()).toBe('2026-12-19T12:59:59.999Z');
  });

  it('resolves Sydney DST transition days to exact 23-hour and 25-hour windows', () => {
    // Spring forward: 2026-10-04 (02:00 AEST -> 03:00 AEDT) — 23-hour day
    const springStart = sydneyYmdBoundaryToUtc('2026-10-04', false);
    const springEnd = sydneyYmdBoundaryToUtc('2026-10-04', true);
    expect(springStart.toISOString()).toBe('2026-10-03T14:00:00.000Z');
    expect(springEnd.toISOString()).toBe('2026-10-04T12:59:59.999Z');
    expect(springEnd.getTime() - springStart.getTime() + 1).toBe(23 * 3600 * 1000);

    // Fall back: 2026-04-05 (03:00 AEDT -> 02:00 AEST) — 25-hour day
    const fallStart = sydneyYmdBoundaryToUtc('2026-04-05', false);
    const fallEnd = sydneyYmdBoundaryToUtc('2026-04-05', true);
    expect(fallStart.toISOString()).toBe('2026-04-04T13:00:00.000Z');
    expect(fallEnd.toISOString()).toBe('2026-04-05T13:59:59.999Z');
    expect(fallEnd.getTime() - fallStart.getTime() + 1).toBe(25 * 3600 * 1000);
  });

  it('normalizes reversed from/to dates and computes matching previous period length', () => {
    const range = parseSydneyDateRange({ from: '2026-12-15', to: '2026-12-10' });
    expect(range.from).toBe('2026-12-10');
    expect(range.to).toBe('2026-12-15');
    expect(range.dayCount).toBe(6);

    const prev = getPreviousSydneyDateRange(range.from, range.to);
    expect(prev.from).toBe('2026-12-04');
    expect(prev.to).toBe('2026-12-09');
    expect(prev.dayCount).toBe(6);
  });
});

describe('financialService — Order status & tender breakdown (no split duplication)', () => {
  it('excludes cancelled, refunded, and voided statuses consistently', () => {
    expect(isActiveOrderStatus('completed')).toBe(true);
    expect(isActiveOrderStatus('received')).toBe(true);
    expect(isActiveOrderStatus('cancelled')).toBe(false);
    expect(isActiveOrderStatus('refunded')).toBe(false);
    expect(isActiveOrderStatus('voided')).toBe(false);
  });

  it('allocates split payments to underlying tenders without duplicating revenue', () => {
    const orders = [
      // Pure EFTPOS
      { totalCents: 2500, status: 'completed', paymentMethod: 'eftpos' },
      // Pure Cash
      { totalCents: 1200, status: 'completed', paymentMethod: 'cash' },
      // Split: $10 cash + $15 card = $25
      {
        totalCents: 2500,
        status: 'completed',
        paymentMethod: 'split',
        splitPayments: [
          { method: 'cash', amountCents: 1000 },
          { method: 'card', amountCents: 1500 },
        ],
      },
      // Legacy over-allocated split (should be capped to totalCents = 2000)
      {
        totalCents: 2000,
        status: 'completed',
        paymentMethod: 'split',
        splitPayments: [
          { method: 'cash', amountCents: 1500 },
          { method: 'eftpos', amountCents: 1500 },
        ],
      },
      // Other tender
      { totalCents: 800, status: 'completed', paymentMethod: 'other' },
      // Voided & cancelled orders must be excluded completely
      { totalCents: 9900, status: 'voided', paymentMethod: 'eftpos' },
      { totalCents: 5000, status: 'cancelled', paymentMethod: 'cash' },
      { totalCents: 4000, status: 'refunded', paymentMethod: 'eftpos' },
    ];
    const wholesalePaid = [
      { totalCents: 15000, status: 'paid' },
      { totalCents: 5000, status: 'cancelled' },
    ];

    const tenders = computeTenderBreakdown(orders, wholesalePaid);

    // Expected active retail/POS total = 2500 + 1200 + 2500 + 2000 + 800 = 9000
    // Expected wholesale paid = 15000
    // Grand total = 24000 (ZERO duplication on split payments)
    expect(tenders.eftposCents).toBe(2500 + 1500 + 1000); // 5000
    expect(tenders.cashCents).toBe(1200 + 1000 + 1000);   // 3200
    expect(tenders.otherCents).toBe(800);
    expect(tenders.wholesaleCents).toBe(15000);
    expect(tenders.totalCents).toBe(24000);
    expect(
      tenders.eftposCents + tenders.cashCents + tenders.otherCents + tenders.wholesaleCents,
    ).toBe(tenders.totalCents);

    // Split metadata is informational only
    expect(tenders.splitTransactionCount).toBe(2);
    expect(tenders.splitTotalCents).toBe(4500);
  });
});

describe('financialService — Reconciled item-level revenue', () => {
  it('prefers server lineCents and reconciles discounts, surcharges, tips, and delivery fees to order revenue', () => {
    const orders = [
      {
        status: 'completed',
        // Items gross: 2*600 + 1*800 = 2000; discount -200; surcharge +50; tip +100; delivery fee +500 => total 2450
        totalCents: 2450,
        discountCents: 200,
        surchargeCents: 50,
        tipCents: 100,
        items: [
          { productName: 'Choc Chip Cookie', quantity: 2, lineCents: 1200 },
          { name: 'Iced Latte', quantity: 1, unitPriceCents: 800, options: [{ optionName: 'Oat Milk' }] },
        ],
      },
      {
        // Voided order must be excluded from item sales
        status: 'voided',
        totalCents: 5000,
        items: [{ name: 'Choc Chip Cookie', quantity: 10, lineCents: 5000 }],
      },
    ];

    const res = aggregateReconciledItemSales(orders);
    expect(res.totalUnits).toBe(3);
    expect(res.grossItemSubtotalCents).toBe(2000);
    expect(res.totalDiscountCents).toBe(200);
    expect(res.totalSurchargeCents).toBe(50);
    expect(res.totalTipCents).toBe(100);
    expect(res.feesAndAdjustmentsCents).toBe(500);
    expect(res.orderRevenueCents).toBe(2450);

    // Reconciliation identity: grossItems - discounts + surcharges + tips + feesAndAdjustments === orderRevenue
    expect(
      res.grossItemSubtotalCents -
        res.totalDiscountCents +
        res.totalSurchargeCents +
        res.totalTipCents +
        res.feesAndAdjustmentsCents,
    ).toBe(res.orderRevenueCents);

    const latte = res.items.find((i) => i.name === 'Iced Latte');
    expect(latte?.addons).toEqual(['Oat Milk']);
  });

  it('extracts item line totals cleanly across legacy price fields', () => {
    expect(extractItemLineCents({ name: 'Cookie', quantity: 3, priceCents: 500 }).lineCents).toBe(1500);
    expect(extractItemLineCents({ productName: 'Box', quantity: 2, lineCents: 4200 }).lineCents).toBe(4200);
  });
});

describe('financialService — GST & Operating Summary', () => {
  it('computes Australian 10% inclusive GST and operating margin accurately', () => {
    const gst = calculateGstBreakdown(11000);
    expect(gst.gstCents).toBe(1000);
    expect(gst.netRevenueExGstCents).toBe(10000);

    const op = computeOperatingSummary({
      grossRevenueCents: 110000, // $1,100 gross -> $1,000 net ex-GST
      totalRefundsCents: 5000,
      finalisedPayrollCostCents: 42000, // $420
      approvedUnbatchedPayrollCents: 8000,
      wastageCostCents: 3000, // $30
    });
    expect(op.gstCents).toBe(10000);
    expect(op.netRevenueExGstCents).toBe(100000);
    expect(op.totalTrackedCostsCents).toBe(45000); // finalised payroll + wastage
    expect(op.estimatedOperatingSurplusCents).toBe(55000);
  });
});
