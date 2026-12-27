import { Router } from 'express';
import { randomUUID } from 'crypto';
import bcrypt from 'bcryptjs';

// ── Per-ticket stamp cap (in-memory, keyed by client ticket UUID) ─────────────
// Deterministic guard that prevents over-tapping without requiring server-side
// ticket state in the DB. Survives normal shift durations; resets on restart.
const posTicketStampCache = new Map<string, { stampsIssued: number; expiresAt: number }>();
// Prune expired entries every 30 minutes so the Map doesn't grow unbounded
const _stampCachePruner = setInterval(() => {
  const now = Date.now();
  for (const [key, val] of posTicketStampCache.entries()) {
    if (val.expiresAt < now) posTicketStampCache.delete(key);
  }
}, 30 * 60 * 1000);
if (typeof _stampCachePruner.unref === 'function') _stampCachePruner.unref();

/**
 * Compute a stable fingerprint for an array of POS order items.
 * Sorts by productId+productName so item ordering doesn't matter.
 * Uses a simple djb2-style hash — not cryptographic, just collision-resistant
 * enough for a 3-minute dedup window within one register session.
 */
function computeSaleFingerprint(items: any[]): string {
  const parts = [...items]
    .map(i => `${String(i.productId ?? i.productName ?? '')}:${Number(i.quantity ?? 1)}`)
    .sort();
  const str = parts.join('|');
  let h = 5381;
  for (let i = 0; i < str.length; i++) {
    h = (Math.imul(h, 31) + str.charCodeAt(i)) | 0;
  }
  return String(h >>> 0);
}

/**
 * Build the fingerprint key used for DB-backed duplicate-sale detection.
 *
 * Key = `${registerSessionId}:${itemsHash}:${3-min-bucket}` so two requests
 * that share the same register session, the same set of items AND arrive
 * within the same 3-minute window produce an identical key.
 *
 * The key is stored in `pos_order_fingerprints` (PRIMARY KEY, UNIQUE).
 * PostgreSQL enforces uniqueness atomically, eliminating any TOCTOU race.
 */
function buildFingerprintKey(registerSessionId: string, items: any[]): string {
  const hash = computeSaleFingerprint(items);
  const bucket = Math.floor(Date.now() / (3 * 60 * 1000));
  return `${registerSessionId}:${hash}:${bucket}`;
}

import {
  db, ordersTable, customerProfilesTable, usersTable, productsTable,
  discountCodesTable, discountCodeUsagesTable, loyaltyActivityLogTable,
  claimedRewardsTable, loyaltyRewardsTable, loyaltyTransactionsTable,
  storeSettingsTable, loginHistoryTable, wholesaleOrdersTable,
} from '@workspace/db';
import { eq, and, desc, gte, sql, or, count, sum, inArray } from 'drizzle-orm';
import { requireAuth, requireRole } from '../middlewares/auth.js';
import {
  applyCoffeeStamps,
  calculateLoyaltyPointsForEligibleSpend,
  getOrCreateCustomerLoyaltyProfile,
  parseLoyaltyQrPayload,
  recordLoyaltyPoints,
  recordOrderPointChange,
  reverseCoffeeStamps,
  ensureLoyaltySchemaReady,
} from '../lib/loyaltyIdentity.js';
import { getCumulativeRefundEntitlement, refreshCustomerAnnualLoyaltyTier } from '../lib/loyaltyTierSettings.js';
import { ensureShopDisplaySchemaReady } from '../lib/ensureShopDisplaySchemaReady.js';
import { ensureStoreConfigSchemaReady } from '../lib/ensureStoreConfigSchemaReady.js';
import { validateDiscountCode } from '../lib/discountUtils.js';
import { normalizePosInviteContact, shouldSendPosSignupInvite } from '../lib/posCustomerInvite.js';
import { countCoffeeItemsFromOrderItems, getOutstandingCoffeeStampsForOrder } from '../lib/orderLoyaltyUtils.js';
import { generateOrderNumber } from '../lib/orderNumber.js';
import { recordAuditLog } from '../lib/auditLog.js';
import {
  addRegisterCashMovement,
  closeRegisterSession,
  dbUtcToIso,
  ensureRegisterSchemaReady,
  getOrCreateCurrentRegisterSession,
  getPendingAutoPrintReport,
  getRegisterSessionReport,
  getRegisterSettings,
  getCurrentRegisterSessionReportById,
  listCurrentRegisterRecentSessions,
  markRegisterSummaryPrinted,
  recordPosRefundEvent,
  roundCashToNearestFiveCents,
  setRegisterStartingFloat,
  startRegisterAutoCloseLoop,
  updateRegisterAutoCloseSetting,
} from '../lib/registers.js';
import { notifyDirectorsOfRegisterClosure } from '../lib/registerClosureNotification.js';
import {
  attachLinklySessionToOrder,
  cancelTransaction as cancelLinklyTransaction,
  getLinklyPublicConfig,
  getLinklyToken,
  getStoredLinklyTransaction,
  pairLinklyPinPad,
  recoverOrPollTransaction,
  runReprintReceiptAction,
  runSettlementAction,
  saveLinklyConfig,
  startPurchaseTransaction,
  startRefundTransaction,
  subscribeToLinklyTransaction,
} from '../lib/linklyCloud.js';

const router = Router();
router.use(requireAuth);
router.use(requireRole('staff', 'manager', 'director', 'master', 'shop_display'));
startRegisterAutoCloseLoop();

function getPublicBaseUrl(req: any): string | null {
  if (process.env.LINKLY_NOTIFICATION_BASE_URL) return process.env.LINKLY_NOTIFICATION_BASE_URL.replace(/\/+$/, '');
  if (process.env.EXPO_PUBLIC_DOMAIN) return `https://${process.env.EXPO_PUBLIC_DOMAIN}`;
  const domain = (process.env.REPLIT_DOMAINS ?? process.env.REPLIT_DEV_DOMAIN ?? '')
    .split(',')
    .map((value) => value.trim())
    .find(Boolean);
  if (domain) return `https://${domain}`;
  const host = req.headers?.['x-forwarded-host'] ?? req.headers?.host;
  if (!host) return null;
  const protocol = req.headers?.['x-forwarded-proto'] ?? 'https';
  return `${protocol}://${Array.isArray(host) ? host[0] : host}`;
}

function buildLinklyNotificationUrl(req: any, sessionId: string): string | null {
  const baseUrl = getPublicBaseUrl(req);
  return baseUrl ? `${baseUrl}/api/linkly/notifications/${encodeURIComponent(sessionId)}` : null;
}

function recordPosPinHistory(req: any, success: boolean, failReason: string | null, userId?: string | null, email?: string | null, role?: string | null) {
  const ip = (() => {
    const fwd = req.headers?.['x-forwarded-for'];
    if (Array.isArray(fwd)) return fwd[0] ?? req.ip ?? null;
    if (typeof fwd === 'string' && fwd.trim()) return fwd.split(',')[0]!.trim();
    return req.ip ?? req.socket?.remoteAddress ?? null;
  })();
  db.insert(loginHistoryTable).values({
    id: randomUUID(),
    userId: userId ?? null,
    email: email ?? null,
    role: role ?? null,
    success,
    failReason,
    ip,
    userAgent: req.headers?.['user-agent'] ?? null,
  }).catch(() => {});
}

// ── POS threshold helpers ─────────────────────────────────────────────────────
const POS_THRESHOLDS_SETTINGS_KEY = 'pos_thresholds';
const DEFAULT_POS_THRESHOLDS = { refundRequiresPin: false, discountPinThresholdCents: 0 };

async function getPosThresholds(): Promise<{ refundRequiresPin: boolean; discountPinThresholdCents: number }> {
  try {
    const [row] = await db.select().from(storeSettingsTable)
      .where(eq(storeSettingsTable.key, POS_THRESHOLDS_SETTINGS_KEY)).limit(1);
    if (!row?.value) return DEFAULT_POS_THRESHOLDS;
    return { ...DEFAULT_POS_THRESHOLDS, ...JSON.parse(row.value) };
  } catch {
    return DEFAULT_POS_THRESHOLDS;
  }
}

async function verifySupervisorPin(pin: string): Promise<boolean> {
  const rows = await db.execute(sql`
    SELECT sp.settings_pin_hash, sp.clock_pin
    FROM staff_profiles sp
    INNER JOIN users u ON u.id = sp.user_id
    WHERE u.role IN ('manager', 'director', 'master')
  `);
  const profiles = (rows as any).rows ?? (rows as any) ?? [];
  for (const row of profiles) {
    if (row.settings_pin_hash) {
      const valid = await bcrypt.compare(pin, row.settings_pin_hash);
      if (valid) return true;
    } else if (row.clock_pin) {
      const valid = await bcrypt.compare(pin, row.clock_pin);
      if (valid) return true;
    }
  }
  return false;
}

// ── Loyalty POS settings (birthday bonus multiplier, etc.) ─────────────────
const LOYALTY_POS_SETTINGS_KEY = 'loyalty_pos_settings';
const DEFAULT_BIRTHDAY_BONUS_MULTIPLIER = 2.0;

async function getLoyaltyPosSettings(): Promise<{ birthdayBonusMultiplier: number }> {
  try {
    const [row] = await db.select().from(storeSettingsTable)
      .where(eq(storeSettingsTable.key, LOYALTY_POS_SETTINGS_KEY)).limit(1);
    if (!row?.value) return { birthdayBonusMultiplier: DEFAULT_BIRTHDAY_BONUS_MULTIPLIER };
    const parsed = JSON.parse(row.value);
    const mult = Number(parsed?.birthdayBonusMultiplier);
    return {
      birthdayBonusMultiplier: Number.isFinite(mult) && mult >= 1
        ? mult
        : DEFAULT_BIRTHDAY_BONUS_MULTIPLIER,
    };
  } catch {
    return { birthdayBonusMultiplier: DEFAULT_BIRTHDAY_BONUS_MULTIPLIER };
  }
}

// ── Sequential invoice number (atomic, stored in store_settings) ──────────
// Uses a PostgreSQL upsert so two concurrent POS sales cannot receive the
// same number. The counter starts at 1 the first time it is used and
// increments monotonically. Format returned: "INV-0001" (zero-padded to 4).
const INVOICE_SEQ_KEY = 'invoice_number_seq';

async function getNextInvoiceNumber(): Promise<string> {
  const result = await db.execute(sql`
    INSERT INTO store_settings (key, value, updated_at)
    VALUES (${INVOICE_SEQ_KEY}, '1', now())
    ON CONFLICT (key) DO UPDATE
      SET value      = (CAST(store_settings.value AS integer) + 1)::text,
          updated_at = now()
    RETURNING value
  `);
  const rows = (result as any).rows ?? (result as any) ?? [];
  const seq = parseInt(String(rows[0]?.value ?? '1'), 10);
  return `INV-${String(seq).padStart(4, '0')}`;
}

// ── Schema migration (idempotent) ─────────────────────────────────────────
let posSchemaReady: Promise<void> | null = null;

async function ensurePosSchemaReady() {
  if (!posSchemaReady) {
    posSchemaReady = (async () => {
      try {
        // POS reads and writes the shared order contact/store columns, so it
        // must not rely on another route having initialized them first.
        await ensureStoreConfigSchemaReady();
        await ensureRegisterSchemaReady();
        await db.execute(sql.raw(
          `ALTER TABLE orders ADD COLUMN IF NOT EXISTS source text NOT NULL DEFAULT 'customer_app'`
        ));
        await db.execute(sql.raw(
          `ALTER TABLE orders ADD COLUMN IF NOT EXISTS staff_user_id text`
        ));
        await db.execute(sql.raw(
          `ALTER TABLE orders ADD COLUMN IF NOT EXISTS payment_method text`
        ));
        await db.execute(sql.raw(
          `ALTER TABLE orders ADD COLUMN IF NOT EXISTS tip_cents integer NOT NULL DEFAULT 0`
        ));
        await db.execute(sql.raw(
          `ALTER TABLE orders ADD COLUMN IF NOT EXISTS surcharge_cents integer NOT NULL DEFAULT 0`
        ));
        await db.execute(sql.raw(
          `ALTER TABLE orders ADD COLUMN IF NOT EXISTS split_payments jsonb`
        ));
        await db.execute(sql.raw(
          `ALTER TABLE orders ADD COLUMN IF NOT EXISTS invoice_number text`
        ));
        await db.execute(sql.raw(
          `ALTER TABLE orders ADD COLUMN IF NOT EXISTS refunded_eligible_spend_cents integer NOT NULL DEFAULT 0`
        ));
        // pos_surcharges table
        await db.execute(sql.raw(`
          CREATE TABLE IF NOT EXISTS pos_surcharges (
            id text PRIMARY KEY,
            name text NOT NULL,
            trigger_type text NOT NULL,
            trigger_value text NOT NULL,
            amount_type text NOT NULL,
            amount_value integer NOT NULL,
            is_active boolean NOT NULL DEFAULT true,
            created_at timestamptz NOT NULL DEFAULT now(),
            updated_at timestamptz NOT NULL DEFAULT now()
          )
        `));
        // ── Composite indexes on orders hot paths ─────────────────────────────
        // Serves: source='pos' + date range queries (history, summary, analytics)
        await db.execute(sql.raw(
          `CREATE INDEX IF NOT EXISTS idx_orders_source_created_at ON orders(source, created_at DESC)`
        ));
        // Serves: status-filtered POS order queue queries
        await db.execute(sql.raw(
          `CREATE INDEX IF NOT EXISTS idx_orders_status_source_created_at ON orders(status, source, created_at DESC)`
        ));
        // Serves: per-store analytics and shop-display queries
        await db.execute(sql.raw(
          `CREATE INDEX IF NOT EXISTS idx_orders_store_source_created_at ON orders(store_id, source, created_at DESC)`
        ));
        // Serves: register session history and cash-up reconciliation
        await db.execute(sql.raw(
          `CREATE INDEX IF NOT EXISTS idx_orders_register_session_created_at ON orders(register_session_id, created_at DESC)`
        ));
        // Serves: /director/pos/summary and /director/pos/transactions — a covering
        // index scoped to POS rows only (partial index) so Postgres can satisfy the
        // summary aggregate with an Index Only Scan (no heap fetch needed) and speed
        // up the transactions list even as row counts grow into the hundreds/day.
        await db.execute(sql.raw(
          `CREATE INDEX IF NOT EXISTS idx_orders_pos_covering ON orders(created_at DESC) INCLUDE (total_cents, status, payment_method, items) WHERE source = 'pos'`
        ));
      } catch (err) {
        posSchemaReady = null;
        throw err;
      }
    })();
  }
  return posSchemaReady;
}

async function fetchRegisterCashMovements(sessionId: string) {
  const rows = await db.execute(sql`
    SELECT
      m.id,
      m.movement_type,
      m.amount_cents,
      m.reason,
      TO_CHAR(m.created_at, 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') AS created_at_iso,
      m.created_by_user_id,
      creator.name AS created_by_name,
      m.approved_by_user_id,
      approver.name AS approved_by_name
    FROM register_cash_movements m
    LEFT JOIN users creator ON creator.id = m.created_by_user_id
    LEFT JOIN users approver ON approver.id = m.approved_by_user_id
    WHERE m.session_id = ${sessionId}
    ORDER BY m.created_at DESC
  `);
  return ((rows as any).rows ?? (rows as any) ?? []).map((row: any) => ({
    id: row.id,
    movementType: row.movement_type,
    amountCents: Number(row.amount_cents ?? 0),
    reason: row.reason ?? null,
    createdAt: row.created_at_iso ?? null,
    createdByUserId: row.created_by_user_id,
    createdByName: row.created_by_name ?? null,
    approvedByUserId: row.approved_by_user_id ?? null,
    approvedByName: row.approved_by_name ?? null,
  }));
}

