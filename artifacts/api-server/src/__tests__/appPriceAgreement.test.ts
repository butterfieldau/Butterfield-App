import { beforeEach, describe, expect, it, vi } from 'vitest';
const m = vi.hoisted(() => ({
  row: undefined as any, now: new Date('2026-10-10T02:00:00Z'),
  retrieve: vi.fn(), enabled: true, offers: [] as any[], evaluate: vi.fn(), prepare: vi.fn(),
}));
vi.mock('@workspace/db', () => ({
  db: { select: () => ({ from: () => ({ where: async () => m.row ? [m.row] : [] }) }) },
  appPriceAgreementsTable: { id: 'id', userId: 'user_id' },
}));
vi.mock('../lib/ensureSpecialsSchemaReady.js', () => ({ ensureSpecialsSchemaReady: async () => {} }));
vi.mock('../lib/appSpecials.js', () => ({
  evaluatedAppItems: (...args: any[]) => m.evaluate(...args),
  specialsEnabled: async () => m.enabled, loadOffers: async () => m.offers,
}));
vi.mock('../lib/retailCheckout.js', () => ({ prepareRetailCheckout: (...args: any[]) => m.prepare(...args) }));
vi.mock('../lib/specialResources.js', () => ({ assertSpecialResources: async () => {} }));
vi.mock('../stripeClient.js', () => ({ getUncachableStripeClient: async () => ({ paymentIntents: { retrieve: m.retrieve } }) }));
import { agreementValid, checkoutHash, resolveAppCheckout, quoteAppCheckout } from '../lib/appPriceAgreement.js';
const user = { id: 'customer', role: 'customer', email: 'test@example.invalid', name: 'Test' };
const body: any = {
  items: [{ productId: 'cookie', quantity: 1, selectedOptions: [{ optionId: 'vanilla', groupId: 'flavor' }], special: { id: 'weekend', version: 1, groupId: 'a', slotId: 'cookie' } }],
  orderType: 'pickup', storeId: 'store', paymentMethod: 'card',
};
const prepared: any = {
  authorativeTotalCents: 1250, items: [{ ...body.items[0], specialSnapshot: { id: 'weekend', version: 1, chargedUnitCents: 1200 } }],
  computed: { subtotalCents: 1200, deliveryFeeCents: 0, stripeFeeCents: 50, itemizedCents: [{ unitCents: 1200, lineCents: 1200 }] },
};
beforeEach(() => {
  vi.useFakeTimers(); vi.setSystemTime(m.now);
  m.row = {
    id: 'agreement', userId: user.id, cartHash: checkoutHash(body), paymentIntentId: null, orderId: null,
    expiresAt: new Date('2026-10-10T02:10:00Z'), snapshot: { context: { ...body, paymentMethodId: null }, prepared },
  };
  m.enabled = true; m.evaluate.mockReset(); m.prepare.mockReset(); m.retrieve.mockReset();
  m.offers = [{ id: 'weekend', version: 1, state: 'published', startsAt: '2026-10-09T00:00:00Z', endsAt: '2026-10-11T00:00:00Z' }];
});
describe('immutable special checkout agreements', () => {
  it('canonical hash ignores forged source, names and prices but binds selections', () => {
    expect(checkoutHash({ ...body, source: 'pos', items: [{ ...body.items[0], name: 'Forged', unitPriceCents: 0, specialSnapshot: { chargedUnitCents: 0 } }] })).toBe(checkoutHash(body));
    expect(checkoutHash({ ...body, items: [{ ...body.items[0], quantity: 2 }] })).not.toBe(checkoutHash(body));
  });
  it.each([
    { storeId: 'different' }, { scheduledFor: '2026-10-10T04:00:00Z' }, { paymentMethod: 'pay_at_pickup' },
    { orderType: 'table' }, { orderType: 'delivery' }, { discountCode: 'NEW' }, { loyaltyPointsUsed: 10 },
    { claimedRewardId: 'new' }, { useFreeCoffeeReward: true }, { paymentMethodId: 'pm_new' },
  ])('binds context %j', async change => {
    await expect(resolveAppCheckout(user, { ...body, ...change, priceAgreementId: 'agreement' }, 'payment')).rejects.toThrow('changed');
  });
  it('validity is exclusive at exactly ten minutes', () => {
    expect(agreementValid(m.row.expiresAt, new Date('2026-10-10T02:09:59.999Z'))).toBe(true);
    expect(agreementValid(m.row.expiresAt, m.row.expiresAt)).toBe(false);
  });
  it('unstarted expired agreement cannot initiate a charge', async () => {
    m.row.expiresAt = m.now;
    await expect(resolveAppCheckout(user, { ...body, priceAgreementId: 'agreement' }, 'payment')).rejects.toThrow('expired');
  });
  it('pause/edit or disable before payment rejects an unstarted agreement', async () => {
    m.enabled = false;
    await expect(resolveAppCheckout(user, { ...body, priceAgreementId: 'agreement' }, 'payment')).rejects.toThrow('disabled');
    m.enabled = true; m.offers[0].version = 2;
    await expect(resolveAppCheckout(user, { ...body, priceAgreementId: 'agreement' }, 'payment')).rejects.toThrow('changed');
  });
  it('availability is rechecked before initiating payment', async () => {
    m.evaluate.mockRejectedValueOnce(new Error('Sold out'));
    await expect(resolveAppCheckout(user, { ...body, priceAgreementId: 'agreement' }, 'payment')).rejects.toThrow('Sold out');
  });
  it('successful paid snapshot is honored after expiry, edits and disablement without repricing', async () => {
    m.row.expiresAt = m.now; m.row.paymentIntentId = 'pi_paid'; m.enabled = false; m.offers = [];
    m.retrieve.mockResolvedValue({ id: 'pi_paid', status: 'succeeded', currency: 'aud', amount: 1250, metadata: { userId: user.id, priceAgreementId: 'agreement' } });
    const result = await resolveAppCheckout(user, { ...body, stripePaymentIntentId: 'pi_paid' }, 'order');
    expect(result.prepared).toEqual(prepared);
    expect(m.prepare).not.toHaveBeenCalled();
    expect(m.evaluate).not.toHaveBeenCalled();
  });
  it.each([
    { amount: 2400 }, { currency: 'usd' }, { status: 'requires_payment_method' },
    { metadata: { userId: 'someone-else', priceAgreementId: 'agreement' } },
    { metadata: { userId: user.id, priceAgreementId: 'other' } },
  ])('rejects changed or unpaid intent %j', async change => {
    m.retrieve.mockResolvedValue({ id: 'pi', status: 'succeeded', currency: 'aud', amount: 1250, metadata: { userId: user.id, priceAgreementId: 'agreement' }, ...change });
    await expect(resolveAppCheckout(user, { ...body, priceAgreementId: 'agreement', stripePaymentIntentId: 'pi' }, 'order')).rejects.toThrow();
  });
  it('only a customer can consume a customer agreement', async () => {
    await expect(resolveAppCheckout({ ...user, role: 'staff' }, { ...body, priceAgreementId: 'agreement' }, 'payment')).rejects.toThrow();
  });
  it('restored/retried paid checkout recovers even an accepted order instead of charging twice', async () => {
    m.row.orderId = 'accepted-order'; m.row.paymentIntentId = 'pi_paid'; m.row.expiresAt = m.now;
    m.retrieve.mockResolvedValue({ id: 'pi_paid', status: 'succeeded', currency: 'aud', amount: 1250, metadata: { userId: user.id, priceAgreementId: 'agreement' } });
    const quote = await quoteAppCheckout(user, { ...body, priceAgreementId: 'agreement' });
    expect(quote).toMatchObject({ agreementId: 'agreement', paymentAlreadySucceeded: true, paymentIntentId: 'pi_paid', totalCents: 1250 });
    expect(m.prepare).not.toHaveBeenCalled();
    await expect(quoteAppCheckout(user, { ...body, items: [{ ...body.items[0], quantity: 2 }], priceAgreementId: 'agreement' })).rejects.toThrow('already paid');
  });
  it('server requires a quote when active specials cover the app cart', async () => {
    m.evaluate.mockResolvedValue(prepared.items);
    await expect(resolveAppCheckout(user, body, 'payment')).rejects.toThrow('fresh price agreement');
  });
  it('missing special fields preserve existing checkout path', async () => {
    m.evaluate.mockResolvedValue(undefined); m.prepare.mockResolvedValue({ ordinary: true });
    const result = await resolveAppCheckout(user, { items: [{ productId: 'cookie', quantity: 1 }] }, 'payment');
    expect(result.prepared).toEqual({ ordinary: true });
    expect(result.agreement).toBeUndefined();
  });
});
