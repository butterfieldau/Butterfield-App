import { randomUUID } from "crypto";
import { Router } from "express";
import {
  and,
  asc,
  eq,
  gte,
  isNotNull,
  lt,
  sql,
  type InferSelectModel,
} from "drizzle-orm";
import {
  auditLogsTable,
  db,
  directorPayrollRunItemsTable,
  directorPayrollRunsTable,
  staffProfilesTable,
  staffRosterTable,
  staffShiftsTable,
  usersTable,
  type DirectorPayrollEmployeeSnapshot,
  type DirectorPayrollRosterSnapshot,
  type DirectorPayrollShiftSnapshot,
} from "@workspace/db";
import { requireRole } from "../middlewares/auth.js";
import { ensureDirectorPayrollSchemaReady } from "../lib/ensureDirectorPayrollSchemaReady.js";

const router = Router();
// Scoped to /payroll: this router shares the /director mount, so an unscoped
// guard would refuse managers every Director endpoint registered after it.
router.use("/payroll", requireRole("director", "master"));
router.use("/payroll", async (_req, _res, next) => {
  await ensureDirectorPayrollSchemaReady();
  next();
});

type PayrollRun = InferSelectModel<typeof directorPayrollRunsTable>;

function isMondayDate(value: unknown): value is string {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(date.getTime()) &&
    date.toISOString().slice(0, 10) === value &&
    date.getUTCDay() === 1;
}

function weekEndDate(weekStart: string): string {
  const end = new Date(`${weekStart}T00:00:00.000Z`);
  end.setUTCDate(end.getUTCDate() + 6);
  return end.toISOString().slice(0, 10);
}

function minutesBetween(start: Date, end: Date): number {
  return Math.max(0, Math.round((end.getTime() - start.getTime()) / 60_000));
}

function scheduledMinutesBetween(startTime: string, endTime: string): number {
  const [startHour, startMinute] = startTime.split(":").map(Number);
  const [endHour, endMinute] = endTime.split(":").map(Number);
  const start = startHour! * 60 + startMinute!;
  let end = endHour! * 60 + endMinute!;
  if (end <= start) end += 24 * 60;
  return end - start;
}

function buildRunPayload(
  run: PayrollRun,
  items: Array<InferSelectModel<typeof directorPayrollRunItemsTable>>,
) {
  return {
    ...run,
    rosterSnapshot: run.rosterSnapshot ?? [],
    employeeSnapshot: run.employeeSnapshot ?? [],
    shifts: items.map((item) => item.shiftSnapshot),
  };
}

async function findRun(weekStart: string) {
  const [run] = await db.select().from(directorPayrollRunsTable)
    .where(eq(directorPayrollRunsTable.weekStart, weekStart));
  if (!run) return null;
  const items = await db.select().from(directorPayrollRunItemsTable)
    .where(eq(directorPayrollRunItemsTable.payrollRunId, run.id))
    .orderBy(asc(directorPayrollRunItemsTable.shiftId));
  return buildRunPayload(run, items);
}

router.get("/payroll/runs", async (req, res): Promise<void> => {
  const weekStart = req.query.weekStart;
  if (!isMondayDate(weekStart)) {
    res.status(400).json({ error: "weekStart must be a Monday in YYYY-MM-DD format." });
    return;
  }
  res.json({ data: await findRun(weekStart) });
});