async function buildCurrentRegisterResponse(user: { id: string; role: string }) {
  const [settings, session, pendingAutoPrintReport] = await Promise.all([
    getRegisterSettings(),
    getOrCreateCurrentRegisterSession(user.id),
    getPendingAutoPrintReport(user.id),
  ]);
  const [report, cashMovements, inAppRow, wholesaleRow] = await Promise.all([
    getRegisterSessionReport(session.id),
    fetchRegisterCashMovements(session.id),
    db.execute(sql`
      SELECT COUNT(*)::int AS count, COALESCE(SUM(total_cents), 0)::int AS revenue
      FROM orders
      WHERE source = 'customer_app'
        AND status NOT IN ('cancelled', 'refunded')
        AND created_at >= DATE_TRUNC('day', NOW() AT TIME ZONE 'Australia/Sydney') AT TIME ZONE 'Australia/Sydney' AT TIME ZONE 'UTC'
    `),
    db.execute(sql`
      SELECT COUNT(*)::int AS count, COALESCE(SUM(total_cents), 0)::int AS revenue
      FROM wholesale_orders
      WHERE status != 'cancelled'
        AND created_at >= DATE_TRUNC('day', NOW() AT TIME ZONE 'Australia/Sydney') AT TIME ZONE 'Australia/Sydney' AT TIME ZONE 'UTC'
    `),
  ]);
  const inApp = (inAppRow.rows[0] ?? {}) as { count: number; revenue: number };
  const ws    = (wholesaleRow.rows[0] ?? {}) as { count: number; revenue: number };
  return {
    session: report,
    cashEnabled: session.startingFloatCents !== null,
    autoCloseEnabled: settings.autoCloseEnabled,
    canEditAutoClose: ['manager', 'director', 'master'].includes(user.role),
    pendingAutoPrintReport,
    cashMovements,
    inAppOrders:      { count: Number(inApp.count ?? 0),  revenueCents: Number(inApp.revenue ?? 0) },
    wholesaleOrders:  { count: Number(ws.count ?? 0),     revenueCents: Number(ws.revenue ?? 0) },
  };
}

// ── Active Linkly sessions (POS) ──────────────────────────────────────────
const posActiveSessions = new Map<string, { deviceUserId: string; amountCents: number; createdAt: number }>();
setInterval(() => {
  const cutoff = Date.now() - 30 * 60 * 1000;
  for (const [id, s] of posActiveSessions.entries()) {
    if (s.createdAt < cutoff) posActiveSessions.delete(id);
  }
}, 5 * 60 * 1000);

// ── Helper: fetch available claimed rewards for a customer ─────────────────
async function fetchAvailableClaimedRewards(userId: string) {
  const rows = await db
    .select({
      id: claimedRewardsTable.id,
      rewardType: loyaltyRewardsTable.rewardType,
      rewardName: loyaltyRewardsTable.name,
      voucherValueCents: claimedRewardsTable.voucherValueCents,
    })
    .from(claimedRewardsTable)
    .innerJoin(loyaltyRewardsTable, eq(claimedRewardsTable.rewardId, loyaltyRewardsTable.id))
    .where(and(
      eq(claimedRewardsTable.userId, userId),
      inArray(claimedRewardsTable.status, ['available', 'applied_to_cart']),
      sql`(${claimedRewardsTable.expiresAt} IS NULL OR ${claimedRewardsTable.expiresAt} > NOW())`,
    ));
  return rows;
}

// ── GET /pos/invoice-settings — fetch tax invoice identity fields ────────────
// Accessible to all POS roles (staff, manager, director, master, shop_display).
// Returns the five store_settings keys used to populate the TAX INVOICE header.
const INVOICE_SETTING_KEYS = [
  'invoice_business_name',
  'invoice_business_line1',
  'invoice_business_line2',
  'invoice_abn',
  'invoice_website',
] as const;

const INVOICE_DEFAULTS: Record<string, string> = {
  invoice_business_name:  'BUTTERFIELD COOKIES PTY LTD',
  invoice_business_line1: 'Shop 3/2 Main Lane',
  invoice_business_line2: 'Merrylands NSW 2160',
  invoice_abn:            '24 680 761 166',
  invoice_website:        'butterfieldcookies.com.au',
};

router.get('/invoice-settings', async (req, res) => {
  const rows = await db.select().from(storeSettingsTable)
    .where(sql`${storeSettingsTable.key} = ANY(${INVOICE_SETTING_KEYS})`);
  const map: Record<string, string> = { ...INVOICE_DEFAULTS };
  for (const r of rows) map[r.key] = r.value;
  return res.json({ data: map });
});

// ── PATCH /pos/invoice-settings — update tax invoice identity fields ──────────
// Director, master, or shop_display may update these fields.
router.patch('/invoice-settings', async (req, res) => {
  const role = (req.user as any)?.role;
  if (!['director', 'master', 'shop_display'].includes(role)) {
    return res.status(403).json({ error: 'Forbidden: director access required.' });
  }
  const body = req.body as Record<string, unknown>;
  const allowed = new Set<string>(INVOICE_SETTING_KEYS);
  for (const [key, val] of Object.entries(body)) {
    if (!allowed.has(key) || typeof val !== 'string') continue;
    await db.insert(storeSettingsTable)
      .values({ key, value: val.trim(), updatedBy: (req.user as any)?.id ?? null })
      .onConflictDoUpdate({
        target: storeSettingsTable.key,
        set: { value: val.trim(), updatedAt: new Date(), updatedBy: (req.user as any)?.id ?? null },
      });
  }
  const rows = await db.select().from(storeSettingsTable)
    .where(sql`${storeSettingsTable.key} = ANY(${INVOICE_SETTING_KEYS})`);
  const map: Record<string, string> = { ...INVOICE_DEFAULTS };
  for (const r of rows) map[r.key] = r.value;
  return res.json({ data: map });
});

// ── GET /pos/customer-search — find customers by text or QR userId ─────────
router.get('/customer-search', async (req, res) => {
  await ensurePosSchemaReady();
  const { q, userId, qrPayload } = req.query;

  // QR payload lookup: decode the BUTTERFIELD: token
  if (qrPayload) {
    const parsed = parseLoyaltyQrPayload(String(qrPayload));
    if (!parsed) return res.status(400).json({ error: 'Invalid QR payload' });

    let resolvedUserId: string | null = null;
    if (parsed.userId) {
      resolvedUserId = parsed.userId;
    } else if (parsed.token) {
      const [profileRow] = await db
        .select({ userId: customerProfilesTable.userId })
        .from(customerProfilesTable)
        .where(eq(customerProfilesTable.loyaltyQrToken, parsed.token));
      resolvedUserId = profileRow?.userId ?? null;
    }

    if (!resolvedUserId) return res.status(404).json({ error: 'Customer not found' });

    const [user] = await db.select().from(usersTable).where(eq(usersTable.id, resolvedUserId));
    if (!user) return res.status(404).json({ error: 'Customer not found' });

    const [profile, availableClaimedRewards, annualTier] = await Promise.all([
      getOrCreateCustomerLoyaltyProfile(resolvedUserId, user.name),
      fetchAvailableClaimedRewards(resolvedUserId),
      refreshCustomerAnnualLoyaltyTier(resolvedUserId),
    ]);
    return res.json({
      data: [{
        userId: user.id,
        name: user.name,
        email: user.email,
        loyaltyPoints: profile.loyaltyPoints ?? 0,
        stampCount: profile.coffeeStampCount ?? profile.stampCount ?? 0,
        stampGoal: Number(profile.coffeeStampGoal ?? 6),
        loyaltyTier: annualTier.loyaltyTier,
        annualTierSpendCents: annualTier.annualTierSpendCents,
        freeCoffeeRewards: Number(profile.freeCoffeeRewards ?? profile.freeCoffeesEarned ?? 0),
        birthday: (profile as any).birthday ?? null,
        availableClaimedRewards,
      }],
    });
  }

  // Direct userId lookup
  if (userId) {
    const uid = String(userId);
    const [user] = await db.select().from(usersTable).where(eq(usersTable.id, uid));
    if (!user) return res.status(404).json({ error: 'Customer not found' });
    const [profile, availableClaimedRewards, annualTier] = await Promise.all([
      getOrCreateCustomerLoyaltyProfile(uid, user.name),
      fetchAvailableClaimedRewards(uid),
      refreshCustomerAnnualLoyaltyTier(uid),
    ]);
    return res.json({
      data: [{
        userId: user.id,
        name: user.name,
        email: user.email,
        loyaltyPoints: profile.loyaltyPoints ?? 0,
        stampCount: profile.coffeeStampCount ?? profile.stampCount ?? 0,
        stampGoal: Number(profile.coffeeStampGoal ?? 6),
        loyaltyTier: annualTier.loyaltyTier,
        annualTierSpendCents: annualTier.annualTierSpendCents,
        freeCoffeeRewards: Number(profile.freeCoffeeRewards ?? profile.freeCoffeesEarned ?? 0),
        birthday: (profile as any).birthday ?? null,
        availableClaimedRewards,
      }],
    });
  }

  // Text search by name / email / phone / referral code
  const query = String(q ?? '').trim();
  if (query.length < 2) return res.json({ data: [] });

  const like = `%${query}%`;
  const rows = await db.execute(sql`
    SELECT u.id, u.name, u.email, u.phone,
      COALESCE(cp.loyalty_points, 0) AS loyalty_points,
      COALESCE(cp.coffee_stamp_count, cp.stamp_count, 0) AS stamp_count,
      COALESCE(cp.coffee_stamp_goal, 6) AS stamp_goal,
      COALESCE(cp.loyalty_tier, 'blue') AS loyalty_tier,
      COALESCE(cp.free_coffee_rewards, cp.free_coffees_earned, 0) AS free_coffee_rewards,
      cp.birthday
    FROM users u
    LEFT JOIN customer_profiles cp ON cp.user_id = u.id
    WHERE u.role = 'customer'
      AND (
        u.name ILIKE ${like}
        OR u.email ILIKE ${like}
        OR u.phone ILIKE ${like}
        OR cp.referral_code ILIKE ${like}
      )
    ORDER BY u.name
    LIMIT 10
  `);

  const users = (rows.rows ?? rows as unknown as any[]) as Array<{
    id: string; name: string; email: string; phone: string | null;
    loyalty_points: number; stamp_count: number; stamp_goal: number; loyalty_tier: string;
    free_coffee_rewards: number; birthday: string | null;
  }>;

  // Fetch claimed rewards for each result in parallel
  const [claimedRewardsMap, annualTierMap] = await Promise.all([
    Promise.all(users.map(u => fetchAvailableClaimedRewards(u.id).then(cr => [u.id, cr] as const)))
      .then(entries => Object.fromEntries(entries)),
    Promise.all(users.map(u => refreshCustomerAnnualLoyaltyTier(u.id).then(tier => [u.id, tier] as const)))
      .then(entries => Object.fromEntries(entries)),
  ]);

  return res.json({
    data: users.map(u => ({
      userId: u.id,
      name: u.name,
      email: u.email,
      loyaltyPoints: Number(u.loyalty_points),
      stampCount: Number(u.stamp_count),
      stampGoal: Number(u.stamp_goal ?? 6),
      loyaltyTier: annualTierMap[u.id]?.loyaltyTier ?? 'blue',
      annualTierSpendCents: annualTierMap[u.id]?.annualTierSpendCents ?? 0,
      freeCoffeeRewards: Number(u.free_coffee_rewards),
      birthday: u.birthday ?? null,
      availableClaimedRewards: claimedRewardsMap[u.id] ?? [],
    })),
  });
});

// ── Register session endpoints ───────────────────────────────────────────────
router.get('/register/current', async (req, res) => {
  await ensurePosSchemaReady();
  const data = await buildCurrentRegisterResponse(req.user!);
  return res.json({ data });
});

router.post('/register/float', async (req, res) => {
  await ensurePosSchemaReady();
  const amountCents = Number(req.body?.amountCents);
  if (!Number.isInteger(amountCents) || amountCents < 0 || amountCents % 5 !== 0) {
    return res.status(400).json({ error: 'Opening float must be a non-negative amount in 5-cent increments.' });
  }
  try {
    const session = await setRegisterStartingFloat({ userId: req.user!.id, amountCents });
    const report = await getRegisterSessionReport(session.id);
    return res.json({ data: report });
  } catch (error: any) {
    if (error?.message === 'REGISTER_FLOAT_ALREADY_SET') {
      return res.status(409).json({ error: 'The opening float is already recorded. Use a cash movement to correct the drawer balance.' });
    }
    if (error?.message === 'REGISTER_SESSION_CLOSED') {
      return res.status(409).json({ error: 'This register session is already closed.' });
    }
    throw error;
  }
});

router.post('/register/cash-movements', async (req, res) => {
  await ensurePosSchemaReady();
  const movementType = req.body?.movementType === 'remove' ? 'remove' : 'add';
  const amountCents = Number(req.body?.amountCents);
  if (!Number.isInteger(amountCents) || amountCents <= 0 || amountCents % 5 !== 0) {
    return res.status(400).json({ error: 'Cash movements must be a positive amount in 5-cent increments.' });
  }
  const reason = typeof req.body?.reason === 'string' ? req.body.reason.trim() : '';
  if (!reason) {
    return res.status(400).json({ error: 'Add a reason for every cash movement.' });
  }
  const session = await getOrCreateCurrentRegisterSession(req.user!.id);
  try {
    await addRegisterCashMovement({
      sessionId: session.id,
      actorUserId: req.user!.id,
      actorRole: req.user!.role as any,
      movementType,
      amountCents,
      reason,
      supervisorPin: typeof req.body?.supervisorPin === 'string' ? req.body.supervisorPin : null,
    });
    const [report, cashMovements] = await Promise.all([
      getRegisterSessionReport(session.id),
      fetchRegisterCashMovements(session.id),
    ]);
    return res.json({ data: { session: report, cashMovements } });
  } catch (error: any) {
    if (error?.message === 'REGISTER_SESSION_CLOSED') {
      return res.status(409).json({ error: 'This register session is already closed.' });
    }
    if (error?.message === 'REGISTER_FLOAT_REQUIRED') {
      return res.status(409).json({ error: 'Enter the opening cash float before moving cash.' });
    }
    if (error?.message === 'REGISTER_CASH_MOVEMENT_INVALID') {
      return res.status(400).json({ error: 'Cash movements must be a positive amount in 5-cent increments.' });
    }
    if (error?.message === 'REGISTER_CASH_MOVEMENT_REASON_REQUIRED') {
      return res.status(400).json({ error: 'Add a reason for every cash movement.' });
    }
    if (error?.message === 'SUPERVISOR_PIN_REQUIRED') {
      return res.status(403).json({ error: 'Manager approval is required for this cash removal.', code: 'SUPERVISOR_PIN_REQUIRED' });
    }
    if (error?.message === 'SUPERVISOR_PIN_INVALID') {
      return res.status(403).json({ error: 'Incorrect manager PIN.', code: 'SUPERVISOR_PIN_INVALID' });
    }
    throw error;
  }
});

