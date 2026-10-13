import { beforeEach, describe, expect, it, vi } from 'vitest';
const m = vi.hoisted(() => ({
  profile: { loyaltyPoints: 100, freeCoffeeRewards: 1 }, code: 'percentage', voucher: false,
  products: [{ id: 'regular', category: 'coffee', priceCents: 1000 }, { id: 'special', category: 'coffee', priceCents: 1800 }],
}));
vi.mock('@workspace/db', () => {
  const table = (name: string) => ({ name, id: name + '.id', userId: name + '.userId', status: name + '.status', rewardId: name + '.rewardId', productId: name + '.productId' });
  const profiles = table('profiles'), products = table('products'), claims = table('claims'), rewards = table('rewards');
  return {
    customerProfilesTable: profiles, productsTable: products, claimedRewardsTable: claims, loyaltyRewardsTable: rewards,
    productVariantsTable: table('variants'), productOptionsTable: table('options'),
    db: { select: () => ({ from: (t: any) => ({ where: async () =>
      t === profiles ? [m.profile] : t === products ? m.products : t === claims ? [{ id: 'claim', rewardId: 'reward', status: 'available', voucherValueCents: 1000 }] :
      t === rewards ? [{ id: 'reward', name: 'Voucher', rewardType: 'money_voucher', linkedProductId: null }] : [],
    }) }) },
  };
});
vi.mock('../lib/specialResources.js', () => ({ getSpecialReservations: async () => ({ points: 0, coffees: 0, claims: new Set() }) }));
vi.mock('../lib/retailDelivery.js', () => ({ getRetailDeliverySettings: async () => ({ enabled: true, feeCents: 300, slots: [], blackoutDates: [] }) }));
vi.mock('../lib/loyaltyTierSettings.js', () => ({ refreshCustomerAnnualLoyaltyTier: async () => {} }));
vi.mock('../lib/discountUtils.js', () => ({
  validateDiscountCode: async (_code: string, _user: string, _role: string, subtotal: number, _type: string, delivery: number, eligible?: number) => ({
    id: 'code', code: 'TEST', discountType: m.code,
    discountAmountCents: m.code === 'free_delivery' ? delivery : m.code === 'fixed_amount' ? Math.min(1000, eligible ?? subtotal) : Math.round((eligible ?? subtotal) * .1),
  }),
}));
vi.mock('../lib/orderPricing.js', () => ({
  computeOrderTotal: async (items: any[], type: string, discount = 0, method = 'card', fee = 300, trusted = false) => {
    const itemizedCents = items.map(i => { const unitCents = i.isFreeReward ? 0 : trusted && i.specialSnapshot ? i.specialSnapshot.chargedUnitCents : m.products.find(p => p.id === i.productId)!.priceCents;
      return { unitCents, lineCents: unitCents * i.quantity }; });
    const subtotalCents = itemizedCents.reduce((n,i) => n+i.lineCents,0), deliveryFeeCents = type === 'delivery' ? fee : 0;
    const stripeFeeCents = method === 'card' ? 30 : 0;
    return { subtotalCents, totalCents: Math.max(0,subtotalCents+deliveryFeeCents+stripeFeeCents-discount), deliveryFeeCents, discountCents: discount, stripeFeeCents, itemizedCents };
  },
}));
import { prepareRetailCheckout } from '../lib/retailCheckout.js';
const special: any = { productId: 'special', quantity: 1, specialSnapshot: { id: 'offer', version: 1, groupId: 'a', slotId: 'coffee', name: 'App special', originalUnitCents: 1800, chargedUnitCents: 1200, extrasCents: 0 } };
const regular = { productId: 'regular', quantity: 1 };
const prepare = (items: any[], options: any = {}) => prepareRetailCheckout({ userId: 'customer', rawItems: items, trustedSpecialItems: items, orderType: 'pickup', paymentMethod: 'pay_at_pickup', ...options });
beforeEach(() => { m.code = 'percentage'; });
describe('special-covered units cannot receive a second product markdown', () => {
  it('percentage coupon only discounts eligible regular units', async () => {
    const result = await prepare([special, regular], { discountCode: 'TEST' });
    expect(result.discountCodeAmountCents).toBe(100);
    expect(result.computed.subtotalCents).toBe(2200);
    expect(result.authorativeTotalCents).toBe(2100);
  });
  it('all-special cart gets clear coupon feedback', async () => {
    await expect(prepare([special], { discountCode: 'TEST' })).rejects.toThrow('cannot discount specials');
  });
  it('preserves free delivery even if every merchandise unit is special', async () => {
    m.code = 'free_delivery';
    const result = await prepare([special], { orderType: 'delivery', discountCode: 'TEST' });
    expect(result.discountCodeAmountCents).toBe(300);
    expect(result.authorativeTotalCents).toBe(1200);
  });
  it('fixed coupon plus money voucher cannot spill onto special units', async () => {
    m.code = 'fixed_amount';
    const result = await prepare([special, regular], { discountCode: 'TEST', claimedRewardId: 'claim' });
    expect(result.discountCodeAmountCents + result.claimedRewardDiscountCents).toBe(1000);
    expect(result.authorativeTotalCents).toBe(1200);
  });
  it('free coffee applies to regular coffee, never the special component', async () => {
    const result = await prepare([special, regular], { useFreeCoffeeReward: true });
    expect(result.items.find(i => i.productId === 'special')!.specialSnapshot!.chargedUnitCents).toBe(1200);
    expect(result.items.find(i => i.isFreeReward)!.productId).toBe('regular');
  });
  it('all-special coffee cannot use an item reward', async () => {
    await expect(prepare([special], { useFreeCoffeeReward: true })).rejects.toThrow();
  });
  it('wallet points can fund remaining payable balance while retaining special merchandise cents', async () => {
    const result = await prepare([special], { loyaltyPointsUsed: 5 });
    expect(result.computed.subtotalCents).toBe(1200);
    expect(result.claimedLoyaltyPoints).toBeGreaterThan(0);
    expect(result.authorativeTotalCents).toBeLessThan(1200);
    expect(result.items[0]!.specialSnapshot!.chargedUnitCents).toBe(1200);
  });
});