router.post("/payroll/runs", async (req, res): Promise<void> => {
  const weekStart = req.body?.weekStart;
  if (!isMondayDate(weekStart)) {
    res.status(400).json({ error: "weekStart must be a Monday in YYYY-MM-DD format." });
    return;
  }

  try {
    const created = await db.transaction(async (tx) => {
      // Serialize generation for a week so retries return the existing snapshot.
      await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtext(${weekStart}))`);
      const [existing] = await tx.select().from(directorPayrollRunsTable)
        .where(eq(directorPayrollRunsTable.weekStart, weekStart));
      if (existing) {
        const items = await tx.select().from(directorPayrollRunItemsTable)
          .where(eq(directorPayrollRunItemsTable.payrollRunId, existing.id))
          .orderBy(asc(directorPayrollRunItemsTable.shiftId));
        return { run: buildRunPayload(existing, items), created: false as const };
      }

      const approvedIds = await tx.select({ id: staffShiftsTable.id })
        .from(staffShiftsTable)
        .where(and(
          isNotNull(staffShiftsTable.clockOut),
          isNotNull(staffShiftsTable.approvedAt),
          gte(
            staffShiftsTable.clockIn,
            sql`(${weekStart}::date::timestamp AT TIME ZONE 'Australia/Sydney')`,
          ),
          lt(
            staffShiftsTable.clockIn,
            sql`((${weekStart}::date + 7)::timestamp AT TIME ZONE 'Australia/Sydney')`,
          ),
        ))
        .for("update");

      if (approvedIds.length === 0) {
        return { error: "No approved, completed timesheets exist for this week." } as const;
      }

      const shifts = await tx.select({
        id: staffShiftsTable.id,
        userId: staffShiftsTable.userId,
        clockIn: staffShiftsTable.clockIn,
        clockOut: staffShiftsTable.clockOut,
        unpaidBreakMins: staffShiftsTable.unpaidBreakMins,
        approvedAt: staffShiftsTable.approvedAt,
        approvedById: staffShiftsTable.approvedById,
        name: usersTable.name,
        position: staffProfilesTable.position,
        employmentStatus: staffProfilesTable.employmentStatus,
        hourlyRateCents: staffProfilesTable.hourlyRateCents,
      })
        .from(staffShiftsTable)
        .leftJoin(usersTable, eq(usersTable.id, staffShiftsTable.userId))
        .leftJoin(staffProfilesTable, eq(staffProfilesTable.userId, staffShiftsTable.userId))
        .where(and(
          isNotNull(staffShiftsTable.clockOut),
          isNotNull(staffShiftsTable.approvedAt),
          gte(
            staffShiftsTable.clockIn,
            sql`(${weekStart}::date::timestamp AT TIME ZONE 'Australia/Sydney')`,
          ),
          lt(
            staffShiftsTable.clockIn,
            sql`((${weekStart}::date + 7)::timestamp AT TIME ZONE 'Australia/Sydney')`,
          ),
        ))
        .orderBy(asc(staffShiftsTable.clockIn));

      const missingRateNames = [...new Set(shifts
        .filter((shift) => !shift.hourlyRateCents || shift.hourlyRateCents <= 0)
        .map((shift) => shift.name ?? "Unknown employee"))];
      if (missingRateNames.length > 0) {
        return {
          error: `Set a positive hourly rate in each staff profile before creating payroll: ${missingRateNames.join(", ")}.`,
        } as const;
      }

      const startDate = weekStart;
      const endDate = weekEndDate(weekStart);
      const rosterRows = await tx.select({
        id: staffRosterTable.id,
        userId: staffRosterTable.userId,
        date: staffRosterTable.date,
        startTime: staffRosterTable.startTime,
        endTime: staffRosterTable.endTime,
        name: usersTable.name,
        position: staffProfilesTable.position,
        employmentStatus: staffProfilesTable.employmentStatus,
        hourlyRateCents: staffProfilesTable.hourlyRateCents,
      })
        .from(staffRosterTable)
        .leftJoin(usersTable, eq(usersTable.id, staffRosterTable.userId))
        .leftJoin(staffProfilesTable, eq(staffProfilesTable.userId, staffRosterTable.userId))
        .where(and(
          gte(staffRosterTable.date, startDate),
          sql`${staffRosterTable.date} <= ${endDate}`,
        ))
        .orderBy(asc(staffRosterTable.date), asc(staffRosterTable.startTime));

      const rosterSnapshot: DirectorPayrollRosterSnapshot[] = rosterRows.map((roster) => {
        const scheduledMinutes = scheduledMinutesBetween(roster.startTime, roster.endTime);
        const hourlyRateCents = roster.hourlyRateCents && roster.hourlyRateCents > 0
          ? roster.hourlyRateCents
          : null;
        return {
          rosterShiftId: roster.id,
          userId: roster.userId,
          employeeName: roster.name ?? "Unknown employee",
          date: roster.date,
          startTime: roster.startTime,
          endTime: roster.endTime,
          scheduledMinutes,
          hourlyRateCents,
          estimatedPayCents: hourlyRateCents == null
            ? null
            : Math.round(scheduledMinutes * hourlyRateCents / 60),
        };
      });

      const employees = new Map<string, DirectorPayrollEmployeeSnapshot>();
      const employeeRow = (
        userId: string,
        name: string | null,
        position: string | null,
        employmentStatus: string | null,
        rateCents: number | null,
      ) => {
        let employee = employees.get(userId);
        if (!employee) {
          employee = {
            userId,
            employeeName: name ?? "Unknown employee",
            position: position ?? "Staff",
            employmentStatus: employmentStatus ?? "casual",
            hourlyRateCents: rateCents && rateCents > 0 ? rateCents : null,
            scheduledMinutes: 0,
            actualMinutes: 0,
            breakMinutes: 0,
            payableMinutes: 0,
            rosterEstimateCents: 0,
            actualPayCents: 0,
            shiftCount: 0,
          };
          employees.set(userId, employee);
        }
        return employee;
      };

      for (const roster of rosterRows) {
        const employee = employeeRow(
          roster.userId,
          roster.name,
          roster.position,
          roster.employmentStatus,
          roster.hourlyRateCents,
        );
        const scheduledMinutes = scheduledMinutesBetween(roster.startTime, roster.endTime);
        employee.scheduledMinutes += scheduledMinutes;
        if (employee.hourlyRateCents == null) {
          employee.rosterEstimateCents = null;
        } else if (employee.rosterEstimateCents != null) {
          employee.rosterEstimateCents += Math.round(scheduledMinutes * employee.hourlyRateCents / 60);
        }
      }

      const shiftSnapshots: DirectorPayrollShiftSnapshot[] = shifts.map((shift) => {
        const clockOut = shift.clockOut!;
        const actualMinutes = minutesBetween(shift.clockIn, clockOut);
        const breakMinutes = Math.max(0, shift.unpaidBreakMins ?? 0);
        const payableMinutes = Math.max(0, actualMinutes - breakMinutes);
        const rateCents = shift.hourlyRateCents!;
        const payCents = Math.round(payableMinutes * rateCents / 60);
        const employee = employeeRow(
          shift.userId,
          shift.name,
          shift.position,
          shift.employmentStatus,
          rateCents,
        );
        employee.actualMinutes += actualMinutes;
        employee.breakMinutes += breakMinutes;
        employee.payableMinutes += payableMinutes;
        employee.actualPayCents += payCents;
        employee.shiftCount += 1;
        return {
          shiftId: shift.id,
          userId: shift.userId,
          employeeName: shift.name ?? "Unknown employee",
          position: shift.position ?? "Staff",
          employmentStatus: shift.employmentStatus ?? "casual",
          hourlyRateCents: rateCents,
          clockIn: shift.clockIn.toISOString(),
          clockOut: clockOut.toISOString(),
          actualMinutes,
          breakMinutes,
          payableMinutes,
          payCents,
          approvedAt: shift.approvedAt!.toISOString(),
          approvedById: shift.approvedById,
        };
      });

      const employeeSnapshot = [...employees.values()].sort((a, b) => a.employeeName.localeCompare(b.employeeName));
      const rosterEstimatedCents = rosterSnapshot.reduce((total, row) => total + (row.estimatedPayCents ?? 0), 0);
      const actualPayableCents = shiftSnapshots.reduce((total, shift) => total + shift.payCents, 0);
      const runId = randomUUID();
      const [run] = await tx.insert(directorPayrollRunsTable).values({
        id: runId,
        weekStart,
        weekEnd: endDate,
        status: "draft",
        rosterEstimatedCents,
        actualPayableCents,
        approvedShiftCount: shiftSnapshots.length,
        rosterSnapshot,
        employeeSnapshot,
        createdById: req.user!.id,
      }).returning();

      await tx.insert(directorPayrollRunItemsTable).values(shiftSnapshots.map((snapshot) => ({
        id: randomUUID(),
        payrollRunId: runId,
        shiftId: snapshot.shiftId,
        userId: snapshot.userId,
        shiftSnapshot: snapshot,
      })));

      return {
        run: buildRunPayload(run!, shiftSnapshots.map((snapshot) => ({
          id: snapshot.shiftId,
          payrollRunId: runId,
          shiftId: snapshot.shiftId,
          userId: snapshot.userId,
          shiftSnapshot: snapshot,
        }))),
        created: true as const,
      };
    }, { isolationLevel: "repeatable read" });

    if ("error" in created) {
      res.status(409).json({ error: created.error });
      return;
    }
    res.status(created.created ? 201 : 200).json({ data: created.run, created: created.created });
  } catch (error) {
    if ((error as { code?: string })?.code === "23505") {
      res.status(409).json({ error: "A timesheet is already included in a payroll run." });
      return;
    }
    if ((error as { code?: string })?.code === "40001") {
      res.status(409).json({ error: "Workforce records changed during payroll preparation. Review the week and try again." });
      return;
    }
    throw error;
  }
});

router.post("/payroll/runs/:id/finalize", async (req, res): Promise<void> => {
  const id = String(req.params.id);
  const finalized = await db.transaction(async (tx) => {
    const [run] = await tx.select().from(directorPayrollRunsTable)
      .where(eq(directorPayrollRunsTable.id, id))
      .for("update");
    if (!run) return { error: "Payroll run not found.", status: 404 as const };
    if (run.status !== "draft") return { error: "This payroll run has already been finalized.", status: 409 as const };

    const now = new Date();
    const [updated] = await tx.update(directorPayrollRunsTable).set({
      status: "finalized",
      reviewedById: req.user!.id,
      reviewedAt: now,
      finalizedById: req.user!.id,
      finalizedAt: now,
    }).where(and(
      eq(directorPayrollRunsTable.id, id),
      eq(directorPayrollRunsTable.status, "draft"),
    )).returning();

    if (!updated) return { error: "This payroll run has already been finalized.", status: 409 as const };

    await tx.insert(auditLogsTable).values({
      id: randomUUID(),
      actorUserId: req.user!.id,
      actorName: req.user!.name ?? null,
      actorRole: req.user!.role,
      entityType: "director_payroll_run",
      entityId: id,
      action: "finalized",
      beforeJson: JSON.stringify({ status: run.status }),
      afterJson: JSON.stringify({
        status: updated.status,
        weekStart: updated.weekStart,
        weekEnd: updated.weekEnd,
        rosterEstimatedCents: updated.rosterEstimatedCents,
        actualPayableCents: updated.actualPayableCents,
        approvedShiftCount: updated.approvedShiftCount,
      }),
      metadataJson: JSON.stringify({ reviewedById: req.user!.id }),
    });

    return { run: updated };
  });

  if ("error" in finalized) {
    res.status(finalized.status ?? 409).json({ error: finalized.error });
    return;
  }
  const data = await findRun(finalized.run.weekStart);
  res.json({ data });
});

export default router;