router.post('/register/close', async (req, res) => {
  await ensurePosSchemaReady();
  const session = await getOrCreateCurrentRegisterSession(req.user!.id);
  const actualCountedCashCents = Number(req.body?.actualCountedCashCents);
  if (!Number.isInteger(actualCountedCashCents) || actualCountedCashCents < 0 || actualCountedCashCents % 5 !== 0) {
    return res.status(400).json({ error: 'Counted cash must be a non-negative amount in 5-cent increments.' });
  }
  try {
    await closeRegisterSession({
      sessionId: session.id,
      actorUserId: req.user!.id,
      actorRole: req.user!.role as any,
      actualCountedCashCents,
      closeNote: typeof req.body?.closeNote === 'string' ? req.body.closeNote : null,
      varianceNote: typeof req.body?.varianceNote === 'string' ? req.body.varianceNote : null,
      supervisorPin: typeof req.body?.supervisorPin === 'string' ? req.body.supervisorPin : null,
      enforceVarianceApproval: req.body?.approvalSupported === true,
    });
    const report = await getRegisterSessionReport(session.id);
    if (report) await notifyDirectorsOfRegisterClosure(report);
    return res.json({ data: report });
  } catch (error: any) {
    if (error?.message === 'REGISTER_SESSION_CLOSED') {
      return res.status(409).json({ error: 'This register session is already closed.' });
    }
    if (error?.message === 'REGISTER_COUNT_INVALID') {
      return res.status(400).json({ error: 'Counted cash must be a non-negative amount in 5-cent increments.' });
    }
    if (error?.message === 'VARIANCE_NOTE_REQUIRED') {
      return res.status(400).json({ error: 'Please add a reason for the cash variance.', code: 'VARIANCE_NOTE_REQUIRED' });
    }
    if (error?.message === 'SUPERVISOR_PIN_REQUIRED') {
      return res.status(403).json({ error: 'Manager approval is required for this cash variance.', code: 'SUPERVISOR_PIN_REQUIRED' });
    }
    if (error?.message === 'SUPERVISOR_PIN_INVALID') {
      return res.status(403).json({ error: 'Incorrect manager PIN.', code: 'SUPERVISOR_PIN_INVALID' });
    }
    throw error;
  }
});

router.patch('/register/settings', async (req, res) => {
  await ensurePosSchemaReady();
  if (!['manager', 'director', 'master'].includes(req.user!.role)) {
    return res.status(403).json({ error: 'Only managers or directors can change register settings.' });
  }
  const enabled = req.body?.autoCloseEnabled !== false;
  const data = await updateRegisterAutoCloseSetting(req.user!.id, enabled);
  return res.json({ data });
});

router.patch('/register/summary/:sessionId/printed', async (req, res) => {
  await ensurePosSchemaReady();
  await markRegisterSummaryPrinted(req.params.sessionId);
  return res.json({ success: true });
});

router.get('/register/sessions', async (req, res) => {
  await ensurePosSchemaReady();
  const reports = await listCurrentRegisterRecentSessions(req.user!.id, 10);
  return res.json({ data: reports });
});

router.get('/register/sessions/:id', async (req, res) => {
  await ensurePosSchemaReady();
  const report = await getCurrentRegisterSessionReportById(req.user!.id, req.params.id);
  if (!report) return res.status(404).json({ error: 'Session not found' });
  return res.json({ data: report });
});

// ── POST /pos/customers/:id/stamp — manually award one coffee stamp ──────────
router.post('/customers/:id/stamp', async (req, res) => {
  await ensurePosSchemaReady();
  await ensureLoyaltySchemaReady();

  const customerId = req.params.id;
  const { items: ticketItems, coffeeItemCount, ticketId } = req.body;

  // Server-side validation: require ticket items with at least one coffee item
  if (!Array.isArray(ticketItems) || ticketItems.length === 0) {
    return res.status(400).json({ error: 'Ticket items are required to award a stamp' });
  }
  const coffeeItems = (ticketItems as any[]).filter(
    i => String(i.category ?? '').toLowerCase() === 'coffee',
  );
  if (coffeeItems.length === 0) {
    return res.status(400).json({ error: 'Stamp can only be awarded when a coffee item is in the ticket' });
  }

  // Cross-validate coffee item productIds against the internal product catalog
  // to prevent fabricated client payloads from minting stamps with unknown products.
  // POS ticket items carry Stripe product IDs (prod_XXXXX) so we must match against
  // BOTH productsTable.id (local UUID) and productsTable.stripeProductId.
  const coffeeProductIds = coffeeItems
    .map((i: any) => i.productId)
    .filter((id: any) => typeof id === 'string' && id.trim());
  if (coffeeProductIds.length > 0) {
    try {
      const verified = await db
        .select({ id: productsTable.id })
        .from(productsTable)
        .where(
          and(
            or(
              inArray(productsTable.id, coffeeProductIds),
              inArray(productsTable.stripeProductId, coffeeProductIds),
            ),
            sql`${productsTable.category} ILIKE 'coffee'`,
          ),
        )
        .limit(1);
      if (verified.length === 0) {
        return res.status(400).json({ error: 'No verified coffee product found in catalog' });
      }
    } catch (catalogErr: any) {
      req.log.warn({ catalogErr }, 'Product catalog check failed — proceeding with category-only validation');
    }
  }

  // Per-ticket stamp cap: use client-supplied ticketId as a deterministic cache key.
  // This prevents over-tapping (e.g. 3 taps for 1 coffee) without a time-window
  // heuristic that would incorrectly block consecutive valid tickets.
  const maxStampsThisTicket = Number.isFinite(Number(coffeeItemCount)) && Number(coffeeItemCount) > 0
    ? Math.floor(Number(coffeeItemCount))
    : coffeeItems.length;

  const ticketKey = typeof ticketId === 'string' && ticketId.length > 0 ? ticketId : null;
  if (ticketKey) {
    const entry = posTicketStampCache.get(ticketKey);
    const stampsIssued = entry?.stampsIssued ?? 0;
    if (stampsIssued >= maxStampsThisTicket) {
      return res.status(400).json({
        error: `Maximum ${maxStampsThisTicket} stamp(s) already awarded for this order`,
      });
    }
  }

  req.log.info({ customerId, coffeeItemCount: maxStampsThisTicket, ticketId: ticketKey }, 'POS manual stamp award');

  const [user] = await db
    .select({ id: usersTable.id })
    .from(usersTable)
    .where(and(eq(usersTable.id, customerId), sql`${usersTable.role} = 'customer'`));
  if (!user) return res.status(404).json({ error: 'Customer not found' });

  try {
    const stampRes = await applyCoffeeStamps({
      userId: customerId,
      stampsToAdd: 1,
      source: 'pos_manual' as any,
      staffId: req.user!.id,
      description: 'Coffee stamp awarded manually at POS',
    });

    // Increment the in-memory per-ticket cap so subsequent calls for the same
    // ticket are correctly blocked once all coffee items have stamps
    if (ticketKey) {
      const prev = posTicketStampCache.get(ticketKey) ?? { stampsIssued: 0, expiresAt: Date.now() + 4 * 60 * 60 * 1000 };
      posTicketStampCache.set(ticketKey, { stampsIssued: prev.stampsIssued + 1, expiresAt: prev.expiresAt });
    }

    const profile = await getOrCreateCustomerLoyaltyProfile(customerId);
    return res.json({
      data: {
        stampCount: stampRes.stampCount,
        stampGoal: Number(profile.coffeeStampGoal ?? 6),
        rewardUnlocked: stampRes.earnedFree,
        freeCoffeeRewards: Number(profile.freeCoffeeRewards ?? profile.freeCoffeesEarned ?? 0),
      },
    });
  } catch (err: any) {
    req.log.error({ err, customerId }, 'POS stamp award failed');
    return res.status(500).json({ error: 'Failed to award stamp' });
  }
});

// ── GET /pos/surcharges — list all active surcharges ──────────────────────
router.get('/surcharges', async (req, res) => {
  await ensurePosSchemaReady();
  try {
    const result = await db.execute(sql`
      SELECT id, name, trigger_type, trigger_value, amount_type, amount_value, is_active, created_at
      FROM pos_surcharges
      ORDER BY created_at ASC
    `);
    const rows = ((result as any).rows ?? (result as any) ?? []) as any[];
    return res.json({ data: rows.map(r => ({
      id: r.id, name: r.name,
      triggerType: r.trigger_type, triggerValue: r.trigger_value,
      amountType: r.amount_type, amountValue: Number(r.amount_value),
      isActive: r.is_active, createdAt: r.created_at,
    })) });
  } catch (err: any) {
    req.log.error({ err }, 'GET /pos/surcharges failed');
    return res.status(500).json({ error: 'Failed to fetch surcharges' });
  }
});

// ── GET /pos/loyalty-config — birthday multiplier + stamp goal ──────────────
router.get('/loyalty-config', async (req, res) => {
  try {
    const loyaltySettings = await getLoyaltyPosSettings();
    return res.json({ data: { ...loyaltySettings, stampGoal: 6 } });
  } catch (err: any) {
    req.log.error({ err }, 'GET /pos/loyalty-config failed');
    return res.status(500).json({ error: 'Failed to fetch loyalty config' });
  }
});

// ── POST /pos/surcharges — create a surcharge (director/manager only) ──────
router.post('/surcharges', async (req, res) => {
  await ensurePosSchemaReady();
  if (!['director', 'master', 'manager'].includes(req.user!.role)) {
    return res.status(403).json({ error: 'Director or manager access required' });
  }
  const { name, triggerType, triggerValue, amountType, amountValue } = req.body;
  if (!name || !triggerType || !triggerValue || !amountType || amountValue == null) {
    return res.status(400).json({ error: 'Missing required fields' });
  }
  if (!['payment_method', 'day_of_week'].includes(triggerType)) {
    return res.status(400).json({ error: 'triggerType must be payment_method or day_of_week' });
  }
  if (!['pct_basis_points', 'fixed_cents'].includes(amountType)) {
    return res.status(400).json({ error: 'amountType must be pct_basis_points or fixed_cents' });
  }
  const id = randomUUID();
  await db.execute(sql`
    INSERT INTO pos_surcharges (id, name, trigger_type, trigger_value, amount_type, amount_value)
    VALUES (${id}, ${name}, ${triggerType}, ${triggerValue}, ${amountType}, ${Number(amountValue)})
  `);
  return res.status(201).json({ data: { id, name, triggerType, triggerValue, amountType, amountValue: Number(amountValue), isActive: true } });
});

// ── PATCH /pos/surcharges/:id — update a surcharge ─────────────────────────
router.patch('/surcharges/:id', async (req, res) => {
  await ensurePosSchemaReady();
  if (!['director', 'master', 'manager'].includes(req.user!.role)) {
    return res.status(403).json({ error: 'Director or manager access required' });
  }
  const { id } = req.params;
  const { name, isActive, amountValue } = req.body;
  await db.execute(sql`
    UPDATE pos_surcharges SET
      name = COALESCE(${name ?? null}, name),
      is_active = COALESCE(${isActive ?? null}, is_active),
      amount_value = COALESCE(${amountValue != null ? Number(amountValue) : null}, amount_value),
      updated_at = now()
    WHERE id = ${id}
  `);
  return res.json({ success: true });
});

// ── DELETE /pos/surcharges/:id — delete a surcharge ────────────────────────
router.delete('/surcharges/:id', async (req, res) => {
  await ensurePosSchemaReady();
  if (!['director', 'master', 'manager'].includes(req.user!.role)) {
    return res.status(403).json({ error: 'Director or manager access required' });
  }
  const { id } = req.params;
  await db.execute(sql`DELETE FROM pos_surcharges WHERE id = ${id}`);
  return res.json({ success: true });
});

