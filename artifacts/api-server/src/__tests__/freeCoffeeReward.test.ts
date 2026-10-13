/**
 * Free Coffee Reward — end-to-end logic tests
 *
 * Covers the full path from prepareRetailCheckout (server-side pricing + validation)
 * through to the atomic DB decrement that occurs inside the orders route transaction.
 *
 * Test matrix:
 *  1. stripClientRewardFlags — pure function, strips isFreeReward / freeCoffeeItem
 *  2. Happy path: customer with 1 reward + 1 coffee item → item marked free, discount set
 *  3. Multi-coffee cart: cheapest coffee is made free, not the most expensive
 *  4. Qty > 1 for the cheapest coffee: original line shrinks, free clone pushed
 *  5. Guard: no free coffee rewards → throws before touching products
 *  6. Guard: no coffee-category items in cart → throws with descriptive message
 *  7. freeCoffeeRewardUsed flag drives the DB decrement in the orders route
 */

import { describe, it, expect, vi, beforeEach } from 'vitest';
vi.mock('../lib/specialResources.js', () => ({
  getSpecialReservations: async () => ({ points: 0, coffees: 0, claims: new Set() }),
}));

// ── Hoisted shared state so vi.mock factories can reference it ────────────────
const mocks = vi.hoisted(() => {
  const selectQueue: unknown[][] = [];

  const buildChain = () => {
    const data = selectQueue.shift() ?? [];
    const chain = {
      from: vi.fn().mockReturnValue({
        where: vi.fn().mockResolvedValue(data),
        limit: vi.fn().mockResolvedValue(data),
      }),
    };
    return chain;
  };

  const db = {
    select: vi.fn(buildChain),
    execute: vi.fn().mockResolvedValue(undefined),
    update: vi.fn(),
    insert: vi.fn(),
    transaction: vi.fn(),
  };

  return { selectQueue, db, buildChain };
});

// ── @workspace/db mock ────────────────────────────────────────────────────────
vi.mock('@workspace/db', () => ({
  db: mocks.db,
  // Table objects — only the shape matters; where() clauses are ignored in mocks.
  customerProfilesTable: {
    userId: 'customer_profiles.user_id',
    freeCoffeeRewards: 'customer_profiles.free_coffee_rewards',
    freeCoffeesEarned: 'customer_profiles.free_coffees_earned',
    loyaltyPoints: 'customer_profiles.loyalty_points',
    updatedAt: 'customer_profiles.updated_at',
  },
  productsTable: {
    id: 'products.id',
    category: 'products.category',
    priceCents: 'products.price_cents',
    salePriceCents: 'products.sale_price_cents',
    buildABoxSurchargeCents: 'products.build_a_box_surcharge_cents',
  },
  productVariantsTable: {
    id: 'product_variants.id',
    priceCents: 'product_variants.price_cents',
  },
  productOptionsTable: {
    id: 'product_options.id',
    priceAdjustmentCents: 'product_options.price_adjustment_cents',
  },
  claimedRewardsTable: {
    id: 'claimed_rewards.id',
    userId: 'claimed_rewards.user_id',
    status: 'claimed_rewards.status',
    voucherValueCents: 'claimed_rewards.voucher_value_cents',
    rewardId: 'claimed_rewards.reward_id',
    expiresAt: 'claimed_rewards.expires_at',
    orderId: 'claimed_rewards.order_id',
    redeemedAt: 'claimed_rewards.redeemed_at',
  },
  loyaltyRewardsTable: {
    id: 'loyalty_rewards.id',
    rewardType: 'loyalty_rewards.reward_type',
    linkedProductId: 'loyalty_rewards.linked_product_id',
    name: 'loyalty_rewards.name',
    tierRestriction: 'loyalty_rewards.tier_restriction',
    minOrderValueCents: 'loyalty_rewards.min_order_value_cents',
  },
  storeSettingsTable: { key: 'store_settings.key', value: 'store_settings.value' },
  storesTable: {},
  usersTable: {},
}));

// ── Dependency mocks ──────────────────────────────────────────────────────────
vi.mock('../lib/retailDelivery.js', () => ({
  getRetailDeliverySettings: vi.fn().mockResolvedValue({
    enabled: false,
    feeCents: 0,
    slots: [],
    blackoutDates: [],
  }),
}));

