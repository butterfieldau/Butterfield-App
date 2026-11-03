import { beforeEach, describe, expect, it, vi } from 'vitest';
const fixture = vi.hoisted(() => ({
  enabled: true,
  products: [{ id: 'cookie', isActive: true, isAvailable: true, isSoldOut: false }],
  status: 'live',
}));
vi.mock('../lib/appSpecials.js', () => ({
  specialsEnabled: async () => fixture.enabled,
  loadOffers: async () => [{ id: 'offer', slots: [{ selections: [{ productId: 'cookie' }] }] }],
  loadSpecialCatalog: async () => ({ products: fixture.products }),
}));
vi.mock('../lib/specialPricing.js', () => ({ offerStatus: () => fixture.status }));
import { publicPushProduct, resolvePushDestination } from '../lib/notificationDestination.js';
import { promotionsAllowed, PUSH_AUDIENCE_ROLES } from '../lib/notificationPolicy.js';

beforeEach(() => {
  fixture.enabled = true;
  fixture.status = 'live';
  fixture.products = [{ id: 'cookie', isActive: true, isAvailable: true, isSoldOut: false }];
});
describe('manual push destinations', () => {
  it('keeps open-app notifications independent of the customer portal', async () => {
    expect(await resolvePushDestination({ kind: 'home' })).toEqual({ destinationType: 'home' });
  });
  it('creates the actual product detail route', async () => {
    expect(await resolvePushDestination({ kind: 'product', id: 'cookie' })).toMatchObject({
      destinationType: 'product', destinationId: 'cookie', actionType: 'screen', actionValue: '/product?id=cookie',
    });
  });
  it('uses an existing backwards-compatible menu route with the exact special identifier', async () => {
    const result = await resolvePushDestination({ kind: 'special', id: 'offer' });
    expect(result.actionValue).toMatch(/^\/\(customer\)\/menu\?specialId=offer&pushId=/);
  });
  it('rejects missing or unavailable products', async () => {
    await expect(resolvePushDestination({ kind: 'product' })).rejects.toThrow('Choose');
    await expect(resolvePushDestination({ kind: 'product', id: 'missing' })).rejects.toThrow('no longer available');
    fixture.products[0].isSoldOut = true;
    await expect(resolvePushDestination({ kind: 'product', id: 'cookie' })).rejects.toThrow('no longer available');
  });
  it('rejects disabled, expired, draft and paused specials', async () => {
    fixture.enabled = false;
    await expect(resolvePushDestination({ kind: 'special', id: 'offer' })).rejects.toThrow('not currently running');
    fixture.enabled = true;
    for (const status of ['expired', 'draft', 'paused', 'scheduled']) {
      fixture.status = status;
      await expect(resolvePushDestination({ kind: 'special', id: 'offer' })).rejects.toThrow('not currently running');
    }
  });
  it('rejects a live offer whose products have become unavailable', async () => {
    fixture.products = [];
    await expect(resolvePushDestination({ kind: 'special', id: 'offer' })).rejects.toThrow('unavailable products');
  });
  it('excludes unavailable and coming-soon products', () => {
    expect(publicPushProduct({ isComingSoon: true })).toBe(false);
    expect(publicPushProduct({ isAvailable: false })).toBe(false);
  });
  it('respects opt-outs and includes all supported user roles', () => {
    expect(promotionsAllowed('{"promotions":false}')).toBe(false);
    expect(promotionsAllowed(null)).toBe(true);
    expect(PUSH_AUDIENCE_ROLES).toContain('customer');
    expect(PUSH_AUDIENCE_ROLES).toContain('staff');
    expect(PUSH_AUDIENCE_ROLES).toContain('wholesale');
  });
});