// ── POST /pos/orders — create a POS order ────────────────────────────────────
// Handler extracted as a named function so POST /orders/sync can delegate to it
// after the additional fingerprint pre-check without duplicating logic.
const handleCreatePosOrder: import('express').RequestHandler = async (req, res) => {
  await ensurePosSchemaReady();
  await ensureLoyaltySchemaReady();

  const {
    items: rawItems,
    orderType,
    paymentMethod,
    otherPaymentConfirmed,
    amountTenderedCents,
    surchargeCents: rawSurchargeCents,
    splitPayments: rawSplitPayments,
    linklySessionId,
    customerId,
    coffeeItemCount: rawCoffeeItemCount,
    discountCode,
    discountCodeId,
    manualDiscountPct,
    redeemFreeCoffee,
    birthdayBonus,
    notes,
    idempotencyKey,
    firstName: rawFirstName,
    lastName: rawLastName,
    email: rawEmail,
    contactFirstName,
    contactLastName,
    contactEmail,
    inviteConsent,
    customerDetails,
  } = req.body;

  // Accept the POS payload aliases while keeping all persistence and outbound
  // delivery behind one normalized, bounded representation.
  const contact = normalizePosInviteContact({
    firstName: customerDetails?.firstName ?? contactFirstName ?? rawFirstName,
    lastName: customerDetails?.lastName ?? contactLastName ?? rawLastName,
    email: customerDetails?.email ?? contactEmail ?? rawEmail,
    inviteConsent: customerDetails?.inviteConsent ?? inviteConsent,
  });
  if (!contact.valid) return res.status(400).json({ error: contact.error });

  // ── Idempotency check — return existing order if key already processed ────
  if (idempotencyKey && typeof idempotencyKey === 'string') {
    try {
      const existingResult = await db.execute(sql`
        SELECT id, order_number, total_cents, payment_method, status
        FROM orders
        WHERE client_idempotency_key = ${idempotencyKey}
        LIMIT 1
      `);
      const [existing] = (((existingResult as any).rows ?? (existingResult as any) ?? []) as any[]);
      if (existing) {
        const row = existing as any;
        req.log.info({ idempotencyKey, orderId: row.id }, 'POS duplicate order detected (409)');
        return res.status(409).json({
          error: 'Order already processed',
          code: 'DUPLICATE_ORDER',
          data: {
            id: row.id,
            orderNumber: row.order_number,
            totalCents: Number(row.total_cents),
            paymentMethod: row.payment_method,
            status: row.status,
          },
        });
      }
    } catch (err: any) {
      req.log.warn({ err, idempotencyKey }, 'POS idempotency check failed — continuing');
    }
  }

  // ── DB-backed sale fingerprint check (sync path only) ────────────────────
  // When the request comes from POST /orders/sync, `req.body._fpKey` is set to
  // a pre-computed fingerprint key.  We try to atomically INSERT that key into
  // pos_order_fingerprints (which has a PRIMARY KEY unique constraint).
  //
  //   • INSERT succeeds  → we own the slot; continue with order creation.
  //   • INSERT fails (PK violation) → another request already processed this
  //     same sale fingerprint within the current 3-minute bucket.  Return 409
  //     CONFLICT_DETECTED immediately — no order is created.
  //
  // This eliminates the TOCTOU race: PostgreSQL's unique-constraint enforcement
  // is atomic, so two concurrent sync requests with the same fingerprint cannot
  // both proceed past this point.
  const _fpKey: string | undefined = typeof req.body._fpKey === 'string' ? req.body._fpKey : undefined;
  if (_fpKey) {
    try {
      await ensureShopDisplaySchemaReady();
      const insertResult = await db.execute(sql`
        INSERT INTO pos_order_fingerprints (fingerprint_key, created_at)
        VALUES (${_fpKey}, NOW())
        ON CONFLICT (fingerprint_key) DO NOTHING
        RETURNING fingerprint_key
      `);
      const rows = (insertResult as any).rows ?? insertResult;
      const claimed = Array.isArray(rows) ? rows.length > 0 : false;
      if (!claimed) {
        // Unique constraint fired — fetch the conflicting order details
        const conflictResult = await db.execute(sql`
          SELECT order_id, order_number
          FROM pos_order_fingerprints
          WHERE fingerprint_key = ${_fpKey}
          LIMIT 1
        `);
        const conflictRows = (conflictResult as any).rows ?? conflictResult;
        const conflictRow = Array.isArray(conflictRows) ? conflictRows[0] : undefined;
        req.log.info(
          { fpKey: _fpKey, conflictOrderId: conflictRow?.order_id },
          'POS sync: DB fingerprint conflict detected',
        );
        return res.status(409).json({
          error: 'Duplicate sale detected — a similar order was placed on the same register within the last 3 minutes',
          code: 'CONFLICT_DETECTED',
          data: {
            id: conflictRow?.order_id ?? null,
            orderNumber: conflictRow?.order_number ?? null,
          },
        });
      }
    } catch (err: any) {
      // Fail-closed: if the fingerprint dedup infrastructure fails (DB error,
      // schema not ready, etc.) we cannot guarantee uniqueness.  Reject the
      // sync request so the client retries later rather than risk a silent
      // duplicate.  Regular POST /orders (online path) is unaffected.
      req.log.error({ err, _fpKey }, 'POS sync: fingerprint DB check error — rejecting to prevent silent duplicate');
      return res.status(503).json({
        error: 'Conflict-detection service temporarily unavailable — please retry the sync',
        code: 'DEDUP_UNAVAILABLE',
      });
    }
  }

  if (!Array.isArray(rawItems) || rawItems.length === 0) {
    return res.status(400).json({ error: 'Order must have at least one item' });
  }
  if (!['cash', 'eftpos', 'split', 'other'].includes(paymentMethod)) {
    return res.status(400).json({ error: 'paymentMethod must be cash, eftpos, split or other' });
  }
  if (paymentMethod === 'other' && otherPaymentConfirmed !== true) {
    return res.status(400).json({
      error: 'Please confirm that the Other payment has been received before completing the order.',
      code: 'OTHER_PAYMENT_CONFIRMATION_REQUIRED',
    });
  }

  let splitPayments: Array<{ method: 'cash' | 'eftpos' | 'other'; amountCents: number; linklySessionId?: string | null; confirmed?: boolean }> | null = null;
  if (paymentMethod === 'split') {
    if (!Array.isArray(rawSplitPayments) || rawSplitPayments.length === 0) {
      return res.status(400).json({ error: 'Split payments require at least one payment component.' });
    }
    const sanitizedSplits: Array<{ method: 'cash' | 'eftpos' | 'other'; amountCents: number; linklySessionId?: string | null; confirmed?: boolean }> = [];
    for (const part of rawSplitPayments) {
      const m = part && typeof part === 'object' ? String((part as any).method ?? '').toLowerCase() : '';
      const normalizedM = m === 'card' ? 'eftpos' : m;
      const amt = part && typeof part === 'object' ? Math.round(Number((part as any).amountCents ?? 0)) : 0;
      if (!['cash', 'eftpos', 'other'].includes(normalizedM) || !Number.isFinite(amt) || amt <= 0) {
        return res.status(400).json({ error: 'Each split payment must have a valid method (cash, eftpos, or other) and positive amount.' });
      }
      if (normalizedM === 'other' && otherPaymentConfirmed !== true && (part as any).confirmed !== true) {
        return res.status(400).json({
          error: 'Please confirm that the Other split payment has been received before completing the order.',
          code: 'OTHER_PAYMENT_CONFIRMATION_REQUIRED',
        });
      }
      sanitizedSplits.push({
        method: normalizedM as 'cash' | 'eftpos' | 'other',
        amountCents: amt,
        ...(typeof (part as any).linklySessionId === 'string' && (part as any).linklySessionId
          ? { linklySessionId: (part as any).linklySessionId }
          : {}),
        ...(normalizedM === 'other' ? { confirmed: true } : {}),
      });
    }
    splitPayments = sanitizedSplits;
  } else if (Array.isArray(rawSplitPayments) && rawSplitPayments.length > 0) {
    // Legacy client compatibility if splitPayments was sent with paymentMethod='eftpos'
    const sanitizedSplits = rawSplitPayments
      .map((part: any) => {
        const m = String(part?.method ?? '').toLowerCase();
        const normalizedM = m === 'card' ? 'eftpos' : m;
        const amt = Math.round(Number(part?.amountCents ?? 0));
        if (!['cash', 'eftpos', 'other'].includes(normalizedM) || !Number.isFinite(amt) || amt <= 0) return null;
        return {
          method: normalizedM as 'cash' | 'eftpos' | 'other',
          amountCents: amt,
          ...(typeof part?.linklySessionId === 'string' && part.linklySessionId ? { linklySessionId: part.linklySessionId } : {}),
        };
      })
      .filter(Boolean) as Array<{ method: 'cash' | 'eftpos' | 'other'; amountCents: number; linklySessionId?: string | null }>;
    splitPayments = sanitizedSplits.length > 0 ? sanitizedSplits : null;
  }

  const registerSession = await getOrCreateCurrentRegisterSession(req.user!.id);
  const usesCash = paymentMethod === 'cash'
    || (!!splitPayments?.some((payment) => payment.method === 'cash' && payment.amountCents > 0));
  if (usesCash && registerSession.startingFloatCents === null) {
    return res.status(403).json({
      error: 'Enter the opening cash float before processing cash payments.',
      code: 'REGISTER_FLOAT_REQUIRED',
    });
  }

  const linklySessionIds = [
    typeof linklySessionId === 'string' && linklySessionId ? linklySessionId : null,
    ...(splitPayments ?? [])
      .map((payment: any) => (typeof payment?.linklySessionId === 'string' && payment.linklySessionId ? payment.linklySessionId : null))
      .filter(Boolean),
  ].filter((value, index, arr): value is string => !!value && arr.indexOf(value) === index);

  // ── Resolve product prices server-side ─────────────────────────────────────
  const productIds: string[] = [...new Set(
    rawItems.map((i: any) => i.productId).filter((id: any) => typeof id === 'string' && id)
  )];
  const products = productIds.length > 0
    ? await db.select({
        id: productsTable.id,
        name: productsTable.name,
        priceCents: productsTable.priceCents,
        salePriceCents: productsTable.salePriceCents,
        category: productsTable.category,
        isActive: productsTable.isActive,
      }).from(productsTable).where(sql`${productsTable.id} = ANY(ARRAY[${sql.join(productIds.map(id => sql`${id}`), sql`, `)}])`)
    : [];
  const productMap = new Map(products.map(p => [p.id, p]));

  const items = rawItems.map((item: any) => {
    const product = productMap.get(item.productId);
    // Build a Box virtual products (build-a-box-N) have no catalog entry.
    // Trust the POS-computed unitPriceCents — surcharges are already baked in
    // by BuildABoxPosModal with priceAdjustmentCents: 0 on every option.
    const isBuildABox = /^build-a-box-\d+$/.test(String(item.productId ?? ''));
    // Trust the variant price the client sends (it came from the server's own product data)
    // but cap option adjustments and recompute line total to prevent tampering.
    const basePriceCents = isBuildABox
      ? Number(item.unitPriceCents ?? 0)
      : Number(item.variantPriceCents ?? product?.salePriceCents ?? product?.priceCents ?? 0);
    // Build a Box options already have priceAdjustmentCents: 0 (surcharge baked into base).
    const optionDelta = (!isBuildABox && Array.isArray(item.selectedOptions))
      ? item.selectedOptions.reduce((s: number, o: any) => s + (Number(o.priceAdjustmentCents) || 0), 0)
      : 0;
    const unitPriceCents = Math.max(0, basePriceCents + optionDelta);
    const quantity = Math.max(1, Math.floor(Number(item.quantity) || 1));
    const lineCents = unitPriceCents * quantity;
    return {
      productId: item.productId ?? '',
      productName: isBuildABox ? (item.productName ?? 'Cookie Box') : (product?.name ?? item.productName ?? 'Item'),
      variantId: item.variantId ?? null,
      variantName: item.variantName ?? null,
      selectedOptions: item.selectedOptions ?? [],
      category: product?.category ?? item.category ?? '',
      quantity,
      unitPriceCents,
      unitCents: unitPriceCents,
      lineCents,
      totalPriceCents: lineCents,
      notes: item.notes ?? '',
    };
  });

  // ── Server-side price override gate ────────────────────────────────────────
  // Any item with a priceOverrideCents that reduces the price by more than $1
  // requires a verified supervisor PIN. Increases and small reductions (≤ $1)
  // pass through without a PIN.
  const reducingOverrideExists = rawItems.some((rawItem: any, idx: number) => {
    const overrideCents = typeof rawItem.priceOverrideCents === 'number' ? rawItem.priceOverrideCents : null;
    if (overrideCents === null) return false;
    const catalogPrice = items[idx]?.unitPriceCents ?? 0;
    return catalogPrice - overrideCents > 100;
  });
  if (reducingOverrideExists) {
    const supervisorPin = req.body.supervisorPin;
    if (!supervisorPin || !/^\d{4}$/.test(String(supervisorPin))) {
      return res.status(403).json({
        error: 'A supervisor PIN is required to reduce an item price by more than $1.00.',
        code: 'PRICE_OVERRIDE_PIN_REQUIRED',
      });
    }
    const pinValid = await verifySupervisorPin(String(supervisorPin));
    if (!pinValid) {
      recordAuditLog({ actor: req.user, action: 'pos.price_override_pin_fail', entityType: 'pos_order', entityId: '', metadata: {} }).catch(() => {});
      recordPosPinHistory(req, false, 'PRICE_OVERRIDE_PIN_INVALID', req.user?.id, req.user?.email, req.user?.role);
      return res.status(403).json({ error: 'Incorrect supervisor PIN. Price override denied.', code: 'PRICE_OVERRIDE_PIN_INVALID' });
    }
    recordPosPinHistory(req, true, null, req.user?.id, req.user?.email, req.user?.role);
  }

  // Apply any price overrides (increases are accepted without PIN)
  for (let idx = 0; idx < items.length; idx++) {
    const rawItem = rawItems[idx];
    const overrideCents = typeof rawItem?.priceOverrideCents === 'number' ? rawItem.priceOverrideCents : null;
    if (overrideCents !== null && overrideCents >= 0) {
      const originalPriceCents = items[idx].unitPriceCents;
      const effectiveCents = Math.max(0, overrideCents);
      const effectiveLineCents = effectiveCents * items[idx].quantity;
      (items as any[])[idx] = {
        ...items[idx],
        unitPriceCents: effectiveCents,
        unitCents: effectiveCents,
        lineCents: effectiveLineCents,
        totalPriceCents: effectiveLineCents,
        originalPriceCents,
        priceOverrideCents: effectiveCents,
      };
    }
  }

  const subtotalCents = items.reduce((s: number, i: any) => s + i.totalPriceCents, 0);

  // ── Resolve discount amount server-side ────────────────────────────────────
  let discountAmountCents = 0;
  let resolvedDiscountCode: string | null = discountCode ?? null;
  let resolvedDiscountCodeId: string | null = null;
  let discountDescription: string | null = null;

  // 1. Discount code — re-validate server-side using the purchasing customer's identity
  //    when one is attached, so per-customer/first-order constraints apply correctly.
  //    Fall back to staff identity only when no customer is attached (walk-in, no account).
  if (discountCode && typeof discountCode === 'string' && discountCode.trim()) {
    const discountUserId = customerId ?? req.user!.id;
    const discountUserRole = customerId ? 'customer' : req.user!.role;
    try {
      const validated = await validateDiscountCode(
        discountCode,
        discountUserId,
        discountUserRole,
        subtotalCents,
        'pickup',
      );
      discountAmountCents = validated.discountAmountCents;
      resolvedDiscountCodeId = validated.id;
      resolvedDiscountCode = validated.code;
      discountDescription = validated.description;
    } catch (err: any) {
      return res.status(400).json({ error: err.message ?? 'Invalid discount code' });
    }
  }

  // 2. Manual staff % discount (10/20/50 quick chips) — no code required
  if (!discountCode && manualDiscountPct && [10, 20, 50].includes(Number(manualDiscountPct))) {
    const pct = Number(manualDiscountPct);
    discountAmountCents = Math.round(subtotalCents * pct / 100);
    resolvedDiscountCode = null;
    discountDescription = `${pct}% staff discount`;
  }

  // ── Server-side discount PIN gate ─────────────────────────────────────────
  if (discountAmountCents > 0 && manualDiscountPct) {
    const thresholds = await getPosThresholds();
    if (thresholds.discountPinThresholdCents > 0 && discountAmountCents >= thresholds.discountPinThresholdCents) {
      const supervisorPin = req.body.supervisorPin;
      if (!supervisorPin || !/^\d{4}$/.test(String(supervisorPin))) {
        return res.status(403).json({
          error: `A manager PIN is required for discounts over $${(thresholds.discountPinThresholdCents / 100).toFixed(2)}. Ask a manager or director to authorise.`,
          code: 'DISCOUNT_PIN_REQUIRED',
          thresholdCents: thresholds.discountPinThresholdCents,
        });
      }
      const pinValid = await verifySupervisorPin(String(supervisorPin));
      if (!pinValid) {
        recordAuditLog({ actor: req.user, action: 'pos.discount_pin_fail', entityType: 'pos_order', entityId: '', metadata: { discountAmountCents, discountPct: Number(manualDiscountPct) } }).catch(() => {});
        recordPosPinHistory(req, false, 'DISCOUNT_PIN_INVALID', req.user?.id, req.user?.email, req.user?.role);
        return res.status(403).json({ error: 'Incorrect manager PIN. Discount denied.', code: 'DISCOUNT_PIN_INVALID' });
      }
      recordPosPinHistory(req, true, null, req.user?.id, req.user?.email, req.user?.role);
    }
  }

  // 3. Free coffee redemption — cheapest coffee item is free
  let freeCoffeeRedeemed = false;
  if (redeemFreeCoffee && customerId) {
    const profile = await getOrCreateCustomerLoyaltyProfile(customerId);
    const availableRewards = Number(profile.freeCoffeeRewards ?? profile.freeCoffeesEarned ?? 0);
    if (availableRewards <= 0) {
      return res.status(400).json({ error: 'Customer has no free coffee rewards available' });
    }
    // Cheapest coffee item in the order
    const coffeeItems = items.filter((i: any) => String(i.category ?? '').toLowerCase() === 'coffee');
    if (coffeeItems.length > 0) {
      const cheapestCoffee = Math.min(...coffeeItems.map((i: any) => i.unitPriceCents));
      discountAmountCents += cheapestCoffee;
      freeCoffeeRedeemed = true;
    }
  }

  // Catalogue claimed rewards (cookies, vouchers, etc.) are not redeemable at the POS.
  // Only free-coffee redemptions (redeemFreeCoffee flag) are supported here.

  discountAmountCents = Math.min(discountAmountCents, subtotalCents);
  const baseTotalCents = Math.max(0, subtotalCents - discountAmountCents);

  // Tip feature removed — always 0 (column retained for historical order data)
  const tipCents = 0;
  const surchargeCents = Math.max(0, Math.floor(Number(rawSurchargeCents) || 0));
  const unroundedTotalCents = baseTotalCents + surchargeCents;
  // Australian 5-cent rounding applies only to the part actually paid in cash.
  // Card and Other amounts stay exact.
  const nonCashSplitCents = (splitPayments ?? []).reduce((sum, p) => sum + (p.method === 'cash' ? 0 : p.amountCents), 0);
  const cashDueCents = paymentMethod === 'cash'
    ? unroundedTotalCents
    : splitPayments?.some((p) => p.method === 'cash')
    ? Math.max(0, unroundedTotalCents - nonCashSplitCents)
    : 0;
  const cashRoundingCents = roundCashToNearestFiveCents(cashDueCents) - cashDueCents;
  const totalCents = unroundedTotalCents + cashRoundingCents;
  // Installed app versions still send exact-cent cash amounts, so accept either.
  const minimumCoverCents = Math.min(unroundedTotalCents, totalCents);

  // Enforce full balance coverage before finalizing an order
  if (paymentMethod === 'cash' && amountTenderedCents !== undefined && amountTenderedCents !== null) {
    const tendered = Math.round(Number(amountTenderedCents));
    if (!Number.isFinite(tendered) || tendered < minimumCoverCents) {
      return res.status(400).json({
        error: 'Cash received must cover the full order total.',
        code: 'INSUFFICIENT_PAYMENT',
      });
    }
  }
  if (paymentMethod === 'split') {
    const splitCoveredCents = (splitPayments ?? []).reduce((sum, p) => sum + p.amountCents, 0);
    if (splitCoveredCents < minimumCoverCents) {
      return res.status(400).json({
        error: 'Split payments must cover the full order total before completing the order.',
        code: 'INSUFFICIENT_PAYMENT',
      });
    }
    const cashParts = (splitPayments ?? []).filter((p) => p.method === 'cash');
    if (cashParts.length > 0) {
      const excess = cashParts.reduce((sum, p) => sum + p.amountCents, 0) - (totalCents - nonCashSplitCents);
      const last = cashParts[cashParts.length - 1]!;
      last.amountCents = Math.max(0, last.amountCents - excess);
    }
  }

  const orderId = randomUUID();
  const orderNumber = await generateOrderNumber();
  const invoiceNumber = await getNextInvoiceNumber();

  // Points are deliberately independent from membership tiers and checkout channel.
  // Surcharges and reward-funded discounts are not reductions to eligible spend.
  const pointsEarned = calculateLoyaltyPointsForEligibleSpend(subtotalCents);
  if (customerId) await getOrCreateCustomerLoyaltyProfile(customerId);

  // Store a human-readable discount label as discount_code
  // For manual % discounts and free coffee we use a descriptive label
  const storedDiscountCode = resolvedDiscountCode ?? (discountDescription ?? null);

  // ── Atomic transaction: INSERT order + transition any claimed reward ─────────
  try {
    await db.transaction(async (tx) => {
      const registerResult = await tx.execute(sql`
        SELECT closed_at
        FROM register_sessions
        WHERE id = ${registerSession.id}
        FOR SHARE
      `);
      const lockedRegister = ((registerResult as any).rows ?? [])[0];
      // Payment may already have been taken, so roll into a fresh session rather than reject.
      const registerSessionId = !lockedRegister || lockedRegister.closed_at
        ? (await getOrCreateCurrentRegisterSession(req.user!.id)).id
        : registerSession.id;
      // Use raw SQL so we can write the POS-specific columns (source, staff_user_id, payment_method, tip_cents, surcharge_cents, split_payments)
      await tx.execute(sql`
        INSERT INTO orders (
          id, order_number, user_id, status, type, notes, total_cents,
          items, loyalty_points_earned, loyalty_points_used, discount_cents, tier_eligible_spend_cents, discount_code,
          stripe_payment_status, source, staff_user_id, payment_method,
          tip_cents, surcharge_cents, split_payments, register_session_id,
          client_idempotency_key, invoice_number,
          contact_name, contact_email,
          created_at, updated_at
        ) VALUES (
          ${orderId},
          ${orderNumber},
          ${customerId ?? req.user!.id},
          'completed',
          'pickup',
          ${notes ?? null},
          ${totalCents},
          ${JSON.stringify(items)}::jsonb,
          ${pointsEarned},
          0,
          ${discountAmountCents},
          ${subtotalCents},
          ${storedDiscountCode},
          'paid',
          'pos',
          ${req.user!.id},
          ${paymentMethod},
          ${tipCents},
          ${surchargeCents},
          ${splitPayments ? JSON.stringify(splitPayments) : null}::jsonb,
          ${registerSessionId},
          ${idempotencyKey && typeof idempotencyKey === 'string' ? idempotencyKey : null},
          ${invoiceNumber},
          ${contact.contactName || null},
          ${contact.email || null},
          now(),
          now()
        )
      `);
      if (customerId) {
        await recordOrderPointChange(tx, {
          userId: customerId, orderId, pointsDelta: pointsEarned,
          description: `POS order #${orderNumber ?? orderId.slice(0, 8)} — fixed rewards earning`,
        });
      }

      // Stamp-based free coffee — decrement counter atomically with order insert
      if (freeCoffeeRedeemed && customerId) {
        const freeCoffeeResult = await tx.execute(sql`
          UPDATE customer_profiles
          SET free_coffee_rewards = GREATEST(0, free_coffee_rewards - 1),
              free_coffees_earned  = GREATEST(0, free_coffees_earned  - 1),
              updated_at = now()
          WHERE user_id = ${customerId}
            AND free_coffee_rewards > 0
        `);
        if ((freeCoffeeResult.rowCount ?? 0) === 0) {
          throw new Error('FREE_COFFEE_ALREADY_USED');
        }
      }
    });
  } catch (err: any) {
    if (err?.message === 'FREE_COFFEE_ALREADY_USED') {
      return res.status(409).json({ error: 'Free coffee reward has already been redeemed. Please remove it and try again.' });
    }
    throw err;
  }

  if (linklySessionIds.length > 0) {
    await Promise.all(
      linklySessionIds.map(sessionId => attachLinklySessionToOrder(sessionId, orderId).catch((err: any) => {
        req.log.warn({ err, orderId, sessionId }, 'Failed to attach Linkly session to POS order');
      })),
    );
  }

  // A signup invitation is non-critical: payment/order completion must never
  // wait on Resend. The unique client idempotency key makes a successfully
  // inserted order the at-most-once delivery boundary; retry requests return
  // above before reaching this point. Existing accounts never receive invites.
  if (contact.inviteConsent && contact.email && typeof idempotencyKey === 'string' && idempotencyKey.trim()) {
    void (async () => {
      try {
        const [existingCustomer] = await db.select({ id: usersTable.id })
          .from(usersTable)
          .where(and(
            sql`LOWER(${usersTable.email}) = ${contact.email}`,
            eq(usersTable.role, 'customer'),
          ))
          .limit(1);
        if (!shouldSendPosSignupInvite({
          orderWasCreated: true,
          idempotencyKey,
          inviteConsent: contact.inviteConsent,
          email: contact.email,
          hasExistingCustomerAccount: !!existingCustomer,
        })) return;
        const { sendEmail, buildPosAppSignupInviteEmail } = await import('../lib/emailService.js');
        const sent = await sendEmail({
          to: contact.email,
          subject: 'Welcome to Butterfield Cookies',
          html: buildPosAppSignupInviteEmail({ firstName: contact.firstName }),
        });
        if (sent.success) {
          req.log.info({ orderId }, 'POS app signup invite accepted by delivery provider');
        } else {
          req.log.warn({ orderId }, 'POS app signup invite was not delivered');
        }
      } catch (err) {
        // Never include the recipient address in logs.
        req.log.warn({ err, orderId }, 'POS app signup invite failed');
      }
    })();
  }

  // ── Server-side surcharge reconciliation against Linkly ───────────────────
  // The client sends surchargeCents computed from the SSE stream result.  If the
  // webhook wrote a higher surcharge AFTER the stream resolved, the client value
  // may be stale.  Query linkly_transactions for the authoritative sum and, if it
  // exceeds the client value, patch the order row and return the corrected values.
  let effectiveSurchargeCents = surchargeCents;
  let effectiveTotalCents = totalCents;
  if (linklySessionIds.length > 0) {
    try {
      const sessionArray = sql.join(linklySessionIds.map(s => sql`${s}`), sql`, `);
      const linklyResult = await db.execute(sql`
        SELECT COALESCE(SUM(amount_surcharge_cents), 0)::int AS total_surcharge
        FROM linkly_transactions
        WHERE session_id = ANY(ARRAY[${sessionArray}])
      `);
      const linklySurchargeCents = Number(
        ((linklyResult as any).rows?.[0] ?? (linklyResult as any)[0])?.total_surcharge ?? 0
      );
      if (linklySurchargeCents > surchargeCents) {
        effectiveSurchargeCents = linklySurchargeCents;
        effectiveTotalCents = baseTotalCents + linklySurchargeCents + cashRoundingCents;
        await db.execute(sql`
          UPDATE orders
          SET surcharge_cents = ${effectiveSurchargeCents},
              total_cents     = ${effectiveTotalCents},
              updated_at      = now()
          WHERE id = ${orderId}
        `);
        req.log.info({ orderId, clientSurchargeCents: surchargeCents, linklySurchargeCents, effectiveTotalCents }, 'POS order surcharge reconciled from Linkly');
      }
    } catch (err: any) {
      req.log.warn({ err, orderId }, 'POS surcharge reconciliation from Linkly failed — original value kept');
    }
  }

  // ── Record discount code usage (if a validated code was applied) ────────────
  if (resolvedDiscountCodeId) {
    try {
      await db.update(discountCodesTable)
        .set({ usageCount: sql`${discountCodesTable.usageCount} + 1`, updatedAt: new Date() })
        .where(eq(discountCodesTable.id, resolvedDiscountCodeId));
      await db.insert(discountCodeUsagesTable).values({
        id: randomUUID(),
        discountCodeId: resolvedDiscountCodeId,
        userId: customerId ?? req.user!.id,
        orderId,
        discountAmountCents,
      });
    } catch (err: any) {
      req.log.warn({ err, orderId }, 'POS discount usage tracking failed');
    }
  }

  // ── Log stamp-based free coffee activity ────────────────────────────────────
  if (freeCoffeeRedeemed && customerId) {
    try {
      await db.insert(loyaltyActivityLogTable).values({
        id: randomUUID(),
        customerId,
        staffId: req.user!.id,
        orderId,
        activityType: 'reward_redeem',
        pointsDelta: 0,
        coffeeStampsDelta: 0,
        freeCoffeeRewardsDelta: -1,
        description: `Free coffee redeemed at POS — order #${orderNumber ?? orderId.slice(0, 8)}`,
      });
    } catch (err: any) {
      req.log.error({ err, orderId }, 'POS free coffee log failed');
    }
  }

  // ── Award loyalty to attached customer ──────────────────────────────────────
  let loyaltyResult: {
    pointsEarned: number;
    newBalance: number;
    stampsAdded: number;
    newStampCount: number;
    stampGoal?: number;
    rewardUnlocked: boolean;
  } | null = null;

  if (customerId) {
    try {
      const profile = await getOrCreateCustomerLoyaltyProfile(customerId);

      await refreshCustomerAnnualLoyaltyTier(customerId);

      // The order transaction already credited the wallet. This fresh profile
      // is the post-commit balance used by the POS modal and shop display.
      const newBalance = Number(profile.loyaltyPoints ?? 0);
      const detectedCoffeeStampCount = items.reduce((sum: number, item: any) => {
        if ((item as any)?.freeCoffeeItem === true || (item as any)?.isFreeReward === true) return sum;
        if (String(item?.category ?? '').toLowerCase() !== 'coffee') return sum;
        return sum + Math.max(1, Math.floor(Number(item?.quantity ?? 1) || 1));
      }, 0);
      const requestedCoffeeStampCount = Math.max(0, Math.floor(Number(rawCoffeeItemCount) || 0));
      const totalItemCount = items.reduce((sum: number, item: any) => sum + Math.max(1, Math.floor(Number(item?.quantity ?? 1) || 1)), 0);
      // When a free coffee was redeemed at POS, the cheapest coffee item is discounted in price
      // but is not flagged on the item itself — subtract 1 stamp to ensure the free coffee
      // does not earn a stamp. All other discount types (%, voucher) still earn stamps normally.
      const rawCoffeeStampCount = detectedCoffeeStampCount > 0
        ? detectedCoffeeStampCount
        : Math.min(requestedCoffeeStampCount, totalItemCount);
      const coffeeStampCount = freeCoffeeRedeemed ? Math.max(0, rawCoffeeStampCount - 1) : rawCoffeeStampCount;
      req.log.info({ orderId, customerId, detectedCoffeeStampCount, requestedCoffeeStampCount, coffeeStampCount }, 'POS loyalty coffee stamp count resolved');
      let stampsAdded = 0;
      let rewardUnlocked = false;
      let newStampCount = Number(profile.coffeeStampCount ?? profile.stampCount ?? 0);

      if (coffeeStampCount > 0) {
        const stampRes = await applyCoffeeStamps({
          userId: customerId,
          stampsToAdd: coffeeStampCount,
          source: 'staff_scan',
          staffId: req.user!.id,
          orderId,
          description: `POS coffee purchase — order #${orderNumber ?? orderId.slice(0, 8)}`,
        });
        stampsAdded = coffeeStampCount;
        rewardUnlocked = stampRes.earnedFree;
        newStampCount = stampRes.stampCount;
        req.log.info({ orderId, customerId, stampsAdded, newStampCount, rewardUnlocked }, 'POS coffee stamps awarded');
      }

      loyaltyResult = { pointsEarned, newBalance, stampsAdded, newStampCount, stampGoal: Number(profile.coffeeStampGoal ?? 6), rewardUnlocked };
    } catch (err: any) {
      req.log.error({ err, orderId }, 'POS loyalty update failed');
    }
  }

  // Audit log for manual staff discount
  if (discountAmountCents > 0 && manualDiscountPct) {
    recordAuditLog({
      actor: req.user,
      action: 'pos.discount',
      entityType: 'pos_order',
      entityId: orderId,
      metadata: { discountAmountCents, discountPct: Number(manualDiscountPct), orderTotalCents: totalCents },
    }).catch(() => {});
  }

  // ── Back-fill fingerprint row with the created order details ─────────────
  // Now that we have orderId/orderNumber, update the row we claimed above so
  // that subsequent conflict lookups can return meaningful details to the client.
  if (_fpKey) {
    db.execute(sql`
      UPDATE pos_order_fingerprints
      SET order_id = ${orderId}, order_number = ${orderNumber ?? ''}
      WHERE fingerprint_key = ${_fpKey}
    `).catch(err => req.log.warn({ err, _fpKey }, 'POS sync: fingerprint back-fill failed'));
  }

  return res.status(201).json({
    data: { id: orderId, orderNumber, invoiceNumber, totalCents: effectiveTotalCents, surchargeCents: effectiveSurchargeCents, paymentMethod, status: 'completed' },
    loyaltyResult,
  });
};

