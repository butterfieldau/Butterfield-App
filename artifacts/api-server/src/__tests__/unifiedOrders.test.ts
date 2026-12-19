import { describe, expect, it } from 'vitest';
import {
  computeUnifiedOrdersSummary,
  deriveAppOrderStatuses,
  derivePosOrderStatuses,
  deriveWholesaleOrderStatuses,
  isOrderExcludedFromRevenue,
  validatePosSplitPayments,
  type UnifiedOrder,
} from '../lib/unifiedOrders.js';
import { allocatePaymentBreakdown } from '../lib/registers.js';

describe('Canonical order and payment normalisation', () => {
  it('separates fulfilment status from payment status for App orders', () => {
    const paidPickup = deriveAppOrderStatuses({
      status: 'being_prepared',
      totalCents: 2400,
      stripePaymentStatus: 'paid',
      paymentMethodType: 'card',
      stripePaymentIntentId: 'pi_123',
    });
    expect(paidPickup.fulfilmentStatus).toBe('being_prepared');
    expect(paidPickup.paymentStatus).toBe('paid');
    expect(paidPickup.countsTowardRevenue).toBe(true);

    const payAtPickup = deriveAppOrderStatuses({
      status: 'ready_for_pickup',
      totalCents: 1800,
      stripePaymentStatus: 'pay_at_pickup',
    });
    expect(payAtPickup.fulfilmentStatus).toBe('ready_for_pickup');
    expect(payAtPickup.paymentStatus).toBe('pay_at_pickup');
    expect(payAtPickup.countsTowardRevenue).toBe(true);

    const refundedApp = deriveAppOrderStatuses({
      status: 'refunded',
      totalCents: 2400,
      stripePaymentStatus: 'paid',
      stripePaymentIntentId: 'pi_456',
    });
    expect(refundedApp.fulfilmentStatus).toBe('cancelled');
    expect(refundedApp.paymentStatus).toBe('refunded');
    expect(refundedApp.countsTowardRevenue).toBe(false);

    const freeOrder = deriveAppOrderStatuses({
      status: 'completed',
      totalCents: 0,
      stripePaymentStatus: 'free',
    });
    expect(freeOrder.fulfilmentStatus).toBe('completed');
    expect(freeOrder.paymentStatus).toBe('free');
    expect(freeOrder.countsTowardRevenue).toBe(true);
  });

  it('separates fulfilment status from payment status for POS orders including split, voided, and refunded', () => {
    const splitSale = derivePosOrderStatuses({
      status: 'completed',
      totalCents: 3000,
      paymentMethod: 'split',
      splitPayments: [
        { method: 'cash', amountCents: 1000 },
        { method: 'eftpos', amountCents: 2000 },
      ],
    });
    expect(splitSale.fulfilmentStatus).toBe('completed');
    expect(splitSale.paymentStatus).toBe('paid');
    expect(splitSale.paymentMethod).toBe('split');
    expect(splitSale.countsTowardRevenue).toBe(true);

    const partialRefund = derivePosOrderStatuses(
      { status: 'completed', totalCents: 3000, paymentMethod: 'eftpos' },
      1000,
    );
    expect(partialRefund.fulfilmentStatus).toBe('completed');
    expect(partialRefund.paymentStatus).toBe('partially_refunded');
    expect(partialRefund.countsTowardRevenue).toBe(true);

    const voidedSale = derivePosOrderStatuses({
      status: 'voided',
      totalCents: 1500,
      paymentMethod: 'cash',
    });
    expect(voidedSale.fulfilmentStatus).toBe('voided');
    expect(voidedSale.paymentStatus).toBe('voided');
    expect(voidedSale.countsTowardRevenue).toBe(false);

    const refundedSale = derivePosOrderStatuses({
      status: 'refunded',
      totalCents: 1500,
      paymentMethod: 'eftpos',
    });
    expect(refundedSale.fulfilmentStatus).toBe('completed');
    expect(refundedSale.paymentStatus).toBe('refunded');
    expect(refundedSale.countsTowardRevenue).toBe(false);
  });

  it('separates fulfilment status from payment status for Wholesale orders including legacy status=paid and overdue', () => {
    const now = new Date('2026-12-19T00:00:00Z');

    const overdue = deriveWholesaleOrderStatuses(
      {
        status: 'delivered',
        totalCents: 45000,
        isPaid: false,
        invoiceStatus: 'sent',
        invoiceDueDate: '2026-12-01',
      },
      now,
    );
    expect(overdue.fulfilmentStatus).toBe('delivered');
    expect(overdue.paymentStatus).toBe('overdue');
    expect(overdue.countsTowardRevenue).toBe(true);

    const legacyPaid = deriveWholesaleOrderStatuses(
      {
        status: 'paid',
        totalCents: 45000,
        isPaid: true,
        invoiceStatus: 'paid',
      },
      now,
    );
    expect(legacyPaid.fulfilmentStatus).toBe('delivered');
    expect(legacyPaid.paymentStatus).toBe('paid');
    expect(legacyPaid.countsTowardRevenue).toBe(true);

    const cancelledUnpaid = deriveWholesaleOrderStatuses(
      {
        status: 'cancelled',
        totalCents: 12000,
        isPaid: false,
      },
      now,
    );
    expect(cancelledUnpaid.fulfilmentStatus).toBe('cancelled');
    expect(cancelledUnpaid.paymentStatus).toBe('voided');
    expect(cancelledUnpaid.countsTowardRevenue).toBe(false);
  });
});

