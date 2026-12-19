import { pgTable, text, integer, real, boolean, timestamp } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";

/**
 * Persisted payroll runs generated strictly from approved, completed timesheets.
 * Lifecycle: draft -> reviewed -> finalised (immutable) | voided (only from draft/reviewed).
 * Pay rates are snapshotted onto each payroll_run_items row so future profile rate
 * changes or roster edits never mutate historical payroll records.
 */
export const payrollRunsTable = pgTable("payroll_runs", {
  id: text("id").primaryKey(),
  /** YYYY-MM-DD (Sydney calendar date, inclusive) */
  periodStart: text("period_start").notNull(),
  /** YYYY-MM-DD (Sydney calendar date, inclusive) */
  periodEnd: text("period_end").notNull(),
  /** Optional store scope; null means all stores */
  storeId: text("store_id"),
  /** draft | reviewed | finalised | voided */
  status: text("status").notNull().default("draft"),
  estimatedRosterHours: real("estimated_roster_hours").notNull().default(0),
  estimatedRosterCostCents: integer("estimated_roster_cost_cents").notNull().default(0),
  actualHours: real("actual_hours").notNull().default(0),
  actualLabourCostCents: integer("actual_labour_cost_cents").notNull().default(0),
  totalGrossCents: integer("total_gross_cents").notNull().default(0),
  totalTaxEstCents: integer("total_tax_est_cents").notNull().default(0),
  totalSuperCents: integer("total_super_cents").notNull().default(0),
  totalNetEstCents: integer("total_net_est_cents").notNull().default(0),
  staffCount: integer("staff_count").notNull().default(0),
  shiftCount: integer("shift_count").notNull().default(0),
  notes: text("notes"),
  createdById: text("created_by_id").notNull(),
  reviewedById: text("reviewed_by_id"),
  reviewedAt: timestamp("reviewed_at"),
  reviewNote: text("review_note"),
  finalisedById: text("finalised_by_id"),
  finalisedAt: timestamp("finalised_at"),
  voidedById: text("voided_by_id"),
  voidedAt: timestamp("voided_at"),
  voidReason: text("void_reason"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
});

/**
 * Individual approved shift line items snapshotted into a payroll run.
 * Protected by a partial unique index on (shift_id) WHERE is_active = true
 * so no shift can ever be paid twice across non-voided payroll runs.
 */
export const payrollRunItemsTable = pgTable("payroll_run_items", {
  id: text("id").primaryKey(),
  payrollRunId: text("payroll_run_id").notNull(),
  shiftId: text("shift_id").notNull(),
  rosterId: text("roster_id"),
  userId: text("user_id").notNull(),
  staffName: text("staff_name").notNull(),
  staffPosition: text("staff_position").notNull().default("crew"),
  storeId: text("store_id"),
  /** YYYY-MM-DD (Sydney calendar date of shift clock-in) */
  shiftDate: text("shift_date").notNull(),
  scheduledMinutes: integer("scheduled_minutes").notNull().default(0),
  workedMinutes: integer("worked_minutes").notNull().default(0),
  unpaidBreakMins: integer("unpaid_break_mins").notNull().default(0),
  paidMinutes: integer("paid_minutes").notNull().default(0),
  /** Snapshotted hourly rate in cents at payroll generation / approval time */
  hourlyRateCents: integer("hourly_rate_cents").notNull(),
  grossPayCents: integer("gross_pay_cents").notNull(),
  taxEstCents: integer("tax_est_cents").notNull(),
  superCents: integer("super_cents").notNull(),
  netEstCents: integer("net_est_cents").notNull(),
  /** True while parent payroll run is draft/reviewed/finalised; false if voided */
  isActive: boolean("is_active").notNull().default(true),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const insertPayrollRunSchema = createInsertSchema(payrollRunsTable).omit({
  createdAt: true,
  updatedAt: true,
});

export const insertPayrollRunItemSchema = createInsertSchema(payrollRunItemsTable).omit({
  createdAt: true,
});

export type PayrollRun = typeof payrollRunsTable.$inferSelect;
export type InsertPayrollRun = z.infer<typeof insertPayrollRunSchema>;
export type PayrollRunItem = typeof payrollRunItemsTable.$inferSelect;
export type InsertPayrollRunItem = z.infer<typeof insertPayrollRunItemSchema>;