router.post('/orders', handleCreatePosOrder);

// ── POST /pos/orders/sync — offline sync endpoint with DB fingerprint check ───
// Used exclusively by the mobile offline sync path (OfflineContext).
//
// Extends POST /orders with a second conflict-detection layer:
//   register session × items fingerprint × 3-minute time bucket
// The check is enforced by a PostgreSQL UNIQUE constraint on
// pos_order_fingerprints.fingerprint_key, making it atomic and TOCTOU-safe.
// Two concurrent sync requests with the same items on the same register
// cannot both succeed: the loser gets a PK violation → 409 CONFLICT_DETECTED,
// and NO duplicate order is created.
//
// Returns: same 201 payload as POST /orders on success.
//          409 DUPLICATE_ORDER if the idempotency key is already known.
//          409 CONFLICT_DETECTED if a same-items sale was detected (with
//              conflicting order details).
router.post('/orders/sync', async (req, res, next) => {
  await ensurePosSchemaReady();
  await ensureShopDisplaySchemaReady(); // ensures pos_order_fingerprints exists

  const rawItems = Array.isArray(req.body?.items) ? req.body.items : [];

  // Build fingerprint key and inject it for handleCreatePosOrder to use.
  // The actual DB check runs inside the handler so the check + order insert
  // share the same execution context (fingerprint claimed → order created →
  // fingerprint back-filled with orderId — all in one logical sequence).
  if (rawItems.length > 0) {
    try {
      const session = await getOrCreateCurrentRegisterSession(req.user!.id);
      req.body._fpKey = buildFingerprintKey(session.id, rawItems);
    } catch (err) {
      // Fail-closed: cannot resolve the register session → cannot build a
      // reliable fingerprint key → reject instead of silently bypassing dedup.
      req.log.error({ err }, 'POS sync: failed to resolve register session — rejecting to prevent silent duplicate');
      return res.status(503).json({
        error: 'Could not identify register session for conflict detection — please retry the sync',
        code: 'DEDUP_UNAVAILABLE',
      });
    }
  }

  return handleCreatePosOrder(req, res, next);
});

