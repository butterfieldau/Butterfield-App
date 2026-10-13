import { beforeEach, describe, expect, it, vi } from 'vitest';
const m = vi.hoisted(() => ({ enabled: true }));
vi.mock('@workspace/db', () => ({
  db: { select: () => ({ from: () => ({ where: async () => [{ value: String(m.enabled) }] }) }) },
  appSpecialsTable: {}, storeSettingsTable: { key: 'key' },
  productsTable: {}, productVariantsTable: {}, productOptionsTable: {}, productOptionGroupsTable: {}, productCategoriesTable: {}, storesTable: {}, storeOpeningHoursTable: {},
}));
vi.mock('../lib/retailCheckout.js', () => ({
  stripClientRewardFlags: (items: any[]) => items.map(({ specialSnapshot: _s, isFreeReward: _r, ...rest }) => rest),
}));
import { evaluatedAppItems } from '../lib/appSpecials.js';
beforeEach(() => { m.enabled = true; });
describe('server-established channel isolation', () => {
  const regular = [{ productId: 'cookie', quantity: 1, source: 'customer_app', specialSnapshot: { chargedUnitCents: 0 } }];
  const combination = [{ productId: 'cookie', quantity: 1, special: { id: 'weekend', version: 1, groupId: 'a', slotId: 'cookie' } }];
  it.each(['staff','director','master','manager','wholesale','shop_display'])('no special pricing for %s even with forged source', async role => {
    expect(await evaluatedAppItems(regular, { source: 'customer_app', type: 'pickup' }, role)).toBeUndefined();
    await expect(evaluatedAppItems(combination, { source: 'customer_app' }, role)).rejects.toThrow('only');
  });
  it('table checkout cannot opt in by lying about source', async () => {
    expect(await evaluatedAppItems(regular, { orderType: 'table', source: 'customer_app' }, 'customer')).toBeUndefined();
    await expect(evaluatedAppItems(combination, { type: 'table' }, 'customer')).rejects.toThrow('only');
  });
  it('default-off server control leaves normal items alone and rejects new deals', async () => {
    m.enabled = false;
    expect(await evaluatedAppItems(regular, { source: 'customer_app' }, 'customer')).toBeUndefined();
    await expect(evaluatedAppItems(combination, {}, 'customer')).rejects.toThrow('disabled');
  });
});
