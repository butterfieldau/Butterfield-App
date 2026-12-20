import { randomUUID } from 'crypto';
import { eq, sql } from 'drizzle-orm';
import {
  db,
  customerProfilesTable,
  loyaltyActivityLogTable,
  loyaltyTransactionsTable,
  usersTable,
} from '@workspace/db';

export const LOYALTY_POINT_VALUE_CENTS = 5;
export const LOYALTY_POINTS_PER_100_DOLLARS = 80;
export const LOYALTY_ELIGIBLE_SPEND_BLOCK_CENTS = 10_000;

/** Every eligible dollar earns 0.8 points: $100 earns 80 points ($4 value). */
export function calculateLoyaltyPointsForEligibleSpend(spendCents: number): number {
  return Math.floor(
    Math.max(0, Math.floor(Number(spendCents) || 0)) *
    LOYALTY_POINTS_PER_100_DOLLARS /
    LOYALTY_ELIGIBLE_SPEND_BLOCK_CENTS,
  );
}

export type LoyaltyTierKey = 'blue' | 'silver' | 'gold' | 'black';

type LoyaltyProfileRow = typeof customerProfilesTable.$inferSelect;

type LoyaltyActivityInput = {
  customerId: string;
  staffId?: string | null;
  loyaltyQrToken?: string | null;
  orderId?: string | null;
  activityType: string;
  pointsDelta?: number;
  coffeeStampsDelta?: number;
  freeCoffeeRewardsDelta?: number;
  description: string;
};

// Singleton — reset on failure so the next request retries.
let schemaReadyPromise: Promise<void> | null = null;

function generateLoyaltyToken(): string {
  return randomUUID().replace(/-/g, '').toUpperCase();
}

export function buildLoyaltyQrPayload(token?: string | null): string | null {
  if (!token) return null;
  return `BUTTERFIELD:LOYALTY:${token}`;
}

export function parseLoyaltyQrPayload(raw: string): { token?: string; userId?: string; referralCode?: string } | null {
  const value = String(raw ?? '').trim();
  if (!value) return null;

  if (value.startsWith('BUTTERFIELD:LOYALTY:')) {
    return { token: value.slice('BUTTERFIELD:LOYALTY:'.length).trim() || undefined };
  }

  if (value.startsWith('BUTTERFIELD:')) {
    const parts = value.split(':');
    if (parts.length >= 3) {
      return {
        userId: parts[1] || undefined,
        referralCode: parts.slice(2).join(':') || undefined,
      };
    }
  }

  // Legacy staff scanners may send the bare token.
  return { token: value };
}

async function execute(sqlStatements: string[]) {
  for (const statement of sqlStatements) {
    await db.execute(sql.raw(statement));
  }
}