// Normalize raw DB order items so older box orders (which only stored
// basePriceCents) surface correct prices and product names in history / reprint.
function normalizeHistoryItems(items: any[]): any[] {
  return items.map(item => {
    const isBuildABox = /^build-a-box-\d+$/.test(String(item.productId ?? ''));
    const unitPriceCents = Number(
      item.unitPriceCents ?? item.unitCents ?? item.totalPriceCents ?? item.lineCents ?? item.basePriceCents ?? 0
    );
    const quantity = Math.max(1, Number(item.quantity) || 1);
    return {
      ...item,
      productName: item.productName ?? (isBuildABox ? 'Cookie Box' : (item.name ?? 'Item')),
      unitPriceCents,
      unitCents: unitPriceCents,
      totalPriceCents: unitPriceCents * quantity,
      lineCents: unitPriceCents * quantity,
    };
  });
}

// ── GET /pos/orders — today's POS orders, cursor-paginated ──────────────────
// Query params:
//   cursor  — composite cursor "<createdAt ISO>|<id>" from previous page's nextCursor
//   limit   — page size, 1–100, default 50
//
// Response: { data: PosHistoryOrder[], nextCursor: string | null }
// nextCursor is null when there are no more results for today.
router.get('/orders', async (req, res) => {
  await ensurePosSchemaReady();

  // Parse pagination params
  const rawLimit = parseInt(String(req.query.limit ?? '50'), 10);
  const limit = Math.min(Math.max(1, isNaN(rawLimit) ? 50 : rawLimit), 100);

  // cursor = "<ISO createdAt>|<id>" — keyset pagination for deterministic ordering
  const rawCursor = typeof req.query.cursor === 'string' && req.query.cursor ? req.query.cursor : null;
  let cursorTime: Date | null = null;
  let cursorId: string | null = null;
  if (rawCursor) {
    const sep = rawCursor.lastIndexOf('|');
    if (sep > 0) {
      const ts = rawCursor.slice(0, sep);
      const id = rawCursor.slice(sep + 1);
      const d = new Date(ts);
      if (!isNaN(d.getTime()) && id) {
        cursorTime = d;
        cursorId = id;
      }
    }
  }

  try {
    const result = await db.execute(sql`
      SELECT
        o.id,
        o.order_number,
        o.created_at,
        TO_CHAR(o.created_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') AS created_at_iso,
        -- Use the greater of the stored surcharge and the Linkly-reported sum.
        -- This heals orders that were stored with 0 surcharge because the webhook
        -- arrived after the POS client already submitted the order.
        GREATEST(
          COALESCE(o.surcharge_cents, 0),
          COALESCE(lt_sum.linkly_surcharge, 0)
        ) AS surcharge_cents,
        o.total_cents
          - COALESCE(o.surcharge_cents, 0)
          + GREATEST(COALESCE(o.surcharge_cents, 0), COALESCE(lt_sum.linkly_surcharge, 0))
          AS total_cents,
        o.status,
        o.payment_method,
        o.items,
        o.notes,
        COALESCE(o.tip_cents, 0) AS tip_cents,
        o.split_payments,
        o.discount_cents,
        o.source,
        o.table_number,
        COALESCE(NULLIF(o.contact_name, ''), u.name, 'Walk-in customer') AS customer_name,
        su.name AS staff_name
      FROM orders o
      LEFT JOIN users u  ON u.id  = o.user_id       AND o.user_id != o.staff_user_id
      LEFT JOIN users su ON su.id = o.staff_user_id
      LEFT JOIN (
        SELECT order_id, SUM(amount_surcharge_cents)::int AS linkly_surcharge
        FROM linkly_transactions
        WHERE order_id IS NOT NULL
        GROUP BY order_id
      ) lt_sum ON lt_sum.order_id = o.id
      WHERE o.source = 'pos'
        AND o.created_at >= DATE_TRUNC('day', NOW() AT TIME ZONE 'Australia/Sydney') AT TIME ZONE 'Australia/Sydney' AT TIME ZONE 'UTC'
        AND (
          ${cursorTime === null ? sql`TRUE` : sql`
            o.created_at < ${cursorTime}
            OR (o.created_at = ${cursorTime} AND o.id < ${cursorId!})
          `}
        )
      ORDER BY o.created_at DESC, o.id DESC
      LIMIT ${limit + 1}
    `);

    const rows = (result.rows ?? result as unknown as any[]) as Array<{
      id: string;
      order_number: string;
      created_at: Date | string;
      created_at_iso: string;
      total_cents: string | number;
      status: string;
      payment_method: string | null;
      items: any;
      notes: string | null;
      tip_cents: string | number;
      surcharge_cents: string | number;
      split_payments: any;
      discount_cents: string | number;
      source: string | null;
      table_number: string | null;
      customer_name: string | null;
      staff_name: string | null;
    }>;

    const hasMore = rows.length > limit;
    const pageRows = hasMore ? rows.slice(0, limit) : rows;
    const lastRow = pageRows[pageRows.length - 1];
    const nextCursor = hasMore && lastRow
      ? `${lastRow.created_at_iso}|${lastRow.id}`
      : null;

    return res.json({
      data: pageRows.map(r => ({
        id: r.id,
        orderNumber: r.order_number,
        createdAt: r.created_at_iso,
        totalCents: Number(r.total_cents),
        status: r.status,
        paymentMethod: r.payment_method ?? 'eftpos',
        items: normalizeHistoryItems(
          Array.isArray(r.items) ? r.items : (typeof r.items === 'string' ? JSON.parse(r.items) : [])
        ),
        notes: r.notes,
        tipCents: Number(r.tip_cents ?? 0),
        surchargeCents: Number(r.surcharge_cents ?? 0),
        splitPayments: r.split_payments ?? null,
        discountCents: Number(r.discount_cents ?? 0),
        source: r.source ?? 'pos',
        tableNumber: r.table_number ?? null,
        customerName: r.customer_name,
        staffName: r.staff_name,
      })),
      nextCursor,
    });
  } catch (err: any) {
    req.log.error({ err }, 'GET /pos/orders failed');
    return res.status(500).json({ error: 'Failed to fetch orders' });
  }
});

// ── GET /pos/summary — today's POS sales for this shift/store ─────────────
router.get('/summary', async (req, res) => {
  await ensurePosSchemaReady();

  try {
    const result = await db.execute(sql`
      SELECT
        COUNT(*) AS order_count,
        COALESCE(SUM(total_cents), 0) AS revenue_cents
      FROM orders
      WHERE source = 'pos'
        AND created_at >= DATE_TRUNC('day', NOW() AT TIME ZONE 'Australia/Sydney') AT TIME ZONE 'Australia/Sydney' AT TIME ZONE 'UTC'
        AND status NOT IN ('cancelled', 'refunded')
    `);

    const row = (result.rows ?? result as unknown as any[])[0];
    return res.json({
      data: {
        orderCount: Number(row?.order_count ?? 0),
        revenueCents: Number(row?.revenue_cents ?? 0),
      },
    });
  } catch {
    return res.json({ data: { orderCount: 0, revenueCents: 0 } });
  }
});

// ── POST /pos/linkly/refund — initiate a Linkly refund transaction ───────────
// PIN is verified here so the terminal only opens after authorization.
// On completion the client calls POST /pos/orders/:id/refund with linklySessionId.
router.post('/linkly/refund', async (req, res) => {
  await ensurePosSchemaReady();
  const { orderId, amountCents, supervisorPin } = req.body ?? {};

  if (!['director', 'master', 'manager', 'shop_display'].includes(req.user!.role)) {
    return res.status(403).json({ error: 'Director or manager access required to issue refunds' });
  }
  if (!orderId || typeof orderId !== 'string') {
    return res.status(400).json({ error: 'orderId is required' });
  }
  if (!Number.isSafeInteger(amountCents) || amountCents <= 0) {
    return res.status(400).json({ error: 'amountCents must be positive' });
  }

  // Verify supervisor PIN before opening the terminal
  const isShopDisplay = req.user!.role === 'shop_display';
  const posThresholds = await getPosThresholds();
  if (isShopDisplay || posThresholds.refundRequiresPin) {
    if (!supervisorPin || !/^\d{4}$/.test(String(supervisorPin))) {
      return res.status(403).json({ error: 'A manager PIN is required to process refunds.', code: 'REFUND_PIN_REQUIRED' });
    }
    const pinValid = await verifySupervisorPin(String(supervisorPin));
    if (!pinValid) {
      recordAuditLog({ actor: req.user, action: 'pos.refund_pin_fail', entityType: 'pos_order', entityId: orderId }).catch(() => {});
      recordPosPinHistory(req, false, 'REFUND_PIN_INVALID', req.user?.id, req.user?.email, req.user?.role);
      return res.status(403).json({ error: 'Incorrect manager PIN. Refund denied.', code: 'REFUND_PIN_INVALID' });
    }
    recordPosPinHistory(req, true, null, req.user?.id, req.user?.email, req.user?.role);
  }

  // Validate the order exists and is an EFTPOS POS order
  const orderResult = await db.execute(sql`
    SELECT id, total_cents, status, source, payment_method FROM orders WHERE id = ${orderId} LIMIT 1
  `);
  const order = ((((orderResult as any).rows ?? (orderResult as any) ?? []) as any[])[0] ?? null) as any;
  if (!order) return res.status(404).json({ error: 'Order not found' });
  if (order.source !== 'pos') return res.status(400).json({ error: 'Only POS orders can be refunded via this endpoint' });
  if (order.status === 'cancelled' || order.status === 'refunded') {
    return res.status(400).json({ error: 'Order is already cancelled or refunded' });
  }
  if (order.payment_method !== 'eftpos') {
    return res.status(400).json({ error: 'This order was not paid by EFTPOS' });
  }

  const previous = await db.execute(sql`
    SELECT COALESCE(SUM(refund_amount_cents), 0)::int AS refunded
    FROM pos_order_refunds WHERE order_id = ${orderId}
  `);
  const remaining = Number(order.total_cents) - Number(previous.rows[0]?.refunded ?? 0);
  if (amountCents > remaining) return res.status(409).json({ error: 'Refund exceeds the remaining sale balance' });
  const sessionId = randomUUID();
  const chargeAmount = amountCents;
  const txnRef = `RF${sessionId.replace(/-/g, '').slice(0, 10).toUpperCase()}`;

  try {
    const started = await startRefundTransaction({
      userId: req.user!.id,
      sessionId,
      amountCents: chargeAmount,
      txnRef,
      operatorId: req.user!.id,
      operatorName: req.user!.name ?? req.user!.email ?? 'Staff',
      source: 'pos',
      orderId,
      notificationUrl: buildLinklyNotificationUrl(req, sessionId),
    });
    posActiveSessions.set(sessionId, { deviceUserId: req.user!.id, amountCents: chargeAmount, createdAt: Date.now() });
    return res.json({ data: { sessionId, amountCents: chargeAmount, txnRef: started.txnRef, recoveryRequired: started.recoveryRequired } });
  } catch (err: any) {
    req.log.error({ err }, 'POS Linkly refund initiation error');
    return res.status(400).json({ error: err.message ?? 'Could not reach Linkly Cloud.' });
  }
});