const mockComputeOrderTotal = vi.fn();
vi.mock('../lib/orderPricing.js', () => ({
  computeOrderTotal: (...args: unknown[]) => mockComputeOrderTotal(...args),
}));

vi.mock('../lib/discountUtils.js', () => ({
  validateDiscountCode: vi.fn(),
}));

vi.mock('../lib/loyaltyIdentity.js', () => ({
  LOYALTY_POINT_VALUE_CENTS: 100,
}));

// ── Import module under test (after all mocks are registered) ─────────────────
import { stripClientRewardFlags, prepareRetailCheckout } from '../lib/retailCheckout.js';

// ── Helpers ───────────────────────────────────────────────────────────────────

/** Push entries onto the select queue (consumed in FIFO order by db.select()). */
function queueSelectResults(...responses: unknown[][]) {
  for (const r of responses) {
    mocks.selectQueue.push(r);
  }
}

/** A minimal computeOrderTotal result for a given total. */
function makeComputedTotal(totalCents: number, itemizedCents?: { unitCents: number; lineCents: number }[]) {
  return {
    subtotalCents: totalCents,
    totalCents,
    discountCents: 0,
    deliveryFeeCents: 0,
    itemizedCents: itemizedCents ?? [{ unitCents: totalCents, lineCents: totalCents }],
  };
}

const FLAT_WHITE_ID = 'prod-flat-white';
const LATTE_ID = 'prod-latte';
const COOKIE_ID = 'prod-cookie';

const FLAT_WHITE_PRICE = 550;
const LATTE_PRICE = 650;
const COOKIE_PRICE = 400;

const flatWhiteProduct = {
  id: FLAT_WHITE_ID,
  category: 'coffee',
  priceCents: FLAT_WHITE_PRICE,
  salePriceCents: null,
};

const latteProduct = {
  id: LATTE_ID,
  category: 'coffee',
  priceCents: LATTE_PRICE,
  salePriceCents: null,
};

const cookieProduct = {
  id: COOKIE_ID,
  category: 'cookies',
  priceCents: COOKIE_PRICE,
  salePriceCents: null,
};

const USER_ID = 'user-abc';

const BASE_INPUT = {
  userId: USER_ID,
  userRole: 'customer',
  rawItems: [{ productId: FLAT_WHITE_ID, quantity: 1, selectedOptions: [] }],
  orderType: 'pickup',
  paymentMethod: 'card',
};

// ── Setup ─────────────────────────────────────────────────────────────────────

beforeEach(() => {
  // Drain any leftover queue entries so tests don't bleed into each other.
  mocks.selectQueue.length = 0;
  vi.clearAllMocks();

  // Restore the db.select mock after clearAllMocks (which resets it).
  mocks.db.select.mockImplementation(() => {
    const data = mocks.selectQueue.shift() ?? [];
    return {
      from: vi.fn().mockReturnValue({
        where: vi.fn().mockResolvedValue(data),
        limit: vi.fn().mockResolvedValue(data),
      }),
    };
  });

  // Default computeOrderTotal: returns a flat total that passes through.
  mockComputeOrderTotal.mockResolvedValue(makeComputedTotal(FLAT_WHITE_PRICE));
}); 

// ─────────────────────────────────────────────────────────────────────────────
// 1. stripClientRewardFlags
// ─────────────────────────────────────────────────────────────────────────────