export async function ensureLoyaltySchemaReady() {
  if (!schemaReadyPromise) {
    schemaReadyPromise = (async () => {
      try {
        // ── Add ALL columns that may be missing in production ──────────────────
        // This is idempotent — safe to run on every startup.
        await execute([
          // Core loyalty columns
          `ALTER TABLE customer_profiles ADD COLUMN IF NOT EXISTS loyalty_qr_token text`,
          `ALTER TABLE customer_profiles ADD COLUMN IF NOT EXISTS coffee_stamp_count integer NOT NULL DEFAULT 0`,
          `ALTER TABLE customer_profiles ADD COLUMN IF NOT EXISTS free_coffee_rewards integer NOT NULL DEFAULT 0`,
          // Extended profile columns that may be absent in older production DBs
          `ALTER TABLE customer_profiles ADD COLUMN IF NOT EXISTS total_visits integer NOT NULL DEFAULT 0`,
          `ALTER TABLE customer_profiles ADD COLUMN IF NOT EXISTS total_spent_cents integer NOT NULL DEFAULT 0`,
           `ALTER TABLE customer_profiles ADD COLUMN IF NOT EXISTS annual_tier_spend_cents integer NOT NULL DEFAULT 0`,
           `ALTER TABLE orders ADD COLUMN IF NOT EXISTS tier_eligible_spend_cents integer`,
           `ALTER TABLE orders ADD COLUMN IF NOT EXISTS refunded_eligible_spend_cents integer NOT NULL DEFAULT 0`,
          `ALTER TABLE customer_profiles ADD COLUMN IF NOT EXISTS delivery_address text`,
          `ALTER TABLE customer_profiles ADD COLUMN IF NOT EXISTS email_marketing_opt_in boolean NOT NULL DEFAULT false`,
          `ALTER TABLE customer_profiles ADD COLUMN IF NOT EXISTS pay_at_pickup_enabled boolean NOT NULL DEFAULT false`,
          `ALTER TABLE customer_profiles ADD COLUMN IF NOT EXISTS referred_by text`,
          `ALTER TABLE customer_profiles ADD COLUMN IF NOT EXISTS birthday text`,
          // Unique index on loyalty token
          `CREATE UNIQUE INDEX IF NOT EXISTS customer_profiles_loyalty_qr_token_unique_idx ON customer_profiles (loyalty_qr_token) WHERE loyalty_qr_token IS NOT NULL`,
          // Activity log table
          `CREATE TABLE IF NOT EXISTS loyalty_activity_log (
            id text PRIMARY KEY,
            customer_id text NOT NULL,
            staff_id text,
            loyalty_qr_token text,
            order_id text,
            activity_type text NOT NULL,
            points_delta integer NOT NULL DEFAULT 0,
            coffee_stamps_delta integer NOT NULL DEFAULT 0,
            free_coffee_rewards_delta integer NOT NULL DEFAULT 0,
            description text NOT NULL,
            created_at timestamp NOT NULL DEFAULT now()
          )`,
          // Add staff_id column to existing activity log tables (idempotent)
          `ALTER TABLE loyalty_activity_log ADD COLUMN IF NOT EXISTS staff_id text`,
          // Reward type columns on loyalty_rewards (task #43)
          `ALTER TABLE loyalty_rewards ADD COLUMN IF NOT EXISTS reward_type text NOT NULL DEFAULT 'item_reward'`,
          `ALTER TABLE loyalty_rewards ADD COLUMN IF NOT EXISTS voucher_value_cents integer`,
          `ALTER TABLE loyalty_rewards ADD COLUMN IF NOT EXISTS linked_product_id text`,
          `ALTER TABLE loyalty_rewards ADD COLUMN IF NOT EXISTS staff_redeemable boolean NOT NULL DEFAULT false`,
          `ALTER TABLE loyalty_rewards ADD COLUMN IF NOT EXISTS customer_redeemable boolean NOT NULL DEFAULT true`,
          // Claimed rewards table (task #43)
          `CREATE TABLE IF NOT EXISTS claimed_rewards (
            id text PRIMARY KEY,
            user_id text NOT NULL,
            reward_id text NOT NULL,
            status text NOT NULL DEFAULT 'available',
            claimed_at timestamp NOT NULL DEFAULT now(),
            redeemed_at timestamp,
            order_id text,
            points_spent integer NOT NULL,
            voucher_value_cents integer
          )`,
          `ALTER TABLE claimed_rewards ADD COLUMN IF NOT EXISTS expires_at timestamp`,
          `CREATE INDEX IF NOT EXISTS claimed_rewards_user_id_idx ON claimed_rewards (user_id)`,
          `CREATE INDEX IF NOT EXISTS claimed_rewards_status_idx ON claimed_rewards (status)`,
          // Claim expiry window per reward (task #46)
          `ALTER TABLE loyalty_rewards ADD COLUMN IF NOT EXISTS claim_expiry_days integer`,
          // Per-customer coffee stamp goal (6 = legacy pre-July-2026; 9 = new from July 1 2026)
          `ALTER TABLE customer_profiles ADD COLUMN IF NOT EXISTS coffee_stamp_goal integer NOT NULL DEFAULT 6`,
        ]);

        // Backfill: generate QR tokens for any profile that is missing one.
        const profiles = await db.select({
          userId: customerProfilesTable.userId,
          loyaltyQrToken: customerProfilesTable.loyaltyQrToken,
        }).from(customerProfilesTable);

        for (const profile of profiles) {
          if (!profile.loyaltyQrToken) {
            await db.update(customerProfilesTable)
              .set({ loyaltyQrToken: generateLoyaltyToken(), updatedAt: new Date() })
              .where(eq(customerProfilesTable.userId, profile.userId));
          }
        }
      } catch (err) {
        // Reset so the next request retries rather than caching a permanent failure.
        schemaReadyPromise = null;
        throw err;
      }
    })();
  }

  return schemaReadyPromise;
}