// ── POST /pos/orders/:id/refund — PIN-gated refund (full or partial) ─────────
router.post('/orders/:id/refund', async (req, res) => {
  await ensurePosSchemaReady();
  const { id } = req.params;
  const { amountCents, reason, supervisorPin, linklySessionId, refundRequestId } = req.body ?? {};

  const isShopDisplay = req.user!.role === 'shop_display';
  if (!['director', 'master', 'manager', 'shop_display'].includes(req.user!.role)) {
    return res.status(403).json({ error: 'Director or manager access required to issue refunds' });
  }
  if (!Number.isSafeInteger(amountCents) || amountCents <= 0) {
    return res.status(400).json({ error: 'amountCents must be a positive integer' });
  }
  const requestKey = typeof linklySessionId === 'string' && linklySessionId
    ? `linkly:${linklySessionId}` : typeof refundRequestId === 'string' && /^[a-zA-Z0-9_-]{8,100}$/.test(refundRequestId)
      ? `cash:${refundRequestId}` : null;
  if (!requestKey) return res.status(400).json({ error: 'A refundRequestId or linklySessionId is required for safe retries' });

  // ── When a Linkly session ID is provided, the PIN was already verified during
  //    the refund initiation step — verify the Linkly result instead.
  if (linklySessionId && typeof linklySessionId === 'string') {
    const linklyTxn = await getStoredLinklyTransaction(linklySessionId);
    if (!linklyTxn) {
      return res.status(400).json({ error: 'Linkly refund session not found. Please retry the refund.' });
    }
    if (!linklyTxn.complete) {
      return res.status(400).json({ error: 'Linkly refund is still in progress.' });
    }
    if (!linklyTxn.success) {
      return res.status(400).json({ error: 'Linkly refund was declined by the terminal.' });
    }
    if (linklyTxn.txnType !== 'R' || linklyTxn.source !== 'pos' || linklyTxn.orderId !== id || linklyTxn.amountCents !== amountCents) {
      return res.status(400).json({ error: 'Linkly session does not match this order.' });
    }
  } else {
    // ── Server-side refund PIN gate ─────────────────────────────────────────
    // shop_display accounts must always provide a valid supervisor PIN regardless
    // of the refundRequiresPin threshold — the PIN is the privilege escalation proof.
    const posThresholds = await getPosThresholds();
    if (isShopDisplay || posThresholds.refundRequiresPin) {
      if (!supervisorPin || !/^\d{4}$/.test(String(supervisorPin))) {
        return res.status(403).json({ error: 'A manager PIN is required to process refunds.', code: 'REFUND_PIN_REQUIRED' });
      }
      const pinValid = await verifySupervisorPin(String(supervisorPin));
      if (!pinValid) {
        recordAuditLog({ actor: req.user, action: 'pos.refund_pin_fail', entityType: 'pos_order', entityId: id }).catch(() => {});
        recordPosPinHistory(req, false, 'REFUND_PIN_INVALID', req.user?.id, req.user?.email, req.user?.role);
        return res.status(403).json({ error: 'Incorrect manager PIN. Refund denied.', code: 'REFUND_PIN_INVALID' });
      }
      recordPosPinHistory(req, true, null, req.user?.id, req.user?.email, req.user?.role);
    }
  }

  const refundSession = await getOrCreateCurrentRegisterSession(req.user!.id);
  const outcome = await db.transaction(async (tx) => {
    const result = await tx.execute(sql`
      SELECT id, total_cents, status, source, user_id, tier_eligible_spend_cents,
             surcharge_cents, loyalty_points_used, payment_method, split_payments
      FROM orders WHERE id = ${id} FOR UPDATE
    `);
    const order = result.rows[0] as any;
    if (!order) return { error: 'Order not found', status: 404 };
    if (order.source !== 'pos') return { error: 'Only POS orders can be refunded via this endpoint', status: 400 };

    const existing = await tx.execute(sql`
      SELECT refund_amount_cents FROM pos_order_refunds
      WHERE order_id = ${id} AND request_key = ${requestKey}
    `);
    if (existing.rows.length) {
      if (Number(existing.rows[0].refund_amount_cents) !== amountCents) {
        return { error: 'Refund request ID was already used for a different amount', status: 409 };
      }
      return { refundAmountCents: amountCents, isFullRefund: order.status === 'cancelled', userId: String(order.user_id), replay: true };
    }
    if (['cancelled', 'refunded', 'voided'].includes(order.status)) {
      return { error: 'Order is already cancelled or refunded', status: 409 };
    }
    const totals = await tx.execute(sql`
      SELECT COALESCE(SUM(refund_amount_cents), 0)::int AS refunded
      FROM pos_order_refunds WHERE order_id = ${id}
    `);
    const refunded = Number(totals.rows[0]?.refunded ?? 0);
    const total = Number(order.total_cents);
    if (amountCents > total - refunded) {
      return { error: 'Refund exceeds the remaining sale balance', status: 409 };
    }
    const cumulative = refunded + amountCents;
    const isFullRefund = cumulative === total;
    const eligible = Number(order.tier_eligible_spend_cents ??
      Math.max(0, total - Number(order.surcharge_cents ?? 0) + Number(order.loyalty_points_used ?? 0) * 5));
    const awards = await tx.execute(sql`
      SELECT
        (SELECT COALESCE(SUM(points), 0)::int FROM loyalty_transactions
         WHERE reference_id = ${id} AND user_id = ${order.user_id} AND type = 'earn' AND points > 0) AS points,
        (SELECT COALESCE(SUM(coffee_stamps_delta), 0)::int FROM loyalty_activity_log
         WHERE order_id = ${id} AND customer_id = ${order.user_id}
           AND activity_type IN ('staff_scan', 'in_app_order') AND coffee_stamps_delta > 0) AS stamps,
        (SELECT COALESCE(SUM(points), 0)::int FROM loyalty_transactions
         WHERE reference_id = ${id} AND user_id = ${order.user_id}
           AND type = 'redeem' AND description = 'POS refund — points reversed') AS reversed_points,
        (SELECT COALESCE(SUM(coffee_stamps_delta), 0)::int FROM loyalty_activity_log
         WHERE order_id = ${id} AND customer_id = ${order.user_id}
           AND activity_type = 'order_refund') AS reversed_stamps
    `);
    const awarded = awards.rows[0] as any;
    const earnedPoints = Math.max(0, Number(awarded.points));
    const earnedStamps = Math.max(0, Number(awarded.stamps));
    const entitlement = getCumulativeRefundEntitlement({
      orderTotalCents: total, eligibleSpendCents: eligible, refundedCents: cumulative,
      awardedPoints: earnedPoints, awardedStamps: earnedStamps,
    });
    const pointsToReverse = Math.max(0, earnedPoints - entitlement.pointsToKeep + Number(awarded.reversed_points ?? 0));
    const stampsToReverse = Math.max(0, earnedStamps - entitlement.stampsToKeep + Number(awarded.reversed_stamps ?? 0));

    await tx.execute(sql`
      UPDATE orders SET status = ${isFullRefund ? 'cancelled' : 'received'},
        cancel_reason = ${isFullRefund ? 'refund: ' + (reason ?? 'POS refund') : null},
        refunded_eligible_spend_cents = ${entitlement.refundedEligibleSpendCents},
        updated_at = now()
      WHERE id = ${id}
    `);
    if (pointsToReverse > 0) {
      await tx.execute(sql`UPDATE customer_profiles
        SET loyalty_points = loyalty_points - ${pointsToReverse}, updated_at = now()
        WHERE user_id = ${order.user_id}`);
      await tx.insert(loyaltyTransactionsTable).values({
        id: randomUUID(), userId: String(order.user_id), referenceId: id,
        points: -pointsToReverse, type: 'redeem', description: 'POS refund — points reversed',
      });
      await tx.insert(loyaltyActivityLogTable).values({
        id: randomUUID(), customerId: String(order.user_id), orderId: id,
        activityType: 'points_redeem', pointsDelta: -pointsToReverse,
        coffeeStampsDelta: 0, freeCoffeeRewardsDelta: 0,
        description: 'POS refund — points reversed',
      });
    }
    if (stampsToReverse > 0) {
      const profileResult = await tx.execute(sql`
        SELECT coffee_stamp_count, coffee_stamp_goal, free_coffee_rewards
        FROM customer_profiles WHERE user_id = ${order.user_id} FOR UPDATE
      `);
      const profile = profileResult.rows[0] as any;
      if (!profile) throw new Error('Customer profile missing during refund');
      const goal = Math.max(1, Number(profile.coffee_stamp_goal ?? 6));
      const available = Number(profile.coffee_stamp_count) + Number(profile.free_coffee_rewards) * goal;
      const removed = Math.min(stampsToReverse, available);
      const remaining = available - removed;
      const nextRewards = Math.floor(remaining / goal);
      const nextStamps = remaining % goal;
      await tx.execute(sql`UPDATE customer_profiles
        SET coffee_stamp_count = ${nextStamps}, stamp_count = ${nextStamps},
            free_coffee_rewards = ${nextRewards}, free_coffees_earned = ${nextRewards},
            updated_at = now() WHERE user_id = ${order.user_id}`);
      await tx.insert(loyaltyActivityLogTable).values({
        id: randomUUID(), customerId: String(order.user_id), orderId: id,
        activityType: 'order_refund', pointsDelta: 0, coffeeStampsDelta: -removed,
        freeCoffeeRewardsDelta: nextRewards - Number(profile.free_coffee_rewards),
        description: 'POS refund — coffee stamps reversed',
      });
    }
    if (isFullRefund) {
      await tx.update(claimedRewardsTable)
        .set({ status: 'available', redeemedAt: null, orderId: null })
        .where(and(eq(claimedRewardsTable.orderId, id), eq(claimedRewardsTable.status, 'redeemed')));
    }
    await recordPosRefundEvent({
      orderId: id, registerSessionId: refundSession.id, refundAmountCents: amountCents,
      paymentMethod: order.payment_method, splitPayments: order.split_payments,
      reason: typeof reason === 'string' ? reason : null, createdByUserId: req.user!.id,
      approvedByUserId: req.user!.id, isVoid: false, requestKey,
    }, tx);
    return { refundAmountCents: amountCents, isFullRefund, userId: String(order.user_id), replay: false };
  });
  if ('error' in outcome) return res.status(outcome.status ?? 409).json({ error: outcome.error });
  // Tier refresh is derived from committed order state. A replay can repair a
  // previous refresh failure without issuing a second refund.
  await refreshCustomerAnnualLoyaltyTier(outcome.userId);

  if (!outcome.replay) await recordAuditLog({
    actor: req.user,
    entityType: 'pos_order',
    entityId: id,
    action: 'pos.refund',
    reason: reason ?? null,
    metadata: { refundAmountCents: amountCents, refundType: outcome.isFullRefund ? 'full' : 'partial' },
  });

  return res.json({ success: true, refundAmountCents: amountCents, isFullRefund: outcome.isFullRefund });
});

// ── Linkly config & transaction routes ───────────────────────────────────────
router.get('/linkly/config', async (req, res) => {
  await ensurePosSchemaReady();
  const data = await getLinklyPublicConfig(req.user!.id);
  return res.json({ data });
});

router.patch('/linkly/config', async (req, res) => {
  await ensurePosSchemaReady();
  const {
    linklyEnabled,
    environment,
    linklyUsername,
    linklyPassword,
    linklyPairingCode,
    linklyPosName,
    linklyPosVersion,
    linklyPosId,
    linklyPosVendorId,
  } = req.body ?? {};
  await saveLinklyConfig(req.user!.id, {
    linklyEnabled,
    environment,
    linklyUsername,
    linklyPassword,
    linklyPairingCode,
    linklyPosName,
    linklyPosVersion,
    linklyPosId,
    linklyPosVendorId,
  });
  return res.json({ success: true });
});

router.post('/linkly/pair', async (req, res) => {
  await ensurePosSchemaReady();
  req.log.info({ userId: req.user!.id }, 'Linkly pair: request received');
  try {
    const result = await pairLinklyPinPad(req.user!.id);
    req.log.info({ userId: req.user!.id, terminalId: result.terminalId }, 'Linkly pair: succeeded');
    return res.json({ success: true, terminalId: result.terminalId ?? null });
  } catch (error: any) {
    req.log.warn({ userId: req.user!.id, err: error?.message }, 'Linkly pair: failed');
    return res.status(400).json({ error: error?.message ?? 'Linkly pairing failed.' });
  }
});

router.post('/linkly/token', async (req, res) => {
  await ensurePosSchemaReady();
  try {
    await getLinklyToken(req.user!.id, true);
    const config = await getLinklyPublicConfig(req.user!.id);
    return res.json({ success: true, tokenExpiresAt: config.tokenExpiresAt });
  } catch (error: any) {
    return res.status(400).json({ error: error?.message ?? 'Linkly token request failed.' });
  }
});

router.post('/linkly/settlement', async (req, res) => {
  await ensurePosSchemaReady();
  const settlementType = req.body?.settlementType === 'P' ? 'P' : 'S';
  try {
    const result = await runSettlementAction(req.user!.id, settlementType);
    return res.json({ data: result });
  } catch (error: any) {
    return res.status(400).json({ error: error?.message ?? 'Linkly settlement failed.' });
  }
});

router.post('/linkly/reprint', async (req, res) => {
  await ensurePosSchemaReady();
  const mode = req.body?.mode === 'pinpad' ? 'pinpad' : 'pos';
  try {
    const result = await runReprintReceiptAction(req.user!.id, mode);
    return res.json({ data: result });
  } catch (error: any) {
    return res.status(400).json({ error: error?.message ?? 'Linkly receipt reprint failed.' });
  }
});

// ── POST /pos/linkly/transaction — initiate EFTPOS via Linkly ─────────────
router.post('/linkly/transaction', async (req, res) => {
  await ensurePosSchemaReady();
  const { amountCents } = req.body ?? {};
  if (!amountCents || Number(amountCents) <= 0)
    return res.status(400).json({ error: 'amountCents is required and must be positive' });

  const sessionId = randomUUID();
  const chargeAmount = Math.round(Number(amountCents));
  const txnRef = `BF${sessionId.replace(/-/g, '').slice(0, 10).toUpperCase()}`;

  try {
    const started = await startPurchaseTransaction({
      userId: req.user!.id,
      sessionId,
      amountCents: chargeAmount,
      txnRef,
      operatorId: req.user!.id,
      operatorName: req.user!.name ?? req.user!.email ?? 'Staff',
      source: 'pos',
      notificationUrl: buildLinklyNotificationUrl(req, sessionId),
    });
    posActiveSessions.set(sessionId, { deviceUserId: req.user!.id, amountCents: chargeAmount, createdAt: Date.now() });
    return res.json({
      data: {
        sessionId,
        amountCents: chargeAmount,
        txnRef: started.txnRef,
        recoveryRequired: started.recoveryRequired,
      },
    });
  } catch (err: any) {
    req.log.error({ err }, 'POS Linkly transaction initiation error');
    return res.status(400).json({ error: err.message ?? 'Could not reach Linkly Cloud.' });
  }
});

// ── Shared helper: build the Linkly result payload for both SSE and poll ─────
function buildLinklyResultPayload(status: any) {
  return {
    sessionId: status.sessionId,
    txnRef: status.txnRef,
    status: status.status,
    responseCode: status.responseCode,
    responseText: status.responseText,
    approved: status.success,
    complete: status.complete,
    amountSurchargeCents: status.amountSurchargeCents,
    authCode: status.authCode,
    rrn: status.rrn,
    stan: status.stan,
    catid: status.catid,
    caid: status.caid,
    rfn: status.rfn,
    ref: status.ref,
    receiptText: status.receiptText ?? null,
  };
}

// ── GET /pos/linkly/transaction/:sessionId/stream — SSE push for EFTPOS ──────
// Opens an SSE stream that resolves the instant Linkly's webhook fires. Falls
// back automatically on the client if the stream drops (1-second poll safety net).
// Closes after the first completion event or a 90-second timeout.
router.get('/linkly/transaction/:sessionId/stream', async (req, res) => {
  await ensurePosSchemaReady();
  const { sessionId } = req.params;

  const binding = posActiveSessions.get(sessionId);
  if (!binding) return res.status(404).json({ error: 'Session not found or expired.' });
  if (binding.deviceUserId !== req.user!.id) return res.status(403).json({ error: 'Session belongs to a different device.' });

  // If already complete, send the result immediately without holding a connection open.
  // Do NOT delete from posActiveSessions here — the parallel poll fallback on the client
  // may still be in-flight and needs the session binding to return a 200 instead of 404.
  const existing = await getStoredLinklyTransaction(sessionId);
  if (existing?.complete) {
    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    res.flushHeaders();
    res.write(`data: ${JSON.stringify(buildLinklyResultPayload(existing))}\n\n`);
    res.end();
    return;
  }

  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no');
  res.flushHeaders();

  let unsubscribe: (() => void) | null = null;
  let done = false;

  const heartbeat = setInterval(() => {
    try { res.write(': heartbeat\n\n'); } catch {}
  }, 20_000);

  const cleanup = () => {
    if (done) return;
    done = true;
    clearInterval(heartbeat);
    clearTimeout(streamTimeout);
    if (unsubscribe) { unsubscribe(); unsubscribe = null; }
  };

  const streamTimeout = setTimeout(() => {
    cleanup();
    try {
      res.write(`event: timeout\ndata: ${JSON.stringify({ status: 'timeout' })}\n\n`);
      res.end();
    } catch {}
  }, 90_000);

  unsubscribe = subscribeToLinklyTransaction(sessionId, (result) => {
    cleanup();
    try {
      res.write(`data: ${JSON.stringify(buildLinklyResultPayload(result))}\n\n`);
      // Do NOT delete from posActiveSessions here. The parallel poll running on the
      // client may still be in-flight; it needs the session to get a 200 result
      // rather than a 404. The poll endpoint deletes the session when it sees
      // complete=true, and the 5-minute GC prunes anything the poll doesn't reach.
      res.end();
    } catch {}
  });

  req.on('close', cleanup);
  return;
});