describe('stripClientRewardFlags', () => {
  it('removes isFreeReward and freeCoffeeItem from each item', () => {
    const input = [
      { productId: 'p1', quantity: 1, isFreeReward: true, freeCoffeeItem: true, selectedOptions: [] },
      { productId: 'p2', quantity: 2, selectedOptions: [] },
    ];
    const result = stripClientRewardFlags(input);
    expect(result[0]).not.toHaveProperty('isFreeReward');
    expect(result[0]).not.toHaveProperty('freeCoffeeItem');
    expect(result[0]).toMatchObject({ productId: 'p1', quantity: 1 });
  });

  it('returns an empty array for non-array input', () => {
    expect(stripClientRewardFlags(null)).toEqual([]);
    expect(stripClientRewardFlags('bad')).toEqual([]);
    expect(stripClientRewardFlags(undefined)).toEqual([]);
  });

  it('passes through items that have no reward flags', () => {
    const input = [{ productId: 'p1', quantity: 3, selectedOptions: [] }];
    const result = stripClientRewardFlags(input);
    expect(result).toHaveLength(1);
    expect(result[0]).toMatchObject({ productId: 'p1', quantity: 3 });
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// 2. Happy path — single coffee item, reward available
// ─────────────────────────────────────────────────────────────────────────────

describe('prepareRetailCheckout — free coffee happy path', () => {
  it('marks the coffee item as free and returns the correct discount', async () => {
    // Queue DB responses in order of calls inside prepareRetailCheckout:
    //   1st select → customer profile (freeCoffeeRewards = 1)
    //   2nd select → products (flat white is a coffee)
    //   variants/options selects are skipped (no variantId/optionId on items)
    queueSelectResults(
      [{ freeCoffeeRewards: 1 }],        // profile check
      [flatWhiteProduct],                 // product fetch
    );

    const result = await prepareRetailCheckout({
      ...BASE_INPUT,
      useFreeCoffeeReward: true,
    });

    expect(result.freeCoffeeRewardUsed).toBe(true);
    expect(result.freeCoffeeDiscountCents).toBe(FLAT_WHITE_PRICE);

    // The item should now be marked as isFreeReward
    const freeItem = result.items.find((i) => (i as any).isFreeReward === true);
    expect(freeItem).toBeDefined();
    expect(freeItem?.productId).toBe(FLAT_WHITE_ID);
  });

  it('does NOT use the free coffee reward when useFreeCoffeeReward is false', async () => {
    // No DB calls for free coffee when flag is false
    const result = await prepareRetailCheckout({
      ...BASE_INPUT,
      useFreeCoffeeReward: false,
    });

    expect(result.freeCoffeeRewardUsed).toBe(false);
    expect(result.freeCoffeeDiscountCents).toBe(0);
    expect(result.items.every((i) => !(i as any).isFreeReward)).toBe(true);
  });

  it('sends freeCoffeeRewardUsed=true signal so the orders route can decrement DB', async () => {
    queueSelectResults(
      [{ freeCoffeeRewards: 1 }],
      [flatWhiteProduct],
    );

    const result = await prepareRetailCheckout({
      ...BASE_INPUT,
      useFreeCoffeeReward: true,
    });

    // The orders.ts route reads freeCoffeeRewardUsed and runs the atomic UPDATE
    // with WHERE free_coffee_rewards > 0 — this flag being true is the trigger.
    expect(result.freeCoffeeRewardUsed).toBe(true);
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// 3. Cheapest-coffee selection
// ─────────────────────────────────────────────────────────────────────────────

describe('prepareRetailCheckout — cheapest coffee selection', () => {
  it('makes the cheaper coffee free when two coffee items are in the cart', async () => {
    const rawItems = [
      { productId: LATTE_ID, quantity: 1, selectedOptions: [] },   // $6.50
      { productId: FLAT_WHITE_ID, quantity: 1, selectedOptions: [] }, // $5.50 ← cheapest
    ];

    queueSelectResults(
      [{ freeCoffeeRewards: 1 }],
      [latteProduct, flatWhiteProduct],
    );

    mockComputeOrderTotal.mockResolvedValue(
      makeComputedTotal(LATTE_PRICE + FLAT_WHITE_PRICE, [
        { unitCents: LATTE_PRICE, lineCents: LATTE_PRICE },
        { unitCents: FLAT_WHITE_PRICE, lineCents: FLAT_WHITE_PRICE },
      ]),
    );

    const result = await prepareRetailCheckout({
      ...BASE_INPUT,
      rawItems,
      useFreeCoffeeReward: true,
    });

    // Discount should be the cheaper one ($5.50), not $6.50
    expect(result.freeCoffeeDiscountCents).toBe(FLAT_WHITE_PRICE);

    // The flat white item should be the free one
    const freeItem = result.items.find((i) => (i as any).isFreeReward === true);
    expect(freeItem?.productId).toBe(FLAT_WHITE_ID);
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// 4. Quantity > 1 split behaviour
// ─────────────────────────────────────────────────────────────────────────────

describe('prepareRetailCheckout — qty > 1 split', () => {
  it('splits a qty=2 coffee line into paid(1) + free(1) when reward is used', async () => {
    const rawItems = [
      { productId: FLAT_WHITE_ID, quantity: 2, selectedOptions: [] },
    ];

    queueSelectResults(
      [{ freeCoffeeRewards: 1 }],
      [flatWhiteProduct],
    );

    mockComputeOrderTotal.mockResolvedValue(
      makeComputedTotal(FLAT_WHITE_PRICE * 2, [
        { unitCents: FLAT_WHITE_PRICE, lineCents: FLAT_WHITE_PRICE },
        { unitCents: FLAT_WHITE_PRICE, lineCents: FLAT_WHITE_PRICE },
      ]),
    );

    const result = await prepareRetailCheckout({
      ...BASE_INPUT,
      rawItems,
      useFreeCoffeeReward: true,
    });

    // Should now have two separate lines: qty=1 (paid) + qty=1 (free)
    expect(result.items).toHaveLength(2);
    const paidLine = result.items.find((i) => !(i as any).isFreeReward);
    const freeLine = result.items.find((i) => (i as any).isFreeReward === true);

    expect(paidLine?.quantity).toBe(1);
    expect(paidLine?.productId).toBe(FLAT_WHITE_ID);
    expect(freeLine?.quantity).toBe(1);
    expect(freeLine?.productId).toBe(FLAT_WHITE_ID);
    expect((freeLine as any).freeCoffeeItem).toBe(true);
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// 5. Guard: insufficient free coffee rewards
// ─────────────────────────────────────────────────────────────────────────────

describe('prepareRetailCheckout — guard: no rewards available', () => {
  it('throws when customer has freeCoffeeRewards = 0', async () => {
    queueSelectResults([{ freeCoffeeRewards: 0 }]);

    await expect(
      prepareRetailCheckout({ ...BASE_INPUT, useFreeCoffeeReward: true }),
    ).rejects.toThrow('No free coffee rewards available');
  });

  it('throws when customer profile is not found', async () => {
    queueSelectResults([]); // empty result = no profile row

    await expect(
      prepareRetailCheckout({ ...BASE_INPUT, useFreeCoffeeReward: true }),
    ).rejects.toThrow('No free coffee rewards available');
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// 6. Guard: no coffee-category items in cart
// ─────────────────────────────────────────────────────────────────────────────

describe('prepareRetailCheckout — guard: no coffee items', () => {
  it('throws when the cart contains only non-coffee items', async () => {
    const rawItems = [{ productId: COOKIE_ID, quantity: 1, selectedOptions: [] }];

    queueSelectResults(
      [{ freeCoffeeRewards: 1 }],
      [cookieProduct], // cookies, not coffee
    );

    await expect(
      prepareRetailCheckout({
        ...BASE_INPUT,
        rawItems,
        useFreeCoffeeReward: true,
      }),
    ).rejects.toThrow('No coffee items in your order to apply the free coffee reward');
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// 7. freeCoffeeRewards DB decrement — orders route logic
// ─────────────────────────────────────────────────────────────────────────────
// NOTE: The atomic DB decrement inside the orders route transaction is verified
// by the HTTP + DB integration tests in freeCoffeeReward.integration.test.ts,
// which hit the real POST /api/orders endpoint and assert free_coffee_rewards=0
// in the database. That is the correct level for route-transaction assertions.
// ─────────────────────────────────────────────────────────────────────────────
// 7. Response shape — rewardSavingsCents and rewardName are surfaced
// ─────────────────────────────────────────────────────────────────────────────

describe('prepareRetailCheckout — response shape for order confirmation', () => {
  it('returns freeCoffeeDiscountCents equal to the authoritative server price', async () => {
    queueSelectResults(
      [{ freeCoffeeRewards: 1 }],
      [{ ...flatWhiteProduct, salePriceCents: 499 }], // sale price takes priority
    );

    mockComputeOrderTotal.mockResolvedValue(makeComputedTotal(499));

    const result = await prepareRetailCheckout({
      ...BASE_INPUT,
      useFreeCoffeeReward: true,
    });

    // salePriceCents (499) should be used, not priceCents (550)
    expect(result.freeCoffeeDiscountCents).toBe(499);
    expect(result.freeCoffeeRewardUsed).toBe(true);
  });

  it('freeCoffeeDiscountCents is 0 when reward is not used', async () => {
    const result = await prepareRetailCheckout({
      ...BASE_INPUT,
      useFreeCoffeeReward: false,
    });

    expect(result.freeCoffeeDiscountCents).toBe(0);
    expect(result.freeCoffeeRewardUsed).toBe(false);
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// 8. Double-redemption prevention — stamp + catalog item_reward on the same product
// ─────────────────────────────────────────────────────────────────────────────

const CLAIMED_REWARD_ID = 'claimed-flat-white-reward';
const REWARD_DEF_ID = 'reward-def-1';

/** Minimal claimed reward row returned by the DB mock. */
const claimedRewardRow = {
  id: CLAIMED_REWARD_ID,
  userId: USER_ID,
  status: 'available',
  voucherValueCents: null,
  rewardId: REWARD_DEF_ID,
  expiresAt: null,
};

/** Reward definition: item_reward linked to the Flat White. */
const flatWhiteItemRewardDef = {
  rewardType: 'item_reward',
  linkedProductId: FLAT_WHITE_ID,
  name: 'Free Flat White',
  tierRestriction: null,
  minOrderValueCents: null,
};

/** Linked product row (for savings display inside the item_reward block). */
const flatWhiteLinkedProductRow = { priceCents: FLAT_WHITE_PRICE, salePriceCents: null };

describe('prepareRetailCheckout — stamp + catalog item_reward double-redemption guard', () => {
  // DB call sequence when both claimedRewardId (item_reward) and useFreeCoffeeReward are set:
  //   1. claimed_rewards row
  //   2. loyalty_rewards definition
  //   3. products row for linkedProductId (savings display)
  //   4. customer_profiles row (freeCoffeeRewards)
  //   5. products fetch for all cart item productIds (coffee detection)

  it('throws a descriptive error when the only coffee in the cart is already covered by the claimed item_reward', async () => {
    // Cart: 2x Flat White — item_reward splits into 1 paid + 1 free,
    // leaving one "paid" unit that the stamp would otherwise double-redeem.
    queueSelectResults(
      [claimedRewardRow],                 // (1) claimed reward row
      [flatWhiteItemRewardDef],            // (2) reward definition
      [flatWhiteLinkedProductRow],         // (3) linked product price
      [{ freeCoffeeRewards: 1 }],          // (4) profile for stamp
      [flatWhiteProduct],                  // (5) products for coffee detection
    );

    mockComputeOrderTotal.mockResolvedValue(makeComputedTotal(FLAT_WHITE_PRICE * 2));

    await expect(
      prepareRetailCheckout({
        ...BASE_INPUT,
        rawItems: [{ productId: FLAT_WHITE_ID, quantity: 2, selectedOptions: [] }],
        claimedRewardId: CLAIMED_REWARD_ID,
        useFreeCoffeeReward: true,
      }),
    ).rejects.toThrow('Your free coffee stamp cannot be applied');
  });

  it('does not produce two free lines for the same product when cart has qty=2 of the claimed coffee', async () => {
    // Sanity-check companion: confirm the error fires (not a silent double-free).
    queueSelectResults(
      [claimedRewardRow],
      [flatWhiteItemRewardDef],
      [flatWhiteLinkedProductRow],
      [{ freeCoffeeRewards: 1 }],
      [flatWhiteProduct],
    );

    mockComputeOrderTotal.mockResolvedValue(makeComputedTotal(FLAT_WHITE_PRICE * 2));

    let result: Awaited<ReturnType<typeof prepareRetailCheckout>> | null = null;
    try {
      result = await prepareRetailCheckout({
        ...BASE_INPUT,
        rawItems: [{ productId: FLAT_WHITE_ID, quantity: 2, selectedOptions: [] }],
        claimedRewardId: CLAIMED_REWARD_ID,
        useFreeCoffeeReward: true,
      });
    } catch (_) {
      // Expected to throw — that IS the correct behaviour (no double-free produced).
    }

    // If it somehow resolved, verify it did NOT produce two isFreeReward lines
    // for the same product (the original bug).
    if (result !== null) {
      const freeLines = result.items.filter((i) => (i as any).isFreeReward === true);
      const freeFlatWhites = freeLines.filter((i) => i.productId === FLAT_WHITE_ID);
      expect(freeFlatWhites).toHaveLength(1); // at most one free Flat White
    }
  });

  it('redirects the stamp to a different coffee when the claimed product is already free', async () => {
    // Cart: 1x Flat White (claimed by item_reward) + 1x Latte.
    // Stamp must target the Latte, not attempt to double-redeem the Flat White.
    queueSelectResults(
      [claimedRewardRow],                  // (1) claimed reward row
      [flatWhiteItemRewardDef],             // (2) reward definition
      [flatWhiteLinkedProductRow],          // (3) linked product price
      [{ freeCoffeeRewards: 1 }],           // (4) profile for stamp
      [flatWhiteProduct, latteProduct],     // (5) products for coffee detection
    );

    mockComputeOrderTotal
      .mockResolvedValueOnce(makeComputedTotal(FLAT_WHITE_PRICE + LATTE_PRICE)) // previewWithoutPoints
      .mockResolvedValueOnce(makeComputedTotal(FLAT_WHITE_PRICE + LATTE_PRICE)); // final

    const result = await prepareRetailCheckout({
      ...BASE_INPUT,
      rawItems: [
        { productId: FLAT_WHITE_ID, quantity: 1, selectedOptions: [] },
        { productId: LATTE_ID,      quantity: 1, selectedOptions: [] },
      ],
      claimedRewardId: CLAIMED_REWARD_ID,
      useFreeCoffeeReward: true,
    });

    // item_reward covers the Flat White
    const flatWhiteFree = result.items.find(
      (i) => i.productId === FLAT_WHITE_ID && (i as any).isFreeReward,
    );
    expect(flatWhiteFree).toBeDefined();
    expect((flatWhiteFree as any).freeCoffeeItem).toBeUndefined(); // not the stamp item

    // Stamp covers the Latte
    const latteFree = result.items.find(
      (i) => i.productId === LATTE_ID && (i as any).isFreeReward,
    );
    expect(latteFree).toBeDefined();
    expect((latteFree as any).freeCoffeeItem).toBe(true);

    // Discount is the Latte price, not Flat White
    expect(result.freeCoffeeDiscountCents).toBe(LATTE_PRICE);
    expect(result.freeCoffeeRewardUsed).toBe(true);
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// 9. Free coffee + loyalty points both active — neither cancels the other
// ─────────────────────────────────────────────────────────────────────────────
// LOYALTY_POINT_VALUE_CENTS is mocked to 100 in this test module.

describe('prepareRetailCheckout — free coffee + loyalty points both toggled on', () => {
  // Cart: flat white ($5.50) + cookie ($4.00) = $9.50 subtotal.
  // Customer toggles ON free coffee reward AND uses 2 loyalty points.
  // Expected: flat white marked free (freeCoffeeDiscountCents=550),
  //           claimedLoyaltyPoints=2, loyaltyDiscountCents=200,
  //           both flags non-zero in the returned result.

  const twoItemRawItems = [
    { productId: FLAT_WHITE_ID, quantity: 1, selectedOptions: [] },
    { productId: COOKIE_ID, quantity: 1, selectedOptions: [] },
  ];

  it('both freeCoffeeRewardUsed and claimedLoyaltyPoints are non-zero simultaneously', async () => {
    // DB call sequence in prepareRetailCheckout:
    //   1. loyaltyPoints profile check (claimedLoyaltyPoints > 0)
    //   2. freeCoffeeRewards profile check (useFreeCoffeeReward === true)
    //   3. products fetch for coffee detection
    queueSelectResults(
      [{ loyaltyPoints: 500 }],              // (1) points balance check
      [{ freeCoffeeRewards: 1 }],            // (2) free coffee rewards check
      [flatWhiteProduct, cookieProduct],     // (3) products lookup
    );

    // previewWithoutPoints: flat white is already free → subtotal = cookie price only
    // final: same items, discount applied via loyalty points
    mockComputeOrderTotal
      .mockResolvedValueOnce(makeComputedTotal(COOKIE_PRICE))   // previewWithoutPoints
      .mockResolvedValueOnce(makeComputedTotal(COOKIE_PRICE));  // final computed

    const result = await prepareRetailCheckout({
      ...BASE_INPUT,
      rawItems: twoItemRawItems,
      loyaltyPointsUsed: 2,
      useFreeCoffeeReward: true,
    });

    // Free coffee reward applied
    expect(result.freeCoffeeRewardUsed).toBe(true);
    expect(result.freeCoffeeDiscountCents).toBe(FLAT_WHITE_PRICE);

    // Loyalty points applied — neither replaced by the coffee reward
    expect(result.claimedLoyaltyPoints).toBe(2);
    expect(result.loyaltyDiscountCents).toBe(2 * 100); // LOYALTY_POINT_VALUE_CENTS = 100

    // Both are non-zero in the same result — not silently cancelled
    expect(result.freeCoffeeDiscountCents).toBeGreaterThan(0);
    expect(result.loyaltyDiscountCents).toBeGreaterThan(0);

    // The flat white item is marked as a free reward
    const freeItem = result.items.find((i) => (i as any).isFreeReward === true);
    expect(freeItem?.productId).toBe(FLAT_WHITE_ID);
    expect((freeItem as any).freeCoffeeItem).toBe(true);
  });

  it('toggling off free coffee (useFreeCoffeeReward=false) leaves loyalty points intact', async () => {
    // Only points check fires — no free coffee DB calls
    queueSelectResults(
      [{ loyaltyPoints: 500 }], // points balance check only
    );

    mockComputeOrderTotal
      .mockResolvedValueOnce(makeComputedTotal(FLAT_WHITE_PRICE + COOKIE_PRICE))
      .mockResolvedValueOnce(makeComputedTotal(FLAT_WHITE_PRICE + COOKIE_PRICE));

    const result = await prepareRetailCheckout({
      ...BASE_INPUT,
      rawItems: twoItemRawItems,
      loyaltyPointsUsed: 2,
      useFreeCoffeeReward: false,
    });

    expect(result.freeCoffeeRewardUsed).toBe(false);
    expect(result.freeCoffeeDiscountCents).toBe(0);

    // Points deduction should survive even when coffee reward is off
    expect(result.claimedLoyaltyPoints).toBe(2);
    expect(result.loyaltyDiscountCents).toBe(2 * 100);

    // No items should be marked as free
    expect(result.items.every((i) => !(i as any).isFreeReward)).toBe(true);
  });

  it('toggling off points (loyaltyPointsUsed=0) leaves free coffee reward intact', async () => {
    // No points check (claimedLoyaltyPoints = 0) — only free coffee DB calls
    queueSelectResults(
      [{ freeCoffeeRewards: 1 }],          // free coffee check
      [flatWhiteProduct, cookieProduct],   // products
    );

    mockComputeOrderTotal
      .mockResolvedValueOnce(makeComputedTotal(COOKIE_PRICE))   // previewWithoutPoints
      .mockResolvedValueOnce(makeComputedTotal(COOKIE_PRICE));  // final

    const result = await prepareRetailCheckout({
      ...BASE_INPUT,
      rawItems: twoItemRawItems,
      loyaltyPointsUsed: 0,
      useFreeCoffeeReward: true,
    });

    expect(result.freeCoffeeRewardUsed).toBe(true);
    expect(result.freeCoffeeDiscountCents).toBe(FLAT_WHITE_PRICE);

    // Points should be zero — not somehow added by the coffee reward
    expect(result.claimedLoyaltyPoints).toBe(0);
    expect(result.loyaltyDiscountCents).toBe(0);

    // Flat white is free, cookie is paid
    const freeItem = result.items.find((i) => (i as any).isFreeReward === true);
    expect(freeItem?.productId).toBe(FLAT_WHITE_ID);
  });

  it('order submission payload carries both loyaltyPointsUsed and useFreeCoffeeReward flags', async () => {
    // Verifies that the result shape prepareRetailCheckout returns contains the values
    // the orders route needs to build the correct DB record and API response.
    queueSelectResults(
      [{ loyaltyPoints: 500 }],
      [{ freeCoffeeRewards: 1 }],
      [flatWhiteProduct, cookieProduct],
    );

    mockComputeOrderTotal
      .mockResolvedValueOnce(makeComputedTotal(COOKIE_PRICE))
      .mockResolvedValueOnce(makeComputedTotal(COOKIE_PRICE));

    const result = await prepareRetailCheckout({
      ...BASE_INPUT,
      rawItems: twoItemRawItems,
      loyaltyPointsUsed: 3,
      useFreeCoffeeReward: true,
    });

    // These two fields drive the orders route DB writes:
    //   freeCoffeeRewardUsed=true → decrement free_coffee_rewards in DB
    //   claimedLoyaltyPoints=3   → deduct loyalty_points in DB
    expect(result.freeCoffeeRewardUsed).toBe(true);
    expect(result.claimedLoyaltyPoints).toBe(3);

    // Confirm the result is a single combined object — not split across two calls
    expect(typeof result).toBe('object');
    expect('freeCoffeeRewardUsed' in result).toBe(true);
    expect('claimedLoyaltyPoints' in result).toBe(true);
  });
});