export async function getOrCreateCustomerLoyaltyProfile(userId: string, fallbackName?: string) {
  await ensureLoyaltySchemaReady();

  let [profile] = await db.select().from(customerProfilesTable).where(eq(customerProfilesTable.userId, userId));
  if (!profile) {
    const [userRow] = await db.select({ name: usersTable.name }).from(usersTable).where(eq(usersTable.id, userId));
    const token = generateLoyaltyToken();
    const nameSeed = fallbackName ?? userRow?.name ?? 'Customer';
    await db.insert(customerProfilesTable).values({
      userId,
      loyaltyPoints: 0,
      loyaltyTier: 'blue',
      referralCode: nameSeed.replace(/\s+/g, '').toUpperCase().slice(0, 4) + token.slice(0, 4),
      loyaltyQrToken: token,
      coffeeStampCount: 0,
      freeCoffeeRewards: 0,
      stampCount: 0,
      freeCoffeesEarned: 0,
    });
    [profile] = await db.select().from(customerProfilesTable).where(eq(customerProfilesTable.userId, userId));
  }

  // Self-heal: ensure QR token is always present.
  if (!profile.loyaltyQrToken) {
    const token = generateLoyaltyToken();
    await db.update(customerProfilesTable)
      .set({ loyaltyQrToken: token, updatedAt: new Date() })
      .where(eq(customerProfilesTable.userId, userId));
    profile = { ...profile, loyaltyQrToken: token } as LoyaltyProfileRow;
  }

  // Sync legacy stamp/reward mirrors so both column pairs are always identical.
  // Canonical source of truth is coffeeStampCount/freeCoffeeRewards.
  const updates: Record<string, any> = {};
  const resolvedStampCount = Math.max(profile.coffeeStampCount ?? 0, profile.stampCount ?? 0);
  const resolvedFreeCoffeeRewards = Math.max(profile.freeCoffeeRewards ?? 0, profile.freeCoffeesEarned ?? 0);
  if ((profile.coffeeStampCount ?? 0) !== resolvedStampCount || (profile.stampCount ?? 0) !== resolvedStampCount) {
    updates.coffeeStampCount = resolvedStampCount;
    updates.stampCount = resolvedStampCount;
  }
  if ((profile.freeCoffeeRewards ?? 0) !== resolvedFreeCoffeeRewards || (profile.freeCoffeesEarned ?? 0) !== resolvedFreeCoffeeRewards) {
    updates.freeCoffeeRewards = resolvedFreeCoffeeRewards;
    updates.freeCoffeesEarned = resolvedFreeCoffeeRewards;
  }
  if (Object.keys(updates).length > 0) {
    updates.updatedAt = new Date();
    await db.update(customerProfilesTable)
      .set(updates)
      .where(eq(customerProfilesTable.userId, userId));
    profile = { ...profile, ...updates } as LoyaltyProfileRow;
  }

  return profile;
}

export async function logLoyaltyActivity(input: LoyaltyActivityInput) {
  await ensureLoyaltySchemaReady();
  await db.insert(loyaltyActivityLogTable).values({
    id: randomUUID(),
    customerId: input.customerId,
    staffId: input.staffId ?? null,
    loyaltyQrToken: input.loyaltyQrToken ?? null,
    orderId: input.orderId ?? null,
    activityType: input.activityType,
    pointsDelta: input.pointsDelta ?? 0,
    coffeeStampsDelta: input.coffeeStampsDelta ?? 0,
    freeCoffeeRewardsDelta: input.freeCoffeeRewardsDelta ?? 0,
    description: input.description,
  });
}

