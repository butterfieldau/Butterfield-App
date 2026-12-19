import { db } from '@workspace/db';
import { sql } from 'drizzle-orm';
import { ensureRosterSchemaReady } from './ensureRosterSchemaReady.js';

let ensured = false;
let ensuringPromise: Promise<void> | null = null;

export async function ensureWorkforceSchemaReady(): Promise<void> {
  if (ensured) return;
  if (ensuringPromise) return ensuringPromise;

  ensuringPromise = (async () => {
    await ensureRosterSchemaReady();

    await db.execute(sql`
      ALTER TABLE staff_roster
        ADD COLUMN IF NOT EXISTS store_id text;
    `);

    await db.execute(sql`
      CREATE INDEX IF NOT EXISTS staff_roster_store_id_idx
        ON staff_roster(store_id);
    `);

    await db.execute(sql`
      ALTER TABLE staff_shifts
        ADD COLUMN IF NOT EXISTS roster_id text,
        ADD COLUMN IF NOT EXISTS approved_hourly_rate_cents integer,
        ADD COLUMN IF NOT EXISTS updated_at timestamp NOT NULL DEFAULT now();
    `);

    await db.execute(sql`
      CREATE INDEX IF NOT EXISTS staff_shifts_clock_in_idx
        ON staff_shifts(clock_in);
    `);

    await db.execute(sql`
      CREATE UNIQUE INDEX IF NOT EXISTS staff_shifts_roster_id_unique
        ON staff_shifts(roster_id)
        WHERE roster_id IS NOT NULL;
    `);

    await db.execute(sql`
      CREATE TABLE IF NOT EXISTS payroll_runs (
        id text PRIMARY KEY,
        period_start text NOT NULL,
        period_end text NOT NULL,
        store_id text,
        status text NOT NULL DEFAULT 'draft',
        estimated_roster_hours real NOT NULL DEFAULT 0,
        estimated_roster_cost_cents integer NOT NULL DEFAULT 0,
        actual_hours real NOT NULL DEFAULT 0,
        actual_labour_cost_cents integer NOT NULL DEFAULT 0,
        total_gross_cents integer NOT NULL DEFAULT 0,
        total_tax_est_cents integer NOT NULL DEFAULT 0,
        total_super_cents integer NOT NULL DEFAULT 0,
        total_net_est_cents integer NOT NULL DEFAULT 0,
        staff_count integer NOT NULL DEFAULT 0,
        shift_count integer NOT NULL DEFAULT 0,
        notes text,
        created_by_id text NOT NULL,
        reviewed_by_id text,
        reviewed_at timestamp,
        review_note text,
        finalised_by_id text,
        finalised_at timestamp,
        voided_by_id text,
        voided_at timestamp,
        void_reason text,
        created_at timestamp NOT NULL DEFAULT now(),
        updated_at timestamp NOT NULL DEFAULT now()
      );
    `);

    await db.execute(sql`
      CREATE INDEX IF NOT EXISTS payroll_runs_period_idx
        ON payroll_runs(period_start, period_end);
    `);

    await db.execute(sql`
      CREATE UNIQUE INDEX IF NOT EXISTS payroll_runs_active_period_store_unique
        ON payroll_runs(period_start, period_end, COALESCE(store_id, ''))
        WHERE status <> 'voided';
    `);

    await db.execute(sql`
      CREATE TABLE IF NOT EXISTS payroll_run_items (
        id text PRIMARY KEY,
        payroll_run_id text NOT NULL REFERENCES payroll_runs(id) ON DELETE CASCADE,
        shift_id text NOT NULL,
        roster_id text,
        user_id text NOT NULL,
        staff_name text NOT NULL,
        staff_position text NOT NULL DEFAULT 'crew',
        store_id text,
        shift_date text NOT NULL,
        scheduled_minutes integer NOT NULL DEFAULT 0,
        worked_minutes integer NOT NULL DEFAULT 0,
        unpaid_break_mins integer NOT NULL DEFAULT 0,
        paid_minutes integer NOT NULL DEFAULT 0,
        hourly_rate_cents integer NOT NULL,
        gross_pay_cents integer NOT NULL,
        tax_est_cents integer NOT NULL,
        super_cents integer NOT NULL,
        net_est_cents integer NOT NULL,
        is_active boolean NOT NULL DEFAULT true,
        created_at timestamp NOT NULL DEFAULT now()
      );
    `);

    await db.execute(sql`
      CREATE INDEX IF NOT EXISTS payroll_run_items_run_id_idx
        ON payroll_run_items(payroll_run_id);
    `);

    await db.execute(sql`
      CREATE INDEX IF NOT EXISTS payroll_run_items_user_id_idx
        ON payroll_run_items(user_id);
    `);

    await db.execute(sql`
      CREATE UNIQUE INDEX IF NOT EXISTS payroll_run_items_active_shift_unique
        ON payroll_run_items(shift_id)
        WHERE is_active = true;
    `);

    ensured = true;
  })().finally(() => {
    ensuringPromise = null;
  });

  return ensuringPromise;
}
