import { describe, expect, it } from 'vitest';
import { allocateCents, evaluateSpecials, offerEligible, offerStatus, type SpecialCatalog, type SpecialItem } from '../lib/specialPricing.js';
import type { SpecialOffer } from '@workspace/db';
import { preservedSpecialIndexes } from '../lib/specialOrderModification.js';

const now = new Date('2026-10-10T02:00:00Z');
const offer: SpecialOffer = {
  id: 'weekend', version: 1, name: 'Cookie + Soft Serve', kind: 'combination', state: 'published',
  priceCents: 1200, startsAt: '2026-10-09T22:00:00Z', endsAt: '2026-10-11T07:00:00Z',
  slots: [
    { id: 'cookie', name: 'Cookie', selections: [{ productId: 'cookie', variantId: null, includedOptionIds: [], extraOptionIds: [] }] },
    { id: 'serve', name: 'Soft Serve', selections: [{ productId: 'serve', variantId: 'standard', includedOptionIds: ['vanilla'], extraOptionIds: ['sprinkles'] }] },
  ],
};
function catalog(): SpecialCatalog {
  return {
    products: [
      { id: 'cookie', name: 'Cookie', priceCents: 700, salePriceCents: null, isActive: true, isAvailable: true, minOrderQty: 1, category: 'cookies' },
      { id: 'serve', name: 'Soft Serve', priceCents: 800, isActive: true, isAvailable: true, minOrderQty: 1, category: 'desserts' },
      { id: 'other', name: 'Unrelated Cookie', priceCents: 600, isActive: true, isAvailable: true, minOrderQty: 1 },
    ] as SpecialCatalog['products'],
    variants: [{ id: 'standard', productId: 'serve', name: 'Standard', priceCents: 800, isActive: true }] as SpecialCatalog['variants'],
    options: [
      { id: 'vanilla', groupId: 'flavor', name: 'Vanilla', priceAdjustmentCents: 0, isActive: true },
      { id: 'sprinkles', groupId: 'extra', name: 'Sprinkles', priceAdjustmentCents: 100, isActive: true },
      { id: 'premium', groupId: 'extra', name: 'Premium', priceAdjustmentCents: 300, isActive: true },
    ] as SpecialCatalog['options'],
    groups: [
      { id: 'flavor', name: 'Flavor', isActive: true, selectionType: 'single', isRequired: true, minSelections: 1, maxSelections: 1, appliesToProductIds: '["serve"]', appliesToCategoryIds: null, excludeProductIds: null },
      { id: 'extra', name: 'Extras', isActive: true, selectionType: 'multi', isRequired: false, minSelections: 0, maxSelections: 3, appliesToProductIds: '["serve"]', appliesToCategoryIds: null, excludeProductIds: null },
    ] as SpecialCatalog['groups'],
  };
}
function combo(groupId = 'a', quantity = 1): SpecialItem[] {
  return [
    { productId: 'cookie', quantity, special: { id: offer.id, version: 1, groupId, slotId: 'cookie' } },
    { productId: 'serve', variantId: 'standard', quantity, selectedOptions: [{ optionId: 'vanilla', groupId: 'flavor' }], special: { id: offer.id, version: 1, groupId, slotId: 'serve' } },
  ];
}
const evaluate = (items: SpecialItem[], offers = [offer], data = catalog()) => evaluateSpecials(items, offers, data, now, now, 'pickup');
describe('Strict in-app special evaluator', () => {
  it('two complete $12 deals total $24, unrelated cookie stays regular and inputs are immutable', () => {
    const items = [...combo(), ...combo('b'), { productId: 'other', quantity: 1 }];
    const before = JSON.stringify(items), data = catalog(), catalogBefore = JSON.stringify(data);
    const result = evaluate(items, [offer], data);
    expect(result.reduce((n, i) => n + (i.specialSnapshot?.chargedUnitCents ?? 0) * i.quantity, 0)).toBe(2400);
    expect(result[4]!.specialSnapshot).toBeUndefined();
    expect(JSON.stringify(items)).toBe(before);
    expect(JSON.stringify(data)).toBe(catalogBefore);
  });
  it('quantity two is $24 with actual selections and immutable offer version', () => {
    const result = evaluate(combo('a', 2));
    expect(result.reduce((n, i) => n + i.specialSnapshot!.chargedUnitCents * i.quantity, 0)).toBe(2400);
    expect(result[1]!.specialSnapshot).toMatchObject({ id: 'weekend', version: 1, originalUnitCents: 800, name: offer.name });
    expect(result[1]!.productName).toContain('Soft Serve');
  });
  it('explicit extras add $1, not the regular included option cost', () => {
    const items = combo();
    items[1]!.selectedOptions!.push({ optionId: 'sprinkles', groupId: 'extra', priceAdjustmentCents: -99999 });
    const result = evaluate(items);
    expect(result.reduce((n, i) => n + i.specialSnapshot!.chargedUnitCents, 0)).toBe(1300);
  });
  it.each([
    ['missing slot', () => combo().slice(0, 1)],
    ['duplicate slot', () => [combo()[0]!, combo()[0]!]],
    ['wrong quantity', () => [{ ...combo()[0]!, quantity: 2 }, combo()[1]!]],
    ['fraction quantity', () => combo('a', 1.5)],
    ['negative quantity', () => combo('a', -1)],
    ['wrong offer', () => [combo()[0]!, { ...combo()[1]!, special: { ...combo()[1]!.special!, id: 'other' } }]],
    ['wrong version', () => combo().map(i => ({ ...i, special: { ...i.special!, version: 2 } }))],
    ['premium variant', () => [combo()[0]!, { ...combo()[1]!, variantId: 'premium' }]],
    ['unselected included choice', () => [combo()[0]!, { ...combo()[1]!, selectedOptions: [] }]],
    ['disallowed extra', () => [combo()[0]!, { ...combo()[1]!, selectedOptions: [...combo()[1]!.selectedOptions!, { optionId: 'premium', groupId: 'extra' }] }]],
    ['forged option ownership', () => [combo()[0]!, { ...combo()[1]!, selectedOptions: [{ optionId: 'vanilla', groupId: 'wrong' }] }]],
    ['duplicated options', () => [combo()[0]!, { ...combo()[1]!, selectedOptions: [...combo()[1]!.selectedOptions!, ...combo()[1]!.selectedOptions!] }]],
    ['reward component', () => [{ ...combo()[0]!, isFreeReward: true }, combo()[1]!]],
  ] as const)('rejects %s', (_name, make) => expect(() => evaluate(make())).toThrow());
  it.each(['isSoldOut', 'isComingSoon', 'isStaffOnly', 'isPosOnly'] as const)('rejects %s product', field => {
    const data = catalog(); data.products[0]![field] = true;
    expect(() => evaluate(combo(), [offer], data)).toThrow();
  });
  it.each(['isActive','isAvailable'] as const)('rejects false %s', field => {
    const data = catalog(); data.products[0]![field] = false;
    expect(() => evaluate(combo(), [offer], data)).toThrow();
  });
  it('rejects delivery when one component is pickup only', () => {
    const data = catalog(); data.products[0]!.isPickupOnly = true;
    expect(() => evaluateSpecials(combo(), [offer], data, now, now, 'delivery')).toThrow('pickup only');
  });
  it('checks aggregate stock across multiple groups and ordinary lines', () => {
    const data = catalog(); data.products[0]!.stockCount = 2;
    expect(() => evaluate([...combo(), ...combo('b'), { productId: 'cookie', quantity: 1 }], [offer], data)).toThrow('quantity');
  });
  it('lowest markdown wins and never raises current normal effective price', () => {
    const markdown: SpecialOffer = { ...offer, id: 'mark', kind: 'markdown', slots: [offer.slots[0]!], priceCents: 500 };
    expect(evaluate([{ productId: 'cookie', quantity: 1 }], [markdown, { ...markdown, id: 'better', priceCents: 400 }])[0]!.specialSnapshot!.chargedUnitCents).toBe(400);
    expect(evaluate([{ productId: 'cookie', quantity: 1 }], [{ ...markdown, priceCents: 900 }])[0]!.specialSnapshot).toBeUndefined();
  });
  it('combo takes precedence over component markdown, ordinary cookie still gets markdown', () => {
    const markdown: SpecialOffer = { ...offer, id: 'mark', kind: 'markdown', slots: [offer.slots[0]!], priceCents: 100 };
    const result = evaluate([...combo(), { productId: 'cookie', quantity: 1 }], [offer, markdown]);
    expect(result.slice(0,2).reduce((n,i) => n+i.specialSnapshot!.chargedUnitCents,0)).toBe(1200);
    expect(result[2]!.specialSnapshot!.chargedUnitCents).toBe(100);
  });
  it('does not auto-pair ordinary components', () => {
    const items = combo().map(({ special: _s, ...rest }) => rest);
    expect(evaluate(items).every(i => !i.specialSnapshot)).toBe(true);
  });
  it('start inclusive, end exclusive, fulfillment must also be inside window', () => {
    expect(offerEligible(offer, new Date(offer.startsAt), new Date(offer.startsAt))).toBe(true);
    expect(offerEligible(offer, new Date(offer.endsAt), now)).toBe(false);
    expect(offerEligible(offer, now, new Date(offer.endsAt))).toBe(false);
    expect(offerStatus(offer, new Date('2026-10-08T00:00:00Z'))).toBe('scheduled');
    expect(offerStatus(offer, new Date(offer.endsAt))).toBe('ended');
    expect(() => evaluate(combo(), [{ ...offer, state: 'paused' }])).toThrow('paused');
  });
  it('rejects forged stored price snapshots', () => {
    const items = combo().map(i => ({ ...i, specialSnapshot: { ...i.special!, name: 'Forged', chargedUnitCents: 0, originalUnitCents: 0, extrasCents: 0 } }));
    expect(evaluate(items).reduce((n,i) => n+i.specialSnapshot!.chargedUnitCents,0)).toBe(1200);
  });
  it('integer allocations always sum to price, stable equal remainders', () => {
    for (let price=1;price<1500;price+=7) expect(allocateCents(price, [700,800,900]).reduce((a,b)=>a+b,0)).toBe(price);
    expect(allocateCents(5,[1,1,1])).toEqual([2,2,1]);
  });
});
describe('Historical grouped prices', () => {
  it('untouched combinations retain history; removing/replacing a component invalidates all of that group', () => {
    const stored = evaluate(combo());
    expect(preservedSpecialIndexes(stored, combo()).size).toBe(2);
    expect(preservedSpecialIndexes(stored, combo().slice(0,1)).size).toBe(0);
    expect(preservedSpecialIndexes(stored, [combo()[0]!, { ...combo()[1]!, variantId: 'premium' }]).size).toBe(0);
    expect(preservedSpecialIndexes(stored, combo('a',2)).size).toBe(0);
  });
});