export async function applyCoffeeStamps(params: {
  userId: string;
  stampsToAdd: number;
  source: 'in_app_order' | 'staff_scan';
  staffId?: string | null;
  orderId?: string | null;
  description: string;
}) {
  const stampsToAdd = Math.max(0, Math.floor(params.stampsToAdd));
  if (stampsToAdd <= 0) {
    return { customerName: 'Customer', stampCount: 0, freeCoffeeRewards: 0, earnedFree: false, pointsDelta: 0, loyaltyQrToken: null };
  }

  const FREE_COFFEE_CAP = 7;

  const profile = await getOrCreateCustomerLoyaltyProfile(params.userId);
  const stampGoal = Number(profile.coffeeStampGoal ?? 6);
  const baseStampCount = Number(profile.coffeeStampCount ?? profile.stampCount ?? 0);
  const baseRewards = Number(profile.freeCoffeeRewards ?? profile.freeCoffeesEarned ?? 0);
  const totalStamps = baseStampCount + stampsToAdd;
  const earnedFree = Math.floor(totalStamps / stampGoal);
  const nextStampCount = totalStamps % stampGoal;
  // Cap free coffee rewards at FREE_COFFEE_CAP — if already at or above the cap,
  // no additional rewards are issued. Stamps still accumulate normally so progress
  // toward the next coffee is preserved. The cap is enforced via a LEAST() in the
  // DB UPDATE so concurrent requests cannot race past it.
  const uncappedNextRewards = baseRewards + earnedFree;
  const nextRewards = Math.min(uncappedNextRewards, FREE_COFFEE_CAP);
  const cappedEarnedFree = nextRewards - baseRewards; // may be 0 if already at cap

  const [userRow] = await db.select({ name: usersTable.name }).from(usersTable).where(eq(usersTable.id, params.userId));

  await db.execute(sql`
    UPDATE customer_profiles
    SET coffee_stamp_count  = ${nextStampCount},
        free_coffee_rewards = LEAST(free_coffee_rewards + ${cappedEarnedFree}, ${FREE_COFFEE_CAP}),
        stamp_count         = ${nextStampCount},
        free_coffees_earned = LEAST(free_coffees_earned + ${cappedEarnedFree}, ${FREE_COFFEE_CAP}),
        updated_at          = now()
    WHERE user_id = ${params.userId}
  `);

  const description = cappedEarnedFree > 0
    ? `${params.description} — ${cappedEarnedFree} free coffee reward${cappedEarnedFree > 1 ? 's' : ''} earned`
    : params.description;

  await logLoyaltyActivity({
    customerId: params.userId,
    staffId: params.staffId ?? null,
    loyaltyQrToken: profile.loyaltyQrToken,
    orderId: params.orderId ?? null,
    activityType: params.source,
    pointsDelta: 0,
    coffeeStampsDelta: stampsToAdd,
    freeCoffeeRewardsDelta: cappedEarnedFree,
    description,
  });

  if (cappedEarnedFree > 0) {
    await db.insert(loyaltyTransactionsTable).values({
      id: randomUUID(),
      userId: params.userId,
      points: 0,
      type: 'bonus',
      description: `Free coffee reward earned (${nextRewards} available)`,
      referenceId: params.orderId ?? null,
    });
  }

  return {
    customerName: userRow?.name ?? 'Customer',
    stampCount: nextStampCount,
    freeCoffeeRewards: nextRewards,
    earnedFree: cappedEarnedFree > 0,
    pointsDelta: 0,
    loyaltyQrToken: profile.loyaltyQrToken,
  };
}

export async function reverseCoffeeStamps(params: {
  userId: string;
  stampsToRemove: number;
  source: 'order_cancel' | 'order_refund';
  staffId?: string | null;
  orderId?: string | null;
  description: string;
}) {
  const stampsToRemove = Math.max(0, Math.floor(params.stampsToRemove));
  if (stampsToRemove <= 0) {
    return { stampCount: 0, freeCoffeeRewards: 0, removedFreeRewards: 0, loyaltyQrToken: null };
  }

  const profile = await getOrCreateCustomerLoyaltyProfile(params.userId);
  const stampGoal = Number(profile.coffeeStampGoal ?? 6);
  const baseStampCount = Number(profile.coffeeStampCount ?? profile.stampCount ?? 0);
  const baseRewards = Number(profile.freeCoffeeRewards ?? profile.freeCoffeesEarned ?? 0);
  const currentStampValue = baseStampCount + (baseRewards * stampGoal);
  const nextStampValue = Math.max(0, currentStampValue - stampsToRemove);
  const nextRewards = Math.floor(nextStampValue / stampGoal);
  const nextStampCount = nextStampValue % stampGoal;
  const removedFreeRewards = Math.max(0, baseRewards - nextRewards);
  const effectiveRemovedStamps = Math.min(stampsToRemove, currentStampValue);

  await db.update(customerProfilesTable)
    .set({
      coffeeStampCount: nextStampCount,
      freeCoffeeRewards: nextRewards,
      stampCount: nextStampCount,
      freeCoffeesEarned: nextRewards,
      updatedAt: new Date(),
    })
    .where(eq(customerProfilesTable.userId, params.userId));

  const description = removedFreeRewards > 0
    ? `${params.description} — ${removedFreeRewards} free coffee reward${removedFreeRewards > 1 ? 's' : ''} reversed`
    : params.description;

  await logLoyaltyActivity({
    customerId: params.userId,
    staffId: params.staffId ?? null,
    loyaltyQrToken: profile.loyaltyQrToken,
    orderId: params.orderId ?? null,
    activityType: params.source,
    pointsDelta: 0,
    coffeeStampsDelta: -effectiveRemovedStamps,
    freeCoffeeRewardsDelta: -removedFreeRewards,
    description,
  });

  if (removedFreeRewards > 0) {
    await db.insert(loyaltyTransactionsTable).values({
      id: randomUUID(),
      userId: params.userId,
      points: 0,
      type: 'redeem',
      description: `Free coffee reward reversed (${nextRewards} available)`,
      referenceId: params.orderId ?? null,
    });
  }

  return {
    stampCount: nextStampCount,
    freeCoffeeRewards: nextRewards,
    removedFreeRewards,
    loyaltyQrToken: profile.loyaltyQrToken,
  };
}

export async function recordLoyaltyPoints(params: {
  userId: string;
  pointsDelta: number;
  orderId?: string | null;
  description: string;
}) {
  const pointsDelta = Math.trunc(params.pointsDelta);
  if (!pointsDelta) return;

  const profile = await getOrCreateCustomerLoyaltyProfile(params.userId);
  await db.update(customerProfilesTable)
    .set({
      loyaltyPoints: sql`${customerProfilesTable.loyaltyPoints} + ${pointsDelta}`,
      updatedAt: new Date(),
    })
    .where(eq(customerProfilesTable.userId, params.userId));

  await db.insert(loyaltyTransactionsTable).values({
    id: randomUUID(),
    userId: params.userId,
    points: pointsDelta,
    type: pointsDelta >= 0 ? 'earn' : 'redeem',
    description: params.description,
    referenceId: params.orderId ?? null,
  });

  await logLoyaltyActivity({
    customerId: params.userId,
    loyaltyQrToken: profile.loyaltyQrToken,
    orderId: params.orderId ?? null,
    activityType: pointsDelta >= 0 ? 'points_earn' : 'points_redeem',
    pointsDelta,
    coffeeStampsDelta: 0,
    freeCoffeeRewardsDelta: 0,
    description: params.description,
  });
}

/** Commit an order's wallet change and audit rows with the order itself. */
export async function recordOrderPointChange(
  tx: Parameters<Parameters<typeof db.transaction>[0]>[0],
  params: { userId: string; orderId: string; pointsDelta: number; description: string },
) {
  const points = Math.trunc(params.pointsDelta);
  if (!points) return;
  const updated = await tx.execute(sql`
    UPDATE customer_profiles
    SET loyalty_points = loyalty_points + ${points}, updated_at = now()
    WHERE user_id = ${params.userId}
      AND loyalty_points + ${points} >= 0
    RETURNING user_id
  `);
  if (!updated.rows.length) throw new Error('LOYALTY_WALLET_UNAVAILABLE');
  await tx.insert(loyaltyTransactionsTable).values({
    id: randomUUID(), userId: params.userId, points,
    type: points > 0 ? 'earn' : 'redeem',
    description: params.description, referenceId: params.orderId,
  });
  await tx.insert(loyaltyActivityLogTable).values({
    id: randomUUID(), customerId: params.userId, orderId: params.orderId,
    activityType: points > 0 ? 'points_earn' : 'points_redeem',
    pointsDelta: points, coffeeStampsDelta: 0, freeCoffeeRewardsDelta: 0,
    description: params.description,
  });
}

export async function syncLegacyLoyaltyBalance(userId: string) {
  const profile = await getOrCreateCustomerLoyaltyProfile(userId);
  const updates: Record<string, any> = {};
  if ((profile.coffeeStampCount ?? 0) !== (profile.stampCount ?? 0)) updates.stampCount = profile.coffeeStampCount ?? 0;
  if ((profile.freeCoffeeRewards ?? 0) !== (profile.freeCoffeesEarned ?? 0)) updates.freeCoffeesEarned = profile.freeCoffeeRewards ?? 0;
  if (Object.keys(updates).length > 0) {
    updates.updatedAt = new Date();
    await db.update(customerProfilesTable)
      .set(updates)
      .where(eq(customerProfilesTable.userId, userId));
  }
  return getOrCreateCustomerLoyaltyProfile(userId);
}
