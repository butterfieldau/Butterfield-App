-- Down migration: Revert Integrated Workforce, Timesheets and Payroll schema additions

BEGIN;

DROP INDEX IF EXISTS payroll_run_items_active_shift_unique;
DROP INDEX IF EXISTS payroll_run_items_user_id_idx;
DROP INDEX IF EXISTS payroll_run_items_run_id_idx;
DROP TABLE IF EXISTS payroll_run_items;

DROP INDEX IF EXISTS payroll_runs_active_period_store_unique;
DROP INDEX IF EXISTS payroll_runs_period_idx;
DROP TABLE IF EXISTS payroll_runs;

DROP INDEX IF EXISTS staff_shifts_open_user_unique;
DROP INDEX IF EXISTS staff_shifts_roster_id_unique;
DROP INDEX IF EXISTS staff_shifts_clock_in_idx;
ALTER TABLE staff_shifts
  DROP COLUMN IF EXISTS updated_at,
  DROP COLUMN IF EXISTS approved_hourly_rate_cents,
  DROP COLUMN IF EXISTS roster_id;

DROP INDEX IF EXISTS staff_roster_store_id_idx;
ALTER TABLE staff_roster
  DROP COLUMN IF EXISTS store_id;

COMMIT;
