import { describe, expect, it } from 'vitest';
import {
  calculateLoyaltyPointsForEligibleSpend,
  LOYALTY_POINT_VALUE_CENTS,
} from '../lib/loyaltyIdentity.js';
import {
  getAnnualTierWindowStart,
  getTierEligibleSpendForOrder,
  getCumulativeRefundEntitlement,
  isOrderEligibleForAnnualTier,
} from '../lib/loyaltyTierSettings.js';

describe('annual loyalty rules', () => {
  it('awards points proportionally for purchases below and above $100', () => {
    expect(calculateLoyaltyPointsForEligibleSpend(1_327)).toBe(10);
    expect(calculateLoyaltyPointsForEligibleSpend(9_999)).toBe(79);
    expect(calculateLoyaltyPointsForEligibleSpend(10_000)).toBe(80);
    expect(calculateLoyaltyPointsForEligibleSpend(25_000)).toBe(200);
    expect(calculateLoyaltyPointsForEligibleSpend(-1)).toBe(0);
    expect(80 * LOYALTY_POINT_VALUE_CENTS).toBe(400);
  });

  it('keeps tier qualification independent from point redemptions', () => {
    expect(isOrderEligibleForAnnualTier('completed')).toBe(true);
    expect(isOrderEligibleForAnnualTier('received')).toBe(true);
    expect(isOrderEligibleForAnnualTier('cancelled')).toBe(false);
    expect(isOrderEligibleForAnnualTier('refunded')).toBe(false);
    expect(isOrderEligibleForAnnualTier('voided')).toBe(false);
  });

  it('uses the same gross eligible value for app and POS purchases', () => {
    // App order: a $100 basket paid with $10 in points still qualifies as $100.
    expect(getTierEligibleSpendForOrder({
      tierEligibleSpendCents: 10_000,
      totalCents: 9_000,
      loyaltyPointsUsed: 200,
    })).toBe(10_000);
    // POS: a card surcharge is not customer product spend.
    expect(getTierEligibleSpendForOrder({
      tierEligibleSpendCents: 10_000,
      totalCents: 10_150,
      surchargeCents: 150,
    })).toBe(10_000);
    // Historical orders have no captured value, so restore a points redemption
    // while excluding an attached-POS payment surcharge.
    expect(getTierEligibleSpendForOrder({
      totalCents: 9_150,
      surchargeCents: 150,
      loyaltyPointsUsed: 200,
    })).toBe(10_000);
  });

  it('uses the revised approved basket value for tier progress', () => {
    const originalOrderSpend = 10_000;
    const approvedItemLines = [{ lineCents: 14_000 }, { lineCents: 1_000 }];
    const approvedSpend = approvedItemLines.reduce((sum, item) => sum + item.lineCents, 0);
    expect(originalOrderSpend).toBe(10_000);
    expect(getTierEligibleSpendForOrder({
      tierEligibleSpendCents: approvedSpend,
      totalCents: approvedSpend,
    })).toBe(15_000);
  });

  it('tracks cumulative partial refunds, then reverses the verified awards on full refund', () => {
    const order = { orderTotalCents: 25_150, eligibleSpendCents: 25_000, awardedPoints: 160, awardedStamps: 3 };
    const first = getCumulativeRefundEntitlement({ ...order, refundedCents: 6_000 });
    expect(first).toEqual({ refundedEligibleSpendCents: 5965, pointsToKeep: 80, stampsToKeep: 2 });
    const repeated = getCumulativeRefundEntitlement({ ...order, refundedCents: 6_000 });
    expect(repeated).toEqual(first);
    // Replaying a request produces no additional award reversal.
    expect(first.pointsToKeep - repeated.pointsToKeep).toBe(0);
    expect(first.stampsToKeep - repeated.stampsToKeep).toBe(0);
    const second = getCumulativeRefundEntitlement({ ...order, refundedCents: 16_000 });
    expect(second.pointsToKeep).toBe(0);
    expect(second.stampsToKeep).toBe(1);
    expect(second.refundedEligibleSpendCents).toBeGreaterThan(first.refundedEligibleSpendCents);
    const full = getCumulativeRefundEntitlement({ ...order, refundedCents: order.orderTotalCents });
    expect(full).toEqual({ refundedEligibleSpendCents: 25_000, pointsToKeep: 0, stampsToKeep: 0 });
    expect(first.pointsToKeep - second.pointsToKeep).toBe(80);
    expect(second.stampsToKeep - full.stampsToKeep).toBe(1);
    expect(getTierEligibleSpendForOrder({
      tierEligibleSpendCents: order.eligibleSpendCents, totalCents: order.orderTotalCents,
      refundedEligibleSpendCents: first.refundedEligibleSpendCents,
    })).toBe(19_035);
  });

  it('does not reverse unverified points or stamps and caps the cumulative allocation', () => {
    expect(getCumulativeRefundEntitlement({
      orderTotalCents: 10_000, eligibleSpendCents: 10_000,
      refundedCents: 20_000, awardedPoints: 0, awardedStamps: 0,
    })).toEqual({ refundedEligibleSpendCents: 10_000, pointsToKeep: 0, stampsToKeep: 0 });
  });

  it('uses a calendar rolling twelve-month boundary for annual tiers', () => {
    expect(getAnnualTierWindowStart(new Date('2026-08-23T12:00:00.000Z')).toISOString())
      .toBe('2025-08-23T12:00:00.000Z');
    expect(getAnnualTierWindowStart(new Date('2024-02-29T12:00:00.000Z')).toISOString())
      .toBe('2023-03-01T12:00:00.000Z');
  });
});