import { describe, expect, it, vi, beforeEach } from 'vitest';
const m = vi.hoisted(() => ({ retrieve: vi.fn(), create: vi.fn(), list: vi.fn() }));
vi.mock('../stripeClient.js', () => ({ getUncachableStripeClient: async () => ({ paymentIntents: { retrieve: m.retrieve }, refunds: { create: m.create, list: m.list } }) }));
vi.mock('@workspace/db', () => ({
  db: { execute: vi.fn(), update: () => ({ set: () => ({ where: async () => [] }) }) },
  ordersTable: { id: 'orders.id' },
}));
vi.mock('../lib/loyaltyIdentity.js', () => ({ decrementLoyaltyPoints: vi.fn() }));
vi.mock('../lib/logger.js', () => ({ logger: { info: vi.fn(), warn: vi.fn() } }));
import { refundStripePaymentIntentAmount, refundOrderStripePayment } from '../lib/stripeRefunds.js';
beforeEach(() => {
  m.retrieve.mockReset(); m.create.mockReset(); m.list.mockReset();
  m.retrieve.mockResolvedValue({ id: 'pi', status: 'succeeded', amount: 2400, latest_charge: { amount: 2400, amount_refunded: 600 } });
  m.list.mockResolvedValue({ data: [] }); m.create.mockResolvedValue({ id: 'refund' });
});
describe('historical special refunds use real paid cents', () => {
  it('partial refund is bounded by paid amount minus prior refunds, not expired catalog/offer price', async () => {
    await expect(refundStripePaymentIntentAmount({ paymentIntentId: 'pi', amountCents: 1801 })).rejects.toThrow('remaining');
    await expect(refundStripePaymentIntentAmount({ paymentIntentId: 'pi', amountCents: 1800 })).resolves.toBe('refunded');
    expect(m.create).toHaveBeenCalledWith(expect.objectContaining({ amount: 1800 }), undefined);
  });
  it('retrying same stored modification operation does not refund twice', async () => {
    m.list.mockResolvedValue({ data: [{ metadata: { operationKey: 'modification:order:date' } }] });
    await refundStripePaymentIntentAmount({ paymentIntentId: 'pi', amountCents: 1200, idempotencyKey: 'modification:order:date' });
    expect(m.create).not.toHaveBeenCalled();
  });
  it('cancel after a partial refund refunds remaining balance rather than incorrectly declaring fully refunded', async () => {
    m.list.mockResolvedValue({ data: [{ id: 'partial' }] });
    await refundOrderStripePayment({ orderId: 'order', stripePaymentIntentId: 'pi', stripePaymentStatus: 'succeeded' });
    expect(m.create).toHaveBeenCalledWith({ payment_intent: 'pi' }, { idempotencyKey: 'order-full-refund:order' });
  });
});