describe('POS split-payment validation and revenue integrity', () => {
  it('accepts exact split-payment allocations matching the order total', () => {
    const res = validatePosSplitPayments(3000, [
      { method: 'cash', amountCents: 1000 },
      { method: 'eftpos', amountCents: 1500 },
      { method: 'other', amountCents: 500 },
    ]);
    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.totalAllocatedCents).toBe(3000);
      expect(res.splits).toHaveLength(3);
    }
  });

  it('rejects under-allocated split payments', () => {
    const res = validatePosSplitPayments(3000, [
      { method: 'cash', amountCents: 1000 },
      { method: 'eftpos', amountCents: 1500 },
    ]);
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.code).toBe('INSUFFICIENT_PAYMENT');
  });

  it('rejects over-allocated split payments', () => {
    const res = validatePosSplitPayments(3000, [
      { method: 'cash', amountCents: 2000 },
      { method: 'eftpos', amountCents: 1500 },
    ]);
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.code).toBe('OVER_ALLOCATED_PAYMENT');
  });

  it('caps legacy over-allocated split payments in allocatePaymentBreakdown so tender sums never exceed totalCents', () => {
    const breakdown = allocatePaymentBreakdown(3000, 'split', [
      { method: 'cash', amountCents: 2000 },
      { method: 'eftpos', amountCents: 2000 },
    ]);
    expect(breakdown.cash + breakdown.card + breakdown.other).toBe(3000);
    expect(breakdown).toEqual({ cash: 1500, card: 1500, other: 0 });
  });

  it('excludes cancelled, refunded, and voided orders consistently from unified summary totals without double-counting', () => {
    expect(isOrderExcludedFromRevenue('cancelled')).toBe(true);
    expect(isOrderExcludedFromRevenue('refunded')).toBe(true);
    expect(isOrderExcludedFromRevenue('voided')).toBe(true);
    expect(isOrderExcludedFromRevenue('completed')).toBe(false);

    const makeOrder = (channel: UnifiedOrder['channel'], status: string, totalCents: number): UnifiedOrder => ({
      id: `${channel}-${status}-${totalCents}`,
      orderNumber: null,
      userId: 'u1',
      storeId: null,
      channel,
      orderSource: channel === 'app' ? 'customer' : channel,
      source: channel,
      type: channel,
      status,
      fulfilmentStatus: status,
      fulfilmentLabel: status,
      paymentStatus: status === 'voided' ? 'voided' : status === 'refunded' ? 'refunded' : 'paid',
      paymentLabel: status,
      paymentMethod: 'card',
      countsTowardRevenue: !isOrderExcludedFromRevenue(status),
      totalCents,
      discountCents: 0,
      deliveryFeeCents: 0,
      tipCents: 0,
      surchargeCents: 0,
      refundedCents: 0,
      items: [],
      notes: null,
      cancelReason: null,
      createdAt: '2026-12-19T00:00:00Z',
      updatedAt: '2026-12-19T00:00:00Z',
      scheduledFor: null,
      scheduledDate: null,
      tableNumber: null,
      customerName: null,
      customerEmail: null,
      customerPhone: null,
      contactName: null,
      contactPhone: null,
      deliveryAddress: null,
      companyAbn: null,
      operatorName: null,
      stripePaymentIntentId: null,
      stripePaymentStatus: null,
      paymentMethodType: null,
      splitPayments: null,
      isPaid: true,
      paidAt: null,
      paymentReference: null,
      invoiceNumber: null,
      invoiceStatus: null,
      invoiceDueDate: null,
      invoiceUrl: null,
      invoicePdfUrl: null,
      stripeInvoiceId: null,
      poReference: null,
      receiptEmailSentAt: null,
      loyaltyPointsEarned: 0,
      loyaltyPointsUsed: 0,
      transactions: [],
    });

    const summary = computeUnifiedOrdersSummary([
      makeOrder('app', 'completed', 2500),
      makeOrder('app', 'cancelled', 1800),
      makeOrder('pos', 'completed', 3200),
      makeOrder('pos', 'voided', 1500),
      makeOrder('pos', 'refunded', 1200),
      makeOrder('wholesale', 'delivered', 50000),
      makeOrder('wholesale', 'cancelled', 20000),
    ]);

    expect(summary.totalCount).toBe(7);
    expect(summary.revenueOrderCount).toBe(3);
    expect(summary.excludedOrderCount).toBe(4);
    expect(summary.totalRevenueCents).toBe(2500 + 3200 + 50000);
    expect(summary.byChannel.app.revenueCents).toBe(2500);
    expect(summary.byChannel.pos.revenueCents).toBe(3200);
    expect(summary.byChannel.wholesale.revenueCents).toBe(50000);
  });
});
