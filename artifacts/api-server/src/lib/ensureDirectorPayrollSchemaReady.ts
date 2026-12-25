import { db } from "@workspace/db";
import { sql } from "drizzle-orm";

let ensured = false;

export async function ensureDirectorPayrollSchemaReady(): Promise<void> {
  if (ensured) return;

  await db.execute(sql`
    CREATE TABLE IF NOT EXISTS director_payroll_runs (
      id text PRIMARY KEY,
      week_start date NOT NULL UNIQUE,
      week_end date NOT NULL,
      status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'finalized')),
      roster_estimated_cents integer NOT NULL DEFAULT 0,
      actual_payable_cents integer NOT NULL DEFAULT 0,
      approved_shift_count integer NOT NULL DEFAULT 0,
      roster_snapshot jsonb NOT NULL DEFAULT '[]'::jsonb,
      employee_snapshot jsonb NOT NULL DEFAULT '[]'::jsonb,
      created_by_id text NOT NULL,
      created_at timestamp NOT NULL DEFAULT now(),
      reviewed_by_id text,
      reviewed_at timestamp,
      finalized_by_id text,
      finalized_at timestamp
    );
  `);

  await db.execute(sql`
    CREATE TABLE IF NOT EXISTS director_payroll_run_items (
      id text PRIMARY KEY,
      payroll_run_id text NOT NULL REFERENCES director_payroll_runs(id) ON DELETE CASCADE,
      shift_id text NOT NULL UNIQUE,
      user_id text NOT NULL,
      shift_snapshot jsonb NOT NULL
    );
  `);

  await db.execute(sql`
    CREATE INDEX IF NOT EXISTS director_payroll_run_items_run_id_idx
    ON director_payroll_run_items(payroll_run_id);
  `);

  ensured = true;
}
