-- Up migration: Integrated Workforce, Timesheets and Payroll
-- Links staff_shifts to staff_roster, attaches store_id to staff_roster,
-- adds snapshotted approval rate, and creates persisted payroll_runs & payroll_run_items
-- with uniqueness constraints preventing duplicate timesheet links or duplicate payroll entries.

BEGIN;

-- 1. Attach store_id to staff_roster
ALTER TABLE staff_roster
  ADD COLUMN IF NOT EXISTS store_id text;

CREATE INDEX IF NOT EXISTS staff_roster_store_id_idx
  ON staff_roster(store_id);

-- Backfill staff_roster.store_id from each staff member's primary active store assignment where missing
UPDATE staff_roster r
SET store_id = ssa.store_id
FROM (
  SELECT DISTINCT ON (staff_id) staff_id, store_id
  FROM staff_store_assignments
  WHERE is_active = true
  ORDER BY staff_id, is_primary DESC, created_at ASC
) ssa
WHERE r.store_id IS NULL
  AND r.user_id = ssa.staff_id;

-- 2. Link staff_shifts to staff_roster & add snapshotted approval rate + updated_at
ALTER TABLE staff_shifts
  ADD COLUMN IF NOT EXISTS roster_id text,
  ADD COLUMN IF NOT EXISTS approved_hourly_rate_cents integer,
  ADD COLUMN IF NOT EXISTS updated_at timestamp NOT NULL DEFAULT now();

CREATE INDEX IF NOT EXISTS staff_shifts_clock_in_idx
  ON staff_shifts(clock_in);

CREATE UNIQUE INDEX IF NOT EXISTS staff_shifts_roster_id_unique
  ON staff_shifts(roster_id)
  WHERE roster_id IS NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS staff_shifts_open_user_unique
  ON staff_shifts(user_id)
  WHERE clock_out IS NULL;

-- 3. Persisted payroll runs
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

CREATE INDEX IF NOT EXISTS payroll_runs_period_idx
  ON payroll_runs(period_start, period_end);

CREATE UNIQUE INDEX IF NOT EXISTS payroll_runs_active_period_store_unique
  ON payroll_runs(period_start, period_end, COALESCE(store_id, ''))
  WHERE status <> 'voided';

-- 4. Persisted payroll run line items with snapshotted rates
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

CREATE INDEX IF NOT EXISTS payroll_run_items_run_id_idx
  ON payroll_run_items(payroll_run_id);

CREATE INDEX IF NOT EXISTS payroll_run_items_user_id_idx
  ON payroll_run_items(user_id);

CREATE UNIQUE INDEX IF NOT EXISTS payroll_run_items_active_shift_unique
  ON payroll_run_items(shift_id)
  WHERE is_active = true;

COMMIT;
