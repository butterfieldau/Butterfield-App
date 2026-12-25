import { date, integer, jsonb, pgTable, text, timestamp, uniqueIndex } from "drizzle-orm/pg-core";

export type DirectorPayrollRosterSnapshot = {
  rosterShiftId: string;
  userId: string;
  employeeName: string;
  date: string;
  startTime: string;
  endTime: string;
  scheduledMinutes: number;
  hourlyRateCents: number | null;
  estimatedPayCents: number | null;
};

export type DirectorPayrollEmployeeSnapshot = {
  userId: string;
  employeeName: string;
  position: string;
  employmentStatus: string;
  hourlyRateCents: number | null;
  scheduledMinutes: number;
  actualMinutes: number;
  breakMinutes: number;
  payableMinutes: number;
  rosterEstimateCents: number | null;
  actualPayCents: number;
  shiftCount: number;
};

export type DirectorPayrollShiftSnapshot = {
  shiftId: string;
  userId: string;
  employeeName: string;
  position: string;
  employmentStatus: string;
  hourlyRateCents: number;
  clockIn: string;
  clockOut: string;
  actualMinutes: number;
  breakMinutes: number;
  payableMinutes: number;
  payCents: number;
  approvedAt: string;
  approvedById: string | null;
};

export const directorPayrollRunsTable = pgTable("director_payroll_runs", {
  id: text("id").primaryKey(),
  weekStart: date("week_start", { mode: "string" }).notNull(),
  weekEnd: date("week_end", { mode: "string" }).notNull(),
  status: text("status").notNull().default("draft"),
  rosterEstimatedCents: integer("roster_estimated_cents").notNull().default(0),
  actualPayableCents: integer("actual_payable_cents").notNull().default(0),
  approvedShiftCount: integer("approved_shift_count").notNull().default(0),
  rosterSnapshot: jsonb("roster_snapshot").$type<DirectorPayrollRosterSnapshot[]>().notNull(),
  employeeSnapshot: jsonb("employee_snapshot").$type<DirectorPayrollEmployeeSnapshot[]>().notNull(),
  createdById: text("created_by_id").notNull(),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  reviewedById: text("reviewed_by_id"),
  reviewedAt: timestamp("reviewed_at"),
  finalizedById: text("finalized_by_id"),
  finalizedAt: timestamp("finalized_at"),
}, (table) => [
  uniqueIndex("director_payroll_runs_week_start_uidx").on(table.weekStart),
]);

export const directorPayrollRunItemsTable = pgTable("director_payroll_run_items", {
  id: text("id").primaryKey(),
  payrollRunId: text("payroll_run_id").notNull().references(() => directorPayrollRunsTable.id, { onDelete: "cascade" }),
  shiftId: text("shift_id").notNull(),
  userId: text("user_id").notNull(),
  shiftSnapshot: jsonb("shift_snapshot").$type<DirectorPayrollShiftSnapshot>().notNull(),
}, (table) => [
  uniqueIndex("director_payroll_run_items_shift_uidx").on(table.shiftId),
]);

export type DirectorPayrollRun = typeof directorPayrollRunsTable.$inferSelect;
export type DirectorPayrollRunItem = typeof directorPayrollRunItemsTable.$inferSelect;