// ── GET /pos/linkly/terminal-status — lightweight idle heartbeat check ────
// Must be registered BEFORE /linkly/:sessionId to avoid being swallowed by
// the dynamic :sessionId pattern.
router.get('/linkly/terminal-status', async (req, res) => {
  try {
    const config = await getLinklyPublicConfig(req.user!.id);
    if (!config.linklyEnabled || !config.linklyConfigComplete) {
      return res.json({ data: { reachable: false, configured: false, message: 'Terminal not configured' } });
    }
    const expiresAt = config.tokenExpiresAt ? new Date(config.tokenExpiresAt).getTime() : 0;
    const tokenValid = expiresAt - 90_000 > Date.now();
    return res.json({
      data: {
        reachable: tokenValid,
        configured: true,
        tokenExpiresAt: config.tokenExpiresAt,
        message: tokenValid ? 'Terminal ready' : 'Auth token expiring — will refresh on next transaction',
      },
    });
  } catch (err: any) {
    req.log.warn({ err }, 'POS Linkly terminal-status check failed');
    return res.json({ data: { reachable: false, configured: false, message: err?.message ?? 'Failed to check terminal status' } });
  }
});

// ── GET /pos/linkly/:sessionId — poll Linkly transaction status ───────────
router.get('/linkly/:sessionId', async (req, res) => {
  await ensurePosSchemaReady();
  const { sessionId } = req.params;

  const binding = posActiveSessions.get(sessionId);
  if (!binding) return res.status(404).json({ error: 'Session not found or expired.' });
  if (binding.deviceUserId !== req.user!.id) return res.status(403).json({ error: 'Session belongs to a different device.' });

  try {
    const status = await recoverOrPollTransaction(req.user!.id, sessionId);
    if (status.complete) posActiveSessions.delete(sessionId);
    return res.json({
      data: {
        sessionId: status.sessionId,
        txnRef: status.txnRef,
        status: status.status,
        responseCode: status.responseCode,
        responseText: status.responseText,
        approved: status.success,
        complete: status.complete,
        amountSurchargeCents: status.amountSurchargeCents,
        authCode: status.authCode,
        rrn: status.rrn,
        stan: status.stan,
        catid: status.catid,
        caid: status.caid,
        rfn: status.rfn,
        ref: status.ref,
        receiptText: status.receiptText ?? null,
        pollClassification: status.pollClassification,
      },
    });
  } catch (err: any) {
    req.log.error({ err }, 'POS Linkly poll error');
    return res.json({ data: { status: 'pending', responseText: 'Checking terminal status…', approved: false, complete: false, pollClassification: 'error' } });
  }
});

// ── DELETE /pos/linkly/:sessionId — cancel Linkly transaction ────────────
router.delete('/linkly/:sessionId', async (req, res) => {
  await ensurePosSchemaReady();
  const { sessionId } = req.params;

  const binding = posActiveSessions.get(sessionId);
  if (binding && binding.deviceUserId !== req.user!.id)
    return res.status(403).json({ error: 'Session belongs to a different device.' });

  posActiveSessions.delete(sessionId);

  // Send the CANCEL key (Key "0") to the Linkly pinpad so it stops waiting
  // immediately. Fire-and-forget — we don't block the response on this.
  const userId = binding?.deviceUserId ?? req.user!.id;
  cancelLinklyTransaction(userId, sessionId).catch((err: any) => {
    req.log.warn({ err, sessionId }, 'Linkly cancel sendkey failed (non-fatal)');
  });

  return res.json({ success: true });
});

// ── POST /pos/ticket-void-log — audit-log a voided in-progress ticket (pre-payment) ──
router.post('/ticket-void-log', async (req, res) => {
  await ensurePosSchemaReady();
  const { items, totalCents, supervisorPin } = req.body;

  const TICKET_VOID_PIN_THRESHOLD = 5_000; // $50 in cents — server-side, cannot be bypassed by client
  const total = Number(totalCents ?? 0);
  const pinStr = typeof supervisorPin === 'string' ? supervisorPin : null;

  if (total >= TICKET_VOID_PIN_THRESHOLD) {
    // PIN is mandatory for high-value ticket voids
    if (!pinStr) {
      return res.status(403).json({ error: 'Supervisor PIN required for voids above $50.', code: 'SUPERVISOR_PIN_REQUIRED' });
    }
    const valid = await verifySupervisorPin(pinStr);
    if (!valid) {
      recordPosPinHistory(req, false, 'SUPERVISOR_PIN_INVALID', req.user!.id, null, req.user!.role);
      return res.status(403).json({ error: 'Incorrect supervisor PIN.', code: 'SUPERVISOR_PIN_INVALID' });
    }
    recordPosPinHistory(req, true, null, req.user!.id, null, req.user!.role);
  } else if (pinStr) {
    // Below threshold: verify if provided, but don't require
    const valid = await verifySupervisorPin(pinStr);
    if (!valid) {
      recordPosPinHistory(req, false, 'SUPERVISOR_PIN_INVALID', req.user!.id, null, req.user!.role);
      return res.status(403).json({ error: 'Incorrect supervisor PIN.', code: 'SUPERVISOR_PIN_INVALID' });
    }
    recordPosPinHistory(req, true, null, req.user!.id, null, req.user!.role);
  }

  await recordAuditLog({
    actor: req.user,
    action: 'pos.ticket_void',
    entityType: 'pos_ticket',
    entityId: 'in_progress',
    reason: 'void_before_payment',
    metadata: {
      itemCount: Array.isArray(items) ? items.length : 0,
      totalCents: Number(totalCents ?? 0),
    },
  });

  return res.json({ success: true });
});

// ── PATCH /pos/orders/:id/void — void a POS order within 5 minutes ─────────
router.patch('/orders/:id/void', async (req, res) => {
  await ensurePosSchemaReady();
  const { id } = req.params;
  const supervisorPin = typeof req.body?.supervisorPin === 'string' ? req.body.supervisorPin : null;

  // Supervisor PIN is always required to void a completed order
  if (!supervisorPin) {
    return res.status(403).json({ error: 'Supervisor PIN required to void a completed transaction.', code: 'SUPERVISOR_PIN_REQUIRED' });
  }
  const valid = await verifySupervisorPin(supervisorPin);
  if (!valid) {
    recordPosPinHistory(req, false, 'SUPERVISOR_PIN_INVALID', req.user!.id, null, req.user!.role);
    return res.status(403).json({ error: 'Incorrect supervisor PIN.', code: 'SUPERVISOR_PIN_INVALID' });
  }
  recordPosPinHistory(req, true, null, req.user!.id, null, req.user!.role);

  const FIVE_MINS_MS = 5 * 60 * 1000;

  const result = await db.execute(sql`
    SELECT id, created_at, status, source, total_cents, payment_method, split_payments,
           user_id, loyalty_points_earned, items
    FROM orders
    WHERE id = ${id}
    LIMIT 1
  `);

  const row = ((((result as any).rows ?? (result as any) ?? []) as any[])[0] ?? null) as any;
  if (!row) return res.status(404).json({ error: 'Order not found' });
  if (row.source !== 'pos') return res.status(400).json({ error: 'Only POS orders can be voided this way' });
  if (row.status === 'cancelled') return res.status(400).json({ error: 'Order is already cancelled' });

  const ageMs = Date.now() - Date.parse(dbUtcToIso(row.created_at as string | Date));
  if (ageMs > FIVE_MINS_MS) {
    return res.status(400).json({ error: 'Orders can only be voided within 5 minutes of completion' });
  }

  await db.execute(sql`
    UPDATE orders
    SET status = 'cancelled',
        cancel_reason = 'pos_void',
        updated_at = now()
    WHERE id = ${id}
  `);

  // Reverse loyalty if a customer was attached to this order
  if (row.user_id) {
    // Restore any claimed reward applied to this order
    try {
      await db.update(claimedRewardsTable)
        .set({ status: 'available', redeemedAt: null, orderId: null })
        .where(and(
          eq(claimedRewardsTable.orderId, id),
          eq(claimedRewardsTable.status, 'redeemed'),
        ));
    } catch (err: any) {
      req.log.error({ err, orderId: id }, 'POS void: claimed reward restore failed');
    }

    // Reverse loyalty points
    if (Number(row.loyalty_points_earned ?? 0) > 0) {
      try {
        await recordLoyaltyPoints({
          userId: String(row.user_id),
          pointsDelta: -Number(row.loyalty_points_earned),
          orderId: id,
          description: 'POS void — points reversed',
        });
      } catch (err: any) {
        req.log.error({ err, orderId: id }, 'POS void: loyalty points reversal failed');
      }
    }

    // Reverse only the stamps this order actually granted
    try {
      const coffeeStampCount = await getOutstandingCoffeeStampsForOrder(id);
      if (coffeeStampCount > 0) {
        await reverseCoffeeStamps({
          userId: String(row.user_id),
          stampsToRemove: coffeeStampCount,
          source: 'order_cancel',
          orderId: id,
          description: 'POS void — coffee stamps reversed',
        });
      }
    } catch (err: any) {
      req.log.error({ err, orderId: id }, 'POS void: coffee stamp reversal failed');
    }
    try {
      await refreshCustomerAnnualLoyaltyTier(String(row.user_id));
    } catch (err: any) {
      req.log.error({ err, orderId: id }, 'POS void: annual tier refresh failed');
    }
  }

  const voidSession = await getOrCreateCurrentRegisterSession(req.user!.id);
  await recordPosRefundEvent({
    orderId: id,
    registerSessionId: voidSession.id,
    refundAmountCents: Number(row.total_cents ?? 0),
    paymentMethod: typeof row.payment_method === 'string' ? row.payment_method : null,
    splitPayments: row.split_payments ?? null,
    reason: 'pos_void',
    createdByUserId: req.user!.id,
    approvedByUserId: req.user!.id,
    isVoid: true,
  });

  recordAuditLog({
    actor: req.user,
    action: 'pos.void',
    entityType: 'order',
    entityId: id,
    reason: 'pos_void',
  });

  return res.json({ success: true });
});

// ── POST /pos/orders/:id/email-invoice ────────────────────────────────────────
router.post('/orders/:id/email-invoice', async (req, res) => {
  await ensurePosSchemaReady();
  const { id } = req.params;
  const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : null;

  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return res.status(400).json({ error: 'A valid email address is required.' });
  }

  const result = await db.execute(sql`
    SELECT
      o.id, o.order_number, o.invoice_number, o.total_cents, o.items, o.payment_method,
      o.split_payments, o.surcharge_cents, o.discount_cents,
      COALESCE(NULLIF(o.contact_name, ''), u.name, 'Customer') AS customer_name,
      (SELECT SUM(lt2.points) FROM loyalty_transactions lt2
       WHERE lt2.reference_id = o.id AND lt2.type = 'earn') AS loyalty_points_earned
    FROM orders o
    LEFT JOIN users u ON u.id = o.user_id
    WHERE o.id = ${id}
    LIMIT 1
  `);

  const row = ((result as any).rows ?? (result as any) ?? [])[0] as any ?? null;
  if (!row) return res.status(404).json({ error: 'Order not found.' });

  const rawItems: Array<{ name?: string; productName?: string; quantity: number; unitPriceCents?: number; unit_price_cents?: number; variantName?: string; variant_name?: string }> =
    Array.isArray(row.items) ? row.items : (typeof row.items === 'string' ? JSON.parse(row.items) : []);

  const items = rawItems.map(i => ({
    name: i.name ?? i.productName ?? 'Item',
    quantity: Number(i.quantity ?? 1),
    unitPriceCents: Number(i.unitPriceCents ?? i.unit_price_cents ?? 0),
    variantName: i.variantName ?? i.variant_name,
  }));

  let totalCents    = Number(row.total_cents ?? 0);
  let surchargeCents = Number(row.surcharge_cents ?? 0);
  const discountCents  = Number(row.discount_cents ?? 0);
  const loyaltyPointsEarned = row.loyalty_points_earned ? Number(row.loyalty_points_earned) : null;
  const customerName = row.customer_name ?? 'Customer';
  // Prefer the sequential invoice number (INV-XXXX); fall back to order number for legacy rows
  const invoiceLabel = row.invoice_number ?? row.order_number ?? id.slice(0, 8).toUpperCase();
  const paymentMethod = row.payment_method ?? 'eftpos';
  const date = new Date().toLocaleDateString('en-AU', { day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit', timeZone: 'Australia/Sydney' });

  // ── Reconcile surcharge against Linkly ────────────────────────────────────
  // If the Linkly terminal reported a higher surcharge than what was stored
  // (e.g. the webhook fired after the order was created), heal the order row
  // so the emailed invoice is always accurate and future reads see the correct value.
  try {
    const linklyResult = await db.execute(sql`
      SELECT COALESCE(SUM(amount_surcharge_cents), 0)::int AS total_surcharge
      FROM linkly_transactions
      WHERE order_id = ${id}
    `);
    const linklySurcharge = Number(
      ((linklyResult as any).rows?.[0] ?? (linklyResult as any)[0])?.total_surcharge ?? 0
    );
    if (linklySurcharge > surchargeCents) {
      const correctedTotal = totalCents - surchargeCents + linklySurcharge;
      await db.execute(sql`
        UPDATE orders
        SET surcharge_cents = ${linklySurcharge},
            total_cents     = ${correctedTotal},
            updated_at      = now()
        WHERE id = ${id}
      `);
      surchargeCents = linklySurcharge;
      totalCents     = correctedTotal;
    }
  } catch (err: any) {
    req.log.warn({ err, orderId: id }, 'email-invoice: Linkly surcharge reconciliation failed — using stored value');
  }

  const subtotalCents  = totalCents - surchargeCents + discountCents;

  const { sendEmail, buildPosReceiptEmail } = await import('../lib/emailService.js');
  const html = buildPosReceiptEmail({ orderNumber: invoiceLabel, customerName, items, subtotalCents, surchargeCents, discountCents, totalCents, paymentMethod, splitPayments: row.split_payments ?? null, loyaltyPointsEarned, date });
  const { success } = await sendEmail({
    to: email,
    subject: `Your Butterfield Cookies receipt — ${invoiceLabel}`,
    html,
  });

  if (!success) {
    return res.status(502).json({ error: 'Failed to send email. Check that Resend is connected.' });
  }

  return res.json({ success: true });
});

export default router;
