import { describe, expect, it, vi } from 'vitest';
vi.mock('@workspace/db', () => ({ db: {}, appPriceAgreementsTable: {}, customerProfilesTable: {} }));
import { summarizeSpecialReservations } from '../lib/specialResources.js';
describe('loyalty resource reservations', () => {
  const rows = [
    { id: 'a', cartHash: 'hash-a', snapshot: { prepared: { claimedLoyaltyPoints: 4, freeCoffeeRewardUsed: true, claimedRewardData: { id: 'claim-a' } } } },
    { id: 'b', cartHash: 'hash-b', snapshot: { prepared: { claimedLoyaltyPoints: 3, freeCoffeeRewardUsed: false, claimedRewardData: { id: 'claim-b' } } } },
  ];
  it('reserves wallet funds, coffees and claims across different baskets', () => {
    expect(summarizeSpecialReservations(rows)).toEqual({ points: 7, coffees: 1, claims: new Set(['claim-a','claim-b']) });
  });
  it('accepting an agreement excludes its own reservation, not another basket', () => {
    expect(summarizeSpecialReservations(rows, 'a')).toEqual({ points: 3, coffees: 0, claims: new Set(['claim-b']) });
  });
  it('requotes of the same canonical basket can reuse its resources', () => {
    expect(summarizeSpecialReservations(rows, undefined, 'hash-b')).toEqual({ points: 4, coffees: 1, claims: new Set(['claim-a']) });
  });
});
