import { db } from '@workspace/db';
import { sql } from 'drizzle-orm';

/**
 * Reversible performance indexes for high-traffic administrative endpoints:
 *  - Unified Orders / All Orders (created_at, user_id, status)
 *  - People directory & Customer detail (users role/created_at, orders user_id/created_at,
 *    loyalty_transactions, customer_notes, customer_badges)
 *  - Wholesale directory, statements & Finance (wholesale_orders account_id, created_at, is_paid/paid_at)
 *  - Workforce reconciliation & timesheets (staff_shifts user_id/clock_in, staff_roster user_id/date)
 *
 * Every index is strictly non-destructive and reversible via `dropAdminPerformanceIndexes()`.
 */
export const ADMIN_PERFORMANCE_INDEX_NAMES = [
  'idx_orders_user_created_at',
  'idx_orders_created_at',
  'idx_orders_status_created_at',
  'idx_wholesale_orders_account_created_at',
  'idx_wholesale_orders_created_at',
  'idx_wholesale_orders_paid_at',
  'idx_users_role_created_at',
  'idx_loyalty_txns_user_created_at',
  'idx_customer_notes_user_created_at',
  'idx_customer_badges_user_id',
  'idx_staff_shifts_user_clock_in',
  'idx_staff_roster_user_date',
  'idx_staff_roster_date_start_time',
] as const;

let ensured = false;
let ensuringPromise: Promise<void> | null = null;

export async function ensureAdminPerformanceIndexesReady(): Promise<void> {
  if (ensured) return;
  if (ensuringPromise) return ensuringPromise;

  ensuringPromise = (async () => {
    const statements = [
      sql`CREATE INDEX IF NOT EXISTS idx_orders_user_created_at ON orders(user_id, created_at DESC)`,
      sql`CREATE INDEX IF NOT EXISTS idx_orders_created_at ON orders(created_at DESC)`,
      sql`CREATE INDEX IF NOT EXISTS idx_orders_status_created_at ON orders(status, created_at DESC)`,
      sql`CREATE INDEX IF NOT EXISTS idx_wholesale_orders_account_created_at ON wholesale_orders(account_id, created_at DESC)`,
      sql`CREATE INDEX IF NOT EXISTS idx_wholesale_orders_created_at ON wholesale_orders(created_at DESC)`,
      sql`CREATE INDEX IF NOT EXISTS idx_wholesale_orders_paid_at ON wholesale_orders(is_paid, paid_at)`,
      sql`CREATE INDEX IF NOT EXISTS idx_users_role_created_at ON users(role, created_at DESC)`,
      sql`CREATE INDEX IF NOT EXISTS idx_loyalty_txns_user_created_at ON loyalty_transactions(user_id, created_at DESC)`,
      sql`CREATE INDEX IF NOT EXISTS idx_customer_notes_user_created_at ON customer_notes(user_id, created_at DESC)`,
      sql`CREATE INDEX IF NOT EXISTS idx_customer_badges_user_id ON customer_badges(user_id)`,
      sql`CREATE INDEX IF NOT EXISTS idx_staff_shifts_user_clock_in ON staff_shifts(user_id, clock_in DESC)`,
      sql`CREATE INDEX IF NOT EXISTS idx_staff_roster_user_date ON staff_roster(user_id, date)`,
      sql`CREATE INDEX IF NOT EXISTS idx_staff_roster_date_start_time ON staff_roster(date, start_time)`,
    ];

    for (const stmt of statements) {
      await db.execute(stmt);
    }

    ensured = true;
  })().finally(() => {
    ensuringPromise = null;
  });

  return ensuringPromise;
}

/**
 * Cleanly reverses all indexes created by `ensureAdminPerformanceIndexesReady()`.
 * Intended for rollback verification and safe migration reversibility.
 */
export async function dropAdminPerformanceIndexes(): Promise<void> {
  for (const name of ADMIN_PERFORMANCE_INDEX_NAMES) {
    await db.execute(sql.raw(`DROP INDEX IF EXISTS "${name}"`));
  }
  ensured = false;
}
