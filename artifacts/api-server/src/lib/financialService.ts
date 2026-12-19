/**
 * Authoritative Financial Calculation & Reporting Service
 * =======================================================
 * Single source of truth for all Butterfield Cookies financial numbers across:
 *   - Director Home dashboard (/director/stats, /director/stats/revenue)
 *   - Unified Finance workspace (/director/finance/*)
 *   - Reports & Analytics (/director/reports/*)
 *   - POS & Shop Display analytics (/director/pos/summary, /pos/summary, /shop-display/analytics)
 *   - Wholesale Receivables (delegates to buildWholesaleAccountStatement)
 *   - Excel & CSV Exports (/director/reports/export, /director/finance/export/csv)
 *
 * AUTHORITATIVE CALCULATION RULES:
 * 1. Timezone: All calendar date ranges (YYYY-MM-DD) are resolved in Australia/Sydney
 *    using DST-aware UTC bounds [00:00:00.000 Sydney, 23:59:59.999 Sydney].
 * 2. Active Orders: Orders with status IN ('cancelled', 'refunded', 'voided') are
 *    ALWAYS excluded from revenue, order counts, item sales, and tender breakdowns.
 * 3. Channels & Collected Revenue:
 *    - Retail App: `orders` where source IS NULL OR source != 'pos' (by created_at).
 *    - POS: `orders` where source = 'pos' (by created_at).
 *    - Wholesale Paid: `wholesale_orders` where is_paid = true AND status NOT IN
 *      ('cancelled', 'refunded', 'voided'), attributed to COALESCE(paid_at, created_at)
 *      so collected cash lands in the period payment was received.
 *    - Wholesale Invoiced: `wholesale_orders` where status NOT IN ('cancelled','refunded','voided')
 *      by created_at — reported separately so unpaid invoices are never double-counted as cash.
 *    - Total Collected Revenue = Retail App + POS + Wholesale Paid.
 * 4. GST: Australian GST is 10% inclusive.
 *    gstCents = Math.round(grossCents - grossCents / 1.1)
 *    netRevenueExGstCents = grossCents - gstCents.
 * 5. Tender Breakdown (Zero Split-Payment Duplication):
 *    - Every active retail/POS order is allocated via `allocatePaymentBreakdown` so
 *      eftposCents + cashCents + otherCents === order.totalCents (even for legacy
 *      over-allocated split_payments payloads).
 *    - Split transactions are counted in `splitTransactionCount` / `splitTotalCents`
 *      as informational metadata ONLY and are NOT added on top of eftpos + cash + other.
 *    - Wholesale Paid orders are attributed to the `wholesale` tender bucket so
 *      eftpos + cash + other + wholesale === totalCollectedRevenueCents.
 * 6. Item-Level Revenue Reconciliation:
 *    - Line gross prefers server-enriched `lineCents ?? totalCents ?? totalPriceCents`,
 *      falling back to `(unitPriceCents ?? priceCents ?? price ?? 0) * quantity`.
 *    - Reconciles explicitly against order revenue via discounts, surcharges, tips,
 *      and any residual rounding/delivery adjustment.
 * 7. Refunds:
 *    - Captures POS refund events (`pos_order_refunds` where is_void = false, covering
 *      partial and full POS refunds), full non-POS/untracked order refunds (`orders`
 *      status = 'refunded' without a matching `pos_order_refunds` row so there is no
 *      double counting), and wholesale refunds (`wholesale_orders.refunded_cents > 0`).
 * 8. Wholesale Receivables:
 *    - Computed per account using `buildWholesaleAccountStatement` so Finance totals
 *      and ageing buckets match Wholesale Account Statements to the cent.
 * 9. Payroll & Operating Costs:
 *    - Finalised Payroll Runs (`payroll_runs.status = 'finalised'`) using snapshotted
 *      `payroll_run_items` (`is_active = true`, `shift_date` in [from, to]).
 *    - Reviewed/Draft Payroll Runs shown separately as pending finalisation.
 *    - Approved Unbatched Shifts (`staff_shifts.approved_at IS NOT NULL`, `clock_out IS NOT NULL`,
 *      not in any active `payroll_run_items`) surfaced separately so approved labour is visible.
 *    - Expenses / Wastage: `staff_wastage.estimated_cost_cents` within [from, to].
 */

import {
  db,
  ordersTable,
  wholesaleOrdersTable,
  wholesaleAccountsTable,
  posOrderRefundsTable,
  payrollRunsTable,
  payrollRunItemsTable,
  staffShiftsTable,
  staffProfilesTable,
  staffWastageTable,
  usersTable,
  discountCodesTable,
} from '@workspace/db';
import { and, desc, eq, gte, inArray, isNotNull, lte, ne, or, sql } from 'drizzle-orm';
import { allocatePaymentBreakdown, ensureRegisterSchemaReady, normalizeSplitPayments } from './registers.js';
import { buildWholesaleAccountStatement } from './wholesaleAccountStatement.js';
import { ensureWorkforceSchemaReady } from './ensureWorkforceSchemaReady.js';
import { formatInvoiceNumber } from './formatInvoiceNumber.js';

export const EXCLUDED_ORDER_STATUSES = ['cancelled', 'refunded', 'voided'] as const;
const EXCLUDED_STATUS_SET = new Set<string>(EXCLUDED_ORDER_STATUSES);

export type FinanceChannel = 'all' | 'app' | 'pos' | 'wholesale';
export type CanonicalTender = 'eftpos' | 'cash' | 'other' | 'wholesale';

export const FINANCIAL_CALCULATION_RULES = [
  'Date ranges use Australia/Sydney calendar days (DST-aware AEST/AEDT).',
  'Cancelled, refunded, and voided orders are excluded from sales revenue and tender totals.',
  'Total Collected Revenue = Retail App + POS + Paid Wholesale Invoices (by paid date).',
  'Split payments are allocated to their underlying tenders (EFTPOS, Cash, Other) capped at order total so revenue is never duplicated.',
  'Australian GST is calculated as 10% inclusive (net = gross / 1.1).',
  'Wholesale receivables and ageing buckets use the same due-date logic as Wholesale Account Statements.',
  'Labour costs separate Finalised Payroll Runs from Pending Runs and Approved Unbatched Shifts.',
] as const;

// ── Sydney DST-Aware Date Utilities ──────────────────────────────────────────

export function getSydneyTodayYmd(now: Date = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Australia/Sydney',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(now);
}

export function addSydneyCalendarDays(ymd: string, days: number): string {
  const [y, m, d] = ymd.split('-').map(Number);
  const dt = new Date(Date.UTC(y!, m! - 1, d! + days));
  return [
    dt.getUTCFullYear(),
    String(dt.getUTCMonth() + 1).padStart(2, '0'),
    String(dt.getUTCDate()).padStart(2, '0'),
  ].join('-');
}

/**
 * Returns the exact UTC Date for a Sydney wall-clock date boundary (DST-aware).
 * - endOfDay=false → 00:00:00.000 Australia/Sydney
 * - endOfDay=true  → 23:59:59.999 Australia/Sydney
 */
export function sydneyYmdBoundaryToUtc(ymd: string, endOfDay: boolean): Date {
  const [y, m, d] = ymd.split('-').map(Number);
  if (endOfDay) {
    // Next day's Sydney midnight minus 1ms so 23h/25h DST transition days are exact
    const nextDayYmd = addSydneyCalendarDays(ymd, 1);
    return new Date(sydneyYmdBoundaryToUtc(nextDayYmd, false).getTime() - 1);
  }
  // Probe at 13:30 UTC on the previous calendar day (23:30 AEST / 00:30 AEDT) so we always
  // measure the Sydney UTC offset at local midnight, before any 02:00/03:00 DST transition.
  const probe = new Date(Date.UTC(y!, m! - 1, d! - 1, 13, 30, 0));
  const parts = new Intl.DateTimeFormat('en-AU', {
    timeZone: 'Australia/Sydney',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  }).formatToParts(probe);
  const get = (type: string) => {
    const val = parseInt(parts.find((p) => p.type === type)?.value ?? '0', 10);
    return type === 'hour' ? val % 24 : val;
  };
  const sydLocalMs = Date.UTC(get('year'), get('month') - 1, get('day'), get('hour'), get('minute'), get('second'));
  const offsetMs = sydLocalMs - probe.getTime();
  return new Date(Date.UTC(y!, m! - 1, d!, 0, 0, 0, 0) - offsetMs);
}

export function parseSydneyDateRange(params: { from?: string; to?: string }, now: Date = new Date()): {
  from: string;
  to: string;
  startUtc: Date;
  endUtc: Date;
  dayCount: number;
} {
  const today = getSydneyTodayYmd(now);
  const YMD = /^\d{4}-\d{2}-\d{2}$/;
  const rawFrom = typeof params.from === 'string' && YMD.test(params.from.trim()) ? params.from.trim() : today;
  const rawTo = typeof params.to === 'string' && YMD.test(params.to.trim()) ? params.to.trim() : today;
  const from = rawFrom <= rawTo ? rawFrom : rawTo;
  const to = rawFrom <= rawTo ? rawTo : rawFrom;

  const startUtc = sydneyYmdBoundaryToUtc(from, false);
  const endUtc = sydneyYmdBoundaryToUtc(to, true);
  const [fy, fm, fd] = from.split('-').map(Number);
  const [ty, tm, td] = to.split('-').map(Number);
  const dayCount = Math.max(
    1,
    Math.round((Date.UTC(ty!, tm! - 1, td!) - Date.UTC(fy!, fm! - 1, fd!)) / 86_400_000) + 1,
  );

  return { from, to, startUtc, endUtc, dayCount };
}

export function getPreviousSydneyDateRange(from: string, to: string): {
  from: string;
  to: string;
  startUtc: Date;
  endUtc: Date;
  dayCount: number;
} {
  const [fy, fm, fd] = from.split('-').map(Number);
  const [ty, tm, td] = to.split('-').map(Number);
  const dayCount = Math.max(
    1,
    Math.round((Date.UTC(ty!, tm! - 1, td!) - Date.UTC(fy!, fm! - 1, fd!)) / 86_400_000) + 1,
  );
  const prevTo = addSydneyCalendarDays(from, -1);
  const prevFrom = addSydneyCalendarDays(prevTo, -(dayCount - 1));
  return {
    from: prevFrom,
    to: prevTo,
    startUtc: sydneyYmdBoundaryToUtc(prevFrom, false),
    endUtc: sydneyYmdBoundaryToUtc(prevTo, true),
    dayCount,
  };
}

// ── Pure Authoritative Calculation Helpers ───────────────────────────────────

export function isActiveOrderStatus(status: string | null | undefined): boolean {
  return !EXCLUDED_STATUS_SET.has(String(status ?? '').toLowerCase());
}

export function calculateGstBreakdown(grossCents: number): {
  grossCents: number;
  gstCents: number;
  netRevenueExGstCents: number;
} {
  const safeGross = Math.round(Number(grossCents) || 0);
  const gstCents = Math.round(safeGross - safeGross / 1.1);
  return {
    grossCents: safeGross,
    gstCents,
    netRevenueExGstCents: safeGross - gstCents,
  };
}

export function normalizePaymentMethodLabel(rawMethod: string | null | undefined): 'eftpos' | 'cash' | 'other' {
  const m = String(rawMethod ?? '').trim().toLowerCase();
  if (m === 'cash') return 'cash';
  if (m === 'other' || m === 'loyalty' || m === 'voucher' || m === 'gift_card') return 'other';
  // card, eftpos, credit_card, stripe, apple_pay, google_pay, linkly, empty default -> eftpos/card
  return 'eftpos';
}

export interface TenderAllocatableOrder {
  totalCents: number;
  status?: string | null;
  paymentMethod?: string | null;
  paymentMethodType?: string | null;
  splitPayments?: unknown;
}

export interface TenderBreakdownResult {
  eftposCents: number;
  cashCents: number;
  otherCents: number;
  wholesaleCents: number;
  totalCents: number;
  eftposOrderCount: number;
  cashOrderCount: number;
  otherOrderCount: number;
  wholesaleOrderCount: number;
  splitTransactionCount: number;
  splitTotalCents: number;
  breakdown: Array<{
    method: CanonicalTender;
    label: string;
    orderCount: number;
    revenueCents: number;
    sharePct: number;
  }>;
}

/**
 * Allocates retail/POS orders and paid wholesale orders into canonical tenders
 * without EVER duplicating revenue on split payments.
 *
 * Invariant: eftposCents + cashCents + otherCents + wholesaleCents === totalCents.
 */
export function computeTenderBreakdown(
  retailAndPosOrders: TenderAllocatableOrder[],
  wholesalePaidOrders: Array<{ totalCents: number; status?: string | null }> = [],
): TenderBreakdownResult {
  let eftposCents = 0;
  let cashCents = 0;
  let otherCents = 0;
  let eftposOrderCount = 0;
  let cashOrderCount = 0;
  let otherOrderCount = 0;
  let splitTransactionCount = 0;
  let splitTotalCents = 0;

  for (const order of retailAndPosOrders) {
    if (order.status !== undefined && !isActiveOrderStatus(order.status)) continue;
    const total = Math.max(0, Math.round(Number(order.totalCents ?? 0)));
    const splits = normalizeSplitPayments(order.splitPayments);
    const isSplit = splits.length > 1 || String(order.paymentMethod ?? '').toLowerCase() === 'split';
    const rawMethod = order.paymentMethod || order.paymentMethodType || null;
    const normalizedFallback = normalizePaymentMethodLabel(rawMethod);
    const alloc = allocatePaymentBreakdown(total, normalizedFallback, order.splitPayments);

    eftposCents += alloc.card;
    cashCents += alloc.cash;
    otherCents += alloc.other;

    if (alloc.card > 0) eftposOrderCount += 1;
    if (alloc.cash > 0) cashOrderCount += 1;
    if (alloc.other > 0) otherOrderCount += 1;

    if (isSplit) {
      splitTransactionCount += 1;
      splitTotalCents += total;
    }
  }

  let wholesaleCents = 0;
  let wholesaleOrderCount = 0;
  for (const ws of wholesalePaidOrders) {
    if (ws.status !== undefined && !isActiveOrderStatus(ws.status)) continue;
    wholesaleCents += Math.max(0, Math.round(Number(ws.totalCents ?? 0)));
    wholesaleOrderCount += 1;
  }

  const totalCents = eftposCents + cashCents + otherCents + wholesaleCents;
  const pct = (val: number) => (totalCents > 0 ? Math.round((val / totalCents) * 1000) / 10 : 0);

  const breakdown: TenderBreakdownResult['breakdown'] = (
    [
      { method: 'eftpos' as CanonicalTender, label: 'EFTPOS / Card', orderCount: eftposOrderCount, revenueCents: eftposCents, sharePct: pct(eftposCents) },
      { method: 'cash' as CanonicalTender, label: 'Cash', orderCount: cashOrderCount, revenueCents: cashCents, sharePct: pct(cashCents) },
      { method: 'wholesale' as CanonicalTender, label: 'Wholesale Invoices', orderCount: wholesaleOrderCount, revenueCents: wholesaleCents, sharePct: pct(wholesaleCents) },
      { method: 'other' as CanonicalTender, label: 'Other', orderCount: otherOrderCount, revenueCents: otherCents, sharePct: pct(otherCents) },
    ] satisfies TenderBreakdownResult['breakdown']
  )
    .filter((row) => row.revenueCents > 0 || row.orderCount > 0)
    .sort((a, b) => b.revenueCents - a.revenueCents);

  return {
    eftposCents,
    cashCents,
    otherCents,
    wholesaleCents,
    totalCents,
    eftposOrderCount,
    cashOrderCount,
    otherOrderCount,
    wholesaleOrderCount,
    splitTransactionCount,
    splitTotalCents,
    breakdown,
  };
}

/**
 * Extracts authoritative line total in cents from an order item JSON object.
 * Prefers server-computed line totals (`lineCents`, `totalCents`, `totalPriceCents`)
 * which already account for quantity and option price deltas, falling back to
 * unit price × quantity for legacy payloads.
 */
export function extractItemLineCents(item: any): {
  name: string;
  quantity: number;
  lineCents: number;
  addons: string[];
} {
  const rawName =
    (typeof item?.name === 'string' && item.name.trim()) ||
    (typeof item?.productName === 'string' && item.productName.trim()) ||
    (typeof item?.title === 'string' && item.title.trim()) ||
    'Unknown Item';
  const name = rawName.replace(/\s+/g, ' ').trim();
  const quantity = Math.max(1, Math.floor(Number(item?.quantity ?? item?.qty ?? 1) || 1));

  const explicitLine = Number(item?.lineCents ?? item?.totalCents ?? item?.totalPriceCents ?? 0);
  const unitPrice = Number(item?.unitPriceCents ?? item?.priceCents ?? item?.price ?? 0);
  const lineCents =
    Number.isFinite(explicitLine) && explicitLine > 0
      ? Math.round(explicitLine)
      : Math.max(0, Math.round((Number.isFinite(unitPrice) ? unitPrice : 0) * quantity));

  const addons: string[] = [];
  if (Array.isArray(item?.options)) {
    for (const opt of item.options) {
      const oName = String(opt?.optionName ?? opt?.name ?? '').trim();
      if (oName && !addons.includes(oName)) addons.push(oName);
    }
  }

  return { name, quantity, lineCents, addons };
}

export interface ReconciledItemSalesResult {
  items: Array<{ name: string; units: number; revenueCents: number; addons: string[] }>;
  totalUnits: number;
  grossItemSubtotalCents: number;
  totalDiscountCents: number;
  totalSurchargeCents: number;
  totalTipCents: number;
  orderRevenueCents: number;
  /**
   * Residual difference between order total and (grossItemSubtotal - discounts + surcharges + tips),
   * typically representing delivery fees, bundle overrides, or historical rounding.
   */
  feesAndAdjustmentsCents: number;
}

export function aggregateReconciledItemSales(
  orders: Array<{
    status?: string | null;
    totalCents: number;
    discountCents?: number | null;
    surchargeCents?: number | null;
    tipCents?: number | null;
    items: unknown;
  }>,
): ReconciledItemSalesResult {
  const itemMap = new Map<string, { name: string; units: number; revenueCents: number; addons: string[] }>();
  let totalUnits = 0;
  let grossItemSubtotalCents = 0;
  let totalDiscountCents = 0;
  let totalSurchargeCents = 0;
  let totalTipCents = 0;
  let orderRevenueCents = 0;

  for (const order of orders) {
    if (order.status !== undefined && !isActiveOrderStatus(order.status)) continue;
    orderRevenueCents += Math.max(0, Math.round(Number(order.totalCents ?? 0)));
    totalDiscountCents += Math.max(0, Math.round(Number(order.discountCents ?? 0)));
    totalSurchargeCents += Math.max(0, Math.round(Number(order.surchargeCents ?? 0)));
    totalTipCents += Math.max(0, Math.round(Number(order.tipCents ?? 0)));

    const rawItems = Array.isArray(order.items)
      ? order.items
      : typeof order.items === 'string'
        ? (() => { try { return JSON.parse(order.items); } catch { return []; } })()
        : [];

    if (!Array.isArray(rawItems)) continue;
    for (const rawItem of rawItems) {
      const { name, quantity, lineCents, addons } = extractItemLineCents(rawItem);
      totalUnits += quantity;
      grossItemSubtotalCents += lineCents;

      const existing = itemMap.get(name);
      if (existing) {
        existing.units += quantity;
        existing.revenueCents += lineCents;
        for (const a of addons) {
          if (!existing.addons.includes(a)) existing.addons.push(a);
        }
      } else {
        itemMap.set(name, { name, units: quantity, revenueCents: lineCents, addons: [...addons] });
      }
    }
  }

  const items = Array.from(itemMap.values()).sort(
    (a, b) => b.revenueCents - a.revenueCents || b.units - a.units || a.name.localeCompare(b.name),
  );

  const feesAndAdjustmentsCents =
    orderRevenueCents - (grossItemSubtotalCents - totalDiscountCents + totalSurchargeCents + totalTipCents);

  return {
    items,
    totalUnits,
    grossItemSubtotalCents,
    totalDiscountCents,
    totalSurchargeCents,
    totalTipCents,
    orderRevenueCents,
    feesAndAdjustmentsCents,
  };
}

export interface OperatingSummary {
  grossRevenueCents: number;
  gstCents: number;
  netRevenueExGstCents: number;
  totalRefundsCents: number;
  finalisedPayrollCostCents: number;
  approvedUnbatchedPayrollCents: number;
  wastageCostCents: number;
  totalTrackedCostsCents: number;
  estimatedOperatingSurplusCents: number;
}

export function computeOperatingSummary(params: {
  grossRevenueCents: number;
  totalRefundsCents: number;
  finalisedPayrollCostCents: number;
  approvedUnbatchedPayrollCents: number;
  wastageCostCents: number;
}): OperatingSummary {
  const { gstCents, netRevenueExGstCents } = calculateGstBreakdown(params.grossRevenueCents);
  const totalTrackedCostsCents =
    Math.max(0, Math.round(params.finalisedPayrollCostCents)) +
    Math.max(0, Math.round(params.wastageCostCents));
  return {
    grossRevenueCents: Math.round(params.grossRevenueCents),
    gstCents,
    netRevenueExGstCents,
    totalRefundsCents: Math.max(0, Math.round(params.totalRefundsCents)),
    finalisedPayrollCostCents: Math.max(0, Math.round(params.finalisedPayrollCostCents)),
    approvedUnbatchedPayrollCents: Math.max(0, Math.round(params.approvedUnbatchedPayrollCents)),
    wastageCostCents: Math.max(0, Math.round(params.wastageCostCents)),
    totalTrackedCostsCents,
    estimatedOperatingSurplusCents: netRevenueExGstCents - totalTrackedCostsCents,
  };
}

// ── Database-Backed Financial Query Functions ────────────────────────────────

export interface FinancialOverviewParams {
  from?: string;
  to?: string;
  storeId?: string | null;
  channel?: FinanceChannel;
}

export async function getWholesaleReceivablesSummary(now: Date = new Date()) {
  const [accounts, orders] = await Promise.all([
    db.select().from(wholesaleAccountsTable),
    db
      .select()
      .from(wholesaleOrdersTable)
      .where(
        and(
          eq(wholesaleOrdersTable.isPaid, false),
          sql`${wholesaleOrdersTable.status} NOT IN ('cancelled','canceled','refunded','void','voided')`,
        ),
      ),
  ]);

  const ordersByAccount = new Map<string, typeof orders>();
  for (const order of orders) {
    const list = ordersByAccount.get(order.accountId) ?? [];
    list.push(order);
    ordersByAccount.set(order.accountId, list);
  }

  let totalOutstandingCents = 0;
  let currentCents = 0;
  let overdueCents = 0;
  let days1To30Cents = 0;
  let days31To60Cents = 0;
  let days61To90Cents = 0;
  let daysOver90Cents = 0;
  let undatedCents = 0;
  let unpaidInvoiceCount = 0;
  let overdueInvoiceCount = 0;
  const accountSummaries: Array<{
    accountId: string;
    companyName: string;
    paymentTerms: string | null;
    outstandingCents: number;
    overdueCents: number;
    unpaidInvoiceCount: number;
    overdueInvoiceCount: number;
  }> = [];

  for (const account of accounts) {
    const acctOrders = ordersByAccount.get(account.id) ?? [];
    if (acctOrders.length === 0) continue;
    try {
      const statement = buildWholesaleAccountStatement(account, acctOrders, now);
      if (statement.totals.outstandingCents <= 0 && statement.invoices.length === 0) continue;
      totalOutstandingCents += statement.totals.outstandingCents;
      currentCents += statement.totals.currentCents;
      overdueCents += statement.totals.overdueCents;
      days1To30Cents += statement.totals.days1To30Cents;
      days31To60Cents += statement.totals.days31To60Cents;
      days61To90Cents += statement.totals.days61To90Cents;
      daysOver90Cents += statement.totals.daysOver90Cents;
      undatedCents += statement.totals.undatedCents;
      unpaidInvoiceCount += statement.invoices.length;
      const acctOverdueCount = statement.invoices.filter((inv) => (inv.daysOverdue ?? 0) > 0).length;
      overdueInvoiceCount += acctOverdueCount;
      accountSummaries.push({
        accountId: account.id,
        companyName: account.companyName,
        paymentTerms: account.paymentTerms,
        outstandingCents: statement.totals.outstandingCents,
        overdueCents: statement.totals.overdueCents,
        unpaidInvoiceCount: statement.invoices.length,
        overdueInvoiceCount: acctOverdueCount,
      });
    } catch {
      // Skip malformed legacy rows rather than crashing the entire dashboard;
      // individual statement endpoint surfaces the specific validation error.
    }
  }

  accountSummaries.sort((a, b) => b.overdueCents - a.overdueCents || b.outstandingCents - a.outstandingCents);

  return {
    totalOutstandingCents,
    currentCents,
    overdueCents,
    days1To30Cents,
    days31To60Cents,
    days61To90Cents,
    daysOver90Cents,
    undatedCents,
    unpaidInvoiceCount,
    overdueInvoiceCount,
    accountsWithBalanceCount: accountSummaries.length,
    topAccounts: accountSummaries.slice(0, 15),
  };
}

export async function getPayrollCostSummary(params: {
  from: string;
  to: string;
  startUtc: Date;
  endUtc: Date;
  storeId?: string | null;
}) {
  await ensureWorkforceSchemaReady();
  const { from, to, startUtc, endUtc, storeId } = params;

  const runConditions = [
    ne(payrollRunsTable.status, 'voided'),
    lte(payrollRunsTable.periodStart, to),
    gte(payrollRunsTable.periodEnd, from),
  ];
  if (storeId) runConditions.push(eq(payrollRunsTable.storeId, storeId));

  const itemConditions = [
    eq(payrollRunItemsTable.isActive, true),
    gte(payrollRunItemsTable.shiftDate, from),
    lte(payrollRunItemsTable.shiftDate, to),
  ];
  if (storeId) itemConditions.push(eq(payrollRunItemsTable.storeId, storeId));

  const shiftConditions = [
    isNotNull(staffShiftsTable.approvedAt),
    isNotNull(staffShiftsTable.clockOut),
    gte(staffShiftsTable.clockIn, startUtc),
    lte(staffShiftsTable.clockIn, endUtc),
  ];
  if (storeId) shiftConditions.push(eq(staffShiftsTable.storeId, storeId));

  const [runs, items, approvedShifts] = await Promise.all([
    db
      .select()
      .from(payrollRunsTable)
      .where(and(...runConditions))
      .orderBy(desc(payrollRunsTable.periodEnd)),
    db
      .select({
        payrollRunId: payrollRunItemsTable.payrollRunId,
        shiftId: payrollRunItemsTable.shiftId,
        paidMinutes: payrollRunItemsTable.paidMinutes,
        grossPayCents: payrollRunItemsTable.grossPayCents,
        superCents: payrollRunItemsTable.superCents,
        taxEstCents: payrollRunItemsTable.taxEstCents,
        netEstCents: payrollRunItemsTable.netEstCents,
        runStatus: payrollRunsTable.status,
      })
      .from(payrollRunItemsTable)
      .innerJoin(payrollRunsTable, eq(payrollRunItemsTable.payrollRunId, payrollRunsTable.id))
      .where(and(...itemConditions, ne(payrollRunsTable.status, 'voided'))),
    db
      .select({
        id: staffShiftsTable.id,
        userId: staffShiftsTable.userId,
        clockIn: staffShiftsTable.clockIn,
        clockOut: staffShiftsTable.clockOut,
        unpaidBreakMins: staffShiftsTable.unpaidBreakMins,
        approvedHourlyRateCents: staffShiftsTable.approvedHourlyRateCents,
        profileHourlyRateCents: staffProfilesTable.hourlyRateCents,
      })
      .from(staffShiftsTable)
      .leftJoin(staffProfilesTable, eq(staffShiftsTable.userId, staffProfilesTable.userId))
      .where(and(...shiftConditions)),
  ]);

  let finalisedGrossCents = 0;
  let finalisedSuperCents = 0;
  let finalisedTaxEstCents = 0;
  let finalisedNetEstCents = 0;
  let finalisedMinutes = 0;
  let finalisedShiftCount = 0;

  let pendingGrossCents = 0;
  let pendingSuperCents = 0;
  let pendingMinutes = 0;
  let pendingShiftCount = 0;

  const batchedShiftIds = new Set<string>();
  for (const item of items) {
    batchedShiftIds.add(item.shiftId);
    if (item.runStatus === 'finalised') {
      finalisedGrossCents += Number(item.grossPayCents ?? 0);
      finalisedSuperCents += Number(item.superCents ?? 0);
      finalisedTaxEstCents += Number(item.taxEstCents ?? 0);
      finalisedNetEstCents += Number(item.netEstCents ?? 0);
      finalisedMinutes += Number(item.paidMinutes ?? 0);
      finalisedShiftCount += 1;
    } else {
      pendingGrossCents += Number(item.grossPayCents ?? 0);
      pendingSuperCents += Number(item.superCents ?? 0);
      pendingMinutes += Number(item.paidMinutes ?? 0);
      pendingShiftCount += 1;
    }
  }

  let approvedUnbatchedGrossCents = 0;
  let approvedUnbatchedMinutes = 0;
  let approvedUnbatchedShiftCount = 0;

  for (const shift of approvedShifts) {
    if (batchedShiftIds.has(shift.id)) continue;
    if (!shift.clockOut) continue;
    const totalMins = Math.max(
      0,
      Math.floor((new Date(shift.clockOut).getTime() - new Date(shift.clockIn).getTime()) / 60_000),
    );
    const paidMins = Math.max(0, totalMins - (shift.unpaidBreakMins ?? 0));
    const rateCents = Number(shift.approvedHourlyRateCents ?? shift.profileHourlyRateCents ?? 0);
    approvedUnbatchedGrossCents += Math.round((paidMins / 60) * rateCents);
    approvedUnbatchedMinutes += paidMins;
    approvedUnbatchedShiftCount += 1;
  }

  const finalisedTotalCostCents = finalisedGrossCents + finalisedSuperCents;
  const pendingRunCostCents = pendingGrossCents + pendingSuperCents;
  const finalisedRunCount = runs.filter((r) => r.status === 'finalised').length;
  const pendingRunCount = runs.filter((r) => r.status !== 'finalised').length;

  return {
    finalisedGrossCents,
    finalisedSuperCents,
    finalisedTaxEstCents,
    finalisedNetEstCents,
    finalisedTotalCostCents,
    finalisedHours: Math.round((finalisedMinutes / 60) * 100) / 100,
    finalisedShiftCount,
    finalisedRunCount,
    pendingRunCostCents,
    pendingHours: Math.round((pendingMinutes / 60) * 100) / 100,
    pendingShiftCount,
    pendingRunCount,
    approvedUnbatchedCostCents: approvedUnbatchedGrossCents,
    approvedUnbatchedHours: Math.round((approvedUnbatchedMinutes / 60) * 100) / 100,
    approvedUnbatchedShiftCount,
    totalRecordedLabourCents: finalisedTotalCostCents + pendingRunCostCents + approvedUnbatchedGrossCents,
    runs: runs.slice(0, 12).map((r) => ({
      id: r.id,
      periodStart: r.periodStart,
      periodEnd: r.periodEnd,
      status: r.status,
      actualHours: Number(r.actualHours ?? 0),
      totalGrossCents: Number(r.totalGrossCents ?? 0),
      totalSuperCents: Number(r.totalSuperCents ?? 0),
      totalLabourCostCents: Number(r.totalGrossCents ?? 0) + Number(r.totalSuperCents ?? 0),
      staffCount: Number(r.staffCount ?? 0),
      shiftCount: Number(r.shiftCount ?? 0),
      finalisedAt: r.finalisedAt ? r.finalisedAt.toISOString() : null,
    })),
  };
}

export async function getWastageExpensesSummary(params: { startUtc: Date; endUtc: Date; maxEntries?: number }) {
  const { startUtc, endUtc, maxEntries = 25 } = params;
  const rows = await db
    .select({
      id: staffWastageTable.id,
      productName: staffWastageTable.productName,
      quantity: staffWastageTable.quantity,
      unit: staffWastageTable.unit,
      reason: staffWastageTable.reason,
      estimatedCostCents: staffWastageTable.estimatedCostCents,
      notes: staffWastageTable.notes,
      createdAt: staffWastageTable.createdAt,
      staffName: usersTable.name,
    })
    .from(staffWastageTable)
    .leftJoin(usersTable, eq(staffWastageTable.userId, usersTable.id))
    .where(and(gte(staffWastageTable.createdAt, startUtc), lte(staffWastageTable.createdAt, endUtc)))
    .orderBy(desc(staffWastageTable.createdAt));

  let wastageTotalCents = 0;
  const reasonMap = new Map<string, { reason: string; count: number; totalCostCents: number }>();

  for (const r of rows) {
    const cost = Math.max(0, Number(r.estimatedCostCents ?? 0));
    wastageTotalCents += cost;
    const reason = (r.reason || 'Other').trim();
    const existing = reasonMap.get(reason);
    if (existing) {
      existing.count += 1;
      existing.totalCostCents += cost;
    } else {
      reasonMap.set(reason, { reason, count: 1, totalCostCents: cost });
    }
  }

  const slicedRows = Number.isFinite(maxEntries) ? rows.slice(0, maxEntries) : rows;

  return {
    wastageTotalCents,
    wastageCount: rows.length,
    byReason: Array.from(reasonMap.values()).sort((a, b) => b.totalCostCents - a.totalCostCents || b.count - a.count),
    recentEntries: slicedRows.map((r) => ({
      id: r.id,
      productName: r.productName,
      quantity: r.quantity,
      unit: r.unit,
      reason: r.reason,
      estimatedCostCents: Math.max(0, Number(r.estimatedCostCents ?? 0)),
      staffName: r.staffName ?? 'Staff',
      createdAt: r.createdAt.toISOString(),
    })),
  };
}

export async function getRefundsSummaryForRange(params: {
  startUtc: Date;
  endUtc: Date;
  storeId?: string | null;
}) {
  await ensureRegisterSchemaReady();
  const { startUtc, endUtc, storeId } = params;
  const orderStoreCond = storeId ? eq(ordersTable.storeId, storeId) : undefined;

  const [posRefundRows, refundedOrders, cancelledOrders, voidedOrders, wholesaleRefundOrders, discountedOrders] =
    await Promise.all([
      db
        .select({
          id: posOrderRefundsTable.id,
          orderId: posOrderRefundsTable.orderId,
          refundAmountCents: posOrderRefundsTable.refundAmountCents,
          refundMethod: posOrderRefundsTable.refundMethod,
          reason: posOrderRefundsTable.reason,
          createdAt: posOrderRefundsTable.createdAt,
          operatorName: usersTable.name,
          orderStoreId: ordersTable.storeId,
          orderNumber: ordersTable.orderNumber,
        })
        .from(posOrderRefundsTable)
        .leftJoin(usersTable, eq(posOrderRefundsTable.createdByUserId, usersTable.id))
        .leftJoin(ordersTable, eq(posOrderRefundsTable.orderId, ordersTable.id))
        .where(
          and(
            eq(posOrderRefundsTable.isVoid, false),
            gte(posOrderRefundsTable.createdAt, startUtc),
            lte(posOrderRefundsTable.createdAt, endUtc),
            orderStoreCond,
          ),
        )
        .orderBy(desc(posOrderRefundsTable.createdAt))
        .limit(500),
      db
        .select({
          id: ordersTable.id,
          orderNumber: ordersTable.orderNumber,
          totalCents: ordersTable.totalCents,
          source: ordersTable.source,
          cancelReason: ordersTable.cancelReason,
          createdAt: ordersTable.createdAt,
        })
        .from(ordersTable)
        .where(
          and(
            gte(ordersTable.createdAt, startUtc),
            lte(ordersTable.createdAt, endUtc),
            eq(ordersTable.status, 'refunded' as any),
            orderStoreCond,
          ),
        ),
      db
        .select({
          totalCents: ordersTable.totalCents,
          cancelReason: ordersTable.cancelReason,
        })
        .from(ordersTable)
        .where(
          and(
            gte(ordersTable.createdAt, startUtc),
            lte(ordersTable.createdAt, endUtc),
            eq(ordersTable.status, 'cancelled' as any),
            orderStoreCond,
          ),
        ),
      db
        .select({
          totalCents: ordersTable.totalCents,
          cancelReason: ordersTable.cancelReason,
        })
        .from(ordersTable)
        .where(
          and(
            gte(ordersTable.createdAt, startUtc),
            lte(ordersTable.createdAt, endUtc),
            eq(ordersTable.status, 'voided' as any),
            orderStoreCond,
          ),
        ),
      db
        .select({
          id: wholesaleOrdersTable.id,
          invoiceNumber: wholesaleOrdersTable.invoiceNumber,
          refundedCents: wholesaleOrdersTable.refundedCents,
          cancelReason: wholesaleOrdersTable.cancelReason,
          updatedAt: wholesaleOrdersTable.updatedAt,
        })
        .from(wholesaleOrdersTable)
        .where(
          and(
            gte(wholesaleOrdersTable.updatedAt, startUtc),
            lte(wholesaleOrdersTable.updatedAt, endUtc),
            sql`${wholesaleOrdersTable.refundedCents} > 0`,
          ),
        ),
      db
        .select({
          discountCode: ordersTable.discountCode,
          discountCodeId: ordersTable.discountCodeId,
          discountCents: ordersTable.discountCents,
          loyaltyPointsUsed: ordersTable.loyaltyPointsUsed,
          discountType: discountCodesTable.discountType,
        })
        .from(ordersTable)
        .leftJoin(discountCodesTable, eq(ordersTable.discountCodeId, discountCodesTable.id))
        .where(
          and(
            gte(ordersTable.createdAt, startUtc),
            lte(ordersTable.createdAt, endUtc),
            sql`${ordersTable.status} NOT IN ('cancelled','refunded','voided')`,
            sql`(${ordersTable.discountCents} > 0 OR ${ordersTable.loyaltyPointsUsed} > 0)`,
            orderStoreCond,
          ),
        ),
    ]);

  const posRefundedOrderIds = new Set(posRefundRows.map((r) => r.orderId));
  let posRefundCents = 0;
  for (const r of posRefundRows) {
    posRefundCents += Math.max(0, Number(r.refundAmountCents ?? 0));
  }

  // Only include full-order refunds that don't already have an explicit pos_order_refunds event
  const untrackedRefundedOrders = refundedOrders.filter((o) => !posRefundedOrderIds.has(o.id));
  let appRefundCents = 0;
  for (const o of untrackedRefundedOrders) {
    const amt = Math.max(0, Number(o.totalCents ?? 0));
    if (o.source === 'pos') posRefundCents += amt;
    else appRefundCents += amt;
  }

  const wholesaleRefundCents = wholesaleRefundOrders.reduce(
    (sum, w) => sum + Math.max(0, Number(w.refundedCents ?? 0)),
    0,
  );

  const totalRefundCents = posRefundCents + appRefundCents + wholesaleRefundCents;
  const refundCount = posRefundRows.length + untrackedRefundedOrders.length + wholesaleRefundOrders.length;
  const cancelCount = cancelledOrders.length;
  const cancelCents = cancelledOrders.reduce((s, o) => s + Math.max(0, Number(o.totalCents ?? 0)), 0);
  const voidCount = voidedOrders.length;
  const voidCents = voidedOrders.reduce((s, o) => s + Math.max(0, Number(o.totalCents ?? 0)), 0);

  // Top reasons across refunds, cancellations, voids
  const reasonMap = new Map<string, { reason: string; count: number; totalCents: number }>();
  const recordReason = (raw: string | null | undefined, cents: number) => {
    const reason = (raw ?? '').trim() || 'No reason given';
    const ex = reasonMap.get(reason);
    if (ex) {
      ex.count += 1;
      ex.totalCents += cents;
    } else {
      reasonMap.set(reason, { reason, count: 1, totalCents: cents });
    }
  };
  for (const r of posRefundRows) recordReason(r.reason, Number(r.refundAmountCents ?? 0));
  for (const o of untrackedRefundedOrders) recordReason(o.cancelReason, Number(o.totalCents ?? 0));
  for (const o of cancelledOrders) recordReason(o.cancelReason, Number(o.totalCents ?? 0));
  for (const o of voidedOrders) recordReason(o.cancelReason, Number(o.totalCents ?? 0));
  for (const w of wholesaleRefundOrders) recordReason(w.cancelReason, Number(w.refundedCents ?? 0));

  const topReasons = Array.from(reasonMap.values())
    .sort((a, b) => b.count - a.count || b.totalCents - a.totalCents)
    .slice(0, 10);

  // Discounts
  const typeMap = new Map<string, { type: string; count: number; totalDiscountCents: number }>();
  const codeMap = new Map<string, { code: string; count: number; totalDiscountCents: number }>();
  let totalDiscountCents = 0;

  for (const o of discountedOrders) {
    const cents = Math.max(0, Number(o.discountCents ?? 0));
    totalDiscountCents += cents;
    const type =
      (o.loyaltyPointsUsed ?? 0) > 0 && !o.discountCodeId
        ? 'loyalty_redemption'
        : o.discountType
          ? o.discountType
          : o.discountCode || o.discountCodeId
            ? 'promo_code'
            : 'other';
    const exType = typeMap.get(type);
    if (exType) {
      exType.count += 1;
      exType.totalDiscountCents += cents;
    } else {
      typeMap.set(type, { type, count: 1, totalDiscountCents: cents });
    }

    const code = o.discountCode ?? 'no_code';
    const exCode = codeMap.get(code);
    if (exCode) {
      exCode.count += 1;
      exCode.totalDiscountCents += cents;
    } else {
      codeMap.set(code, { code, count: 1, totalDiscountCents: cents });
    }
  }

  const recentRefunds = [
    ...posRefundRows.map((r) => ({
      id: r.id,
      channel: 'pos' as const,
      reference: r.orderNumber ?? r.orderId.slice(-8).toUpperCase(),
      amountCents: Number(r.refundAmountCents ?? 0),
      method: r.refundMethod,
      reason: r.reason ?? null,
      operatorName: r.operatorName ?? 'Staff',
      createdAt: r.createdAt.toISOString(),
    })),
    ...untrackedRefundedOrders.map((o) => ({
      id: o.id,
      channel: (o.source === 'pos' ? 'pos' : 'app') as 'pos' | 'app',
      reference: o.orderNumber ?? o.id.slice(-8).toUpperCase(),
      amountCents: Number(o.totalCents ?? 0),
      method: o.source === 'pos' ? 'eftpos' : 'stripe',
      reason: o.cancelReason ?? null,
      operatorName: 'System',
      createdAt: o.createdAt.toISOString(),
    })),
    ...wholesaleRefundOrders.map((w) => ({
      id: w.id,
      channel: 'wholesale' as const,
      reference: w.invoiceNumber ?? w.id.slice(-8).toUpperCase(),
      amountCents: Number(w.refundedCents ?? 0),
      method: 'wholesale',
      reason: w.cancelReason ?? null,
      operatorName: 'Accounts',
      createdAt: w.updatedAt.toISOString(),
    })),
  ]
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .slice(0, 30);

  return {
    totalRefundCents,
    refundCount,
    posRefundCents,
    appRefundCents,
    wholesaleRefundCents,
    voidCount,
    voidCents,
    cancelCount,
    cancelCents,
    topReasons,
    recentRefunds,
    discounts: {
      count: discountedOrders.length,
      totalCents: totalDiscountCents,
      byType: Array.from(typeMap.values()).sort((a, b) => b.totalDiscountCents - a.totalDiscountCents),
      byCode: Array.from(codeMap.values()).sort((a, b) => b.totalDiscountCents - a.totalDiscountCents),
    },
  };
}

/**
 * Core sales & tender metrics for any date range and optional store/channel filter.
 * Used by Finance Overview, Reports Summary, Dashboard stats, and Exports.
 */
export async function querySalesAndTendersForRange(params: {
  startUtc: Date;
  endUtc: Date;
  storeId?: string | null;
  channel?: FinanceChannel;
}) {
  const { startUtc, endUtc, storeId, channel = 'all' } = params;
  const orderStoreCond = storeId ? eq(ordersTable.storeId, storeId) : undefined;

  const includeRetailOrders = channel === 'all' || channel === 'app' || channel === 'pos';
  const includeWholesale = channel === 'all' || channel === 'wholesale';

  const sourceCond =
    channel === 'pos'
      ? eq(ordersTable.source, 'pos')
      : channel === 'app'
        ? sql`(${ordersTable.source} IS NULL OR ${ordersTable.source} != 'pos')`
        : undefined;

  const [retailOrders, wholesalePaidOrders, wholesaleInvoicedOrders] = await Promise.all([
    includeRetailOrders
      ? db
          .select({
            id: ordersTable.id,
            totalCents: ordersTable.totalCents,
            discountCents: ordersTable.discountCents,
            surchargeCents: ordersTable.surchargeCents,
            tipCents: ordersTable.tipCents,
            status: ordersTable.status,
            source: ordersTable.source,
            paymentMethod: ordersTable.paymentMethod,
            paymentMethodType: ordersTable.paymentMethodType,
            splitPayments: ordersTable.splitPayments,
          })
          .from(ordersTable)
          .where(
            and(
              gte(ordersTable.createdAt, startUtc),
              lte(ordersTable.createdAt, endUtc),
              sql`${ordersTable.status} NOT IN ('cancelled','refunded','voided')`,
              orderStoreCond,
              sourceCond,
            ),
          )
      : Promise.resolve([]),
    includeWholesale
      ? db
          .select({
            id: wholesaleOrdersTable.id,
            totalCents: wholesaleOrdersTable.totalCents,
            status: wholesaleOrdersTable.status,
          })
          .from(wholesaleOrdersTable)
          .where(
            and(
              eq(wholesaleOrdersTable.isPaid, true),
              sql`${wholesaleOrdersTable.status} NOT IN ('cancelled','refunded','voided')`,
              sql`COALESCE(${wholesaleOrdersTable.paidAt}, ${wholesaleOrdersTable.createdAt}) >= ${startUtc}`,
              sql`COALESCE(${wholesaleOrdersTable.paidAt}, ${wholesaleOrdersTable.createdAt}) <= ${endUtc}`,
            ),
          )
      : Promise.resolve([] as Array<{ id: string; totalCents: number; status: string }>),
    includeWholesale
      ? db
          .select({
            id: wholesaleOrdersTable.id,
            totalCents: wholesaleOrdersTable.totalCents,
            status: wholesaleOrdersTable.status,
          })
          .from(wholesaleOrdersTable)
          .where(
            and(
              sql`${wholesaleOrdersTable.status} NOT IN ('cancelled','refunded','voided')`,
              gte(wholesaleOrdersTable.createdAt, startUtc),
              lte(wholesaleOrdersTable.createdAt, endUtc),
            ),
          )
      : Promise.resolve([] as Array<{ id: string; totalCents: number; status: string }>),
  ]);

  let retailAppCents = 0;
  let retailAppCount = 0;
  let posCents = 0;
  let posCount = 0;
  let totalDiscountCents = 0;
  let totalSurchargeCents = 0;
  let totalTipCents = 0;

  for (const o of retailOrders) {
    const total = Math.max(0, Number(o.totalCents ?? 0));
    if (o.source === 'pos') {
      posCents += total;
      posCount += 1;
    } else {
      retailAppCents += total;
      retailAppCount += 1;
    }
    totalDiscountCents += Math.max(0, Number(o.discountCents ?? 0));
    totalSurchargeCents += Math.max(0, Number(o.surchargeCents ?? 0));
    totalTipCents += Math.max(0, Number(o.tipCents ?? 0));
  }

  const wholesalePaidCents: number = wholesalePaidOrders.reduce<number>(
    (s, w) => s + Math.max(0, Number(w.totalCents ?? 0)),
    0,
  );
  const wholesalePaidCount = wholesalePaidOrders.length;
  const wholesaleInvoicedCents: number = wholesaleInvoicedOrders.reduce<number>(
    (s, w) => s + Math.max(0, Number(w.totalCents ?? 0)),
    0,
  );
  const wholesaleInvoicedCount = wholesaleInvoicedOrders.length;

  const retailAndPosRevenueCents = retailAppCents + posCents;
  const totalRevenueCents = retailAndPosRevenueCents + wholesalePaidCents;
  const orderCount = retailAppCount + posCount + wholesalePaidCount;
  const avgOrderValueCents = orderCount > 0 ? Math.round(totalRevenueCents / orderCount) : 0;
  const { gstCents, netRevenueExGstCents } = calculateGstBreakdown(totalRevenueCents);
  const tenders = computeTenderBreakdown(retailOrders, wholesalePaidOrders);

  return {
    sales: {
      totalRevenueCents,
      retailAndPosRevenueCents,
      retailAppCents,
      posCents,
      wholesalePaidCents,
      wholesaleInvoicedCents,
      orderCount,
      retailAppCount,
      posCount,
      wholesalePaidCount,
      wholesaleInvoicedCount,
      avgOrderValueCents,
      gstCents,
      netRevenueCents: netRevenueExGstCents,
      totalDiscountCents,
      totalSurchargeCents,
      totalTipCents,
    },
    tenders,
  };
}

/**
 * Full reconciled financial overview for the Unified Finance Workspace.
 */
export async function getUnifiedFinancialOverview(params: FinancialOverviewParams) {
  const period = parseSydneyDateRange({ from: params.from, to: params.to });
  const prevPeriod = getPreviousSydneyDateRange(period.from, period.to);
  const storeId = params.storeId && params.storeId !== 'all' ? params.storeId : null;
  const channel: FinanceChannel = params.channel ?? 'all';

  const [current, previous, refunds, receivables, payroll, expenses] = await Promise.all([
    querySalesAndTendersForRange({ startUtc: period.startUtc, endUtc: period.endUtc, storeId, channel }),
    querySalesAndTendersForRange({ startUtc: prevPeriod.startUtc, endUtc: prevPeriod.endUtc, storeId, channel }),
    getRefundsSummaryForRange({ startUtc: period.startUtc, endUtc: period.endUtc, storeId }),
    getWholesaleReceivablesSummary(),
    getPayrollCostSummary({ from: period.from, to: period.to, startUtc: period.startUtc, endUtc: period.endUtc, storeId }),
    getWastageExpensesSummary({ startUtc: period.startUtc, endUtc: period.endUtc }),
  ]);

  const operatingSummary = computeOperatingSummary({
    grossRevenueCents: current.sales.totalRevenueCents,
    totalRefundsCents: refunds.totalRefundCents,
    finalisedPayrollCostCents: payroll.finalisedTotalCostCents,
    approvedUnbatchedPayrollCents: payroll.approvedUnbatchedCostCents,
    wastageCostCents: expenses.wastageTotalCents,
  });

  return {
    period: {
      from: period.from,
      to: period.to,
      startUtc: period.startUtc.toISOString(),
      endUtc: period.endUtc.toISOString(),
      dayCount: period.dayCount,
    },
    previousPeriod: {
      from: prevPeriod.from,
      to: prevPeriod.to,
      totalRevenueCents: previous.sales.totalRevenueCents,
      orderCount: previous.sales.orderCount,
      avgOrderValueCents: previous.sales.avgOrderValueCents,
    },
    sales: current.sales,
    tenders: current.tenders,
    refunds,
    receivables,
    payroll,
    expenses,
    operatingSummary,
    calculationRules: FINANCIAL_CALCULATION_RULES,
  };
}

/**
 * Bounded unified transaction ledger across Retail App, POS, and Wholesale.
 * Avoids unbounded user scans by only resolving user IDs present in the result set.
 */
export async function getUnifiedFinancialTransactions(params: {
  from?: string;
  to?: string;
  channel?: FinanceChannel;
  tender?: 'all' | 'eftpos' | 'cash' | 'split' | 'other' | 'wholesale';
  status?: 'all' | 'active' | 'refunded' | 'voided' | 'cancelled';
  storeId?: string | null;
  limit?: number;
  offset?: number;
}) {
  const period = parseSydneyDateRange({ from: params.from, to: params.to });
  const channel: FinanceChannel = params.channel ?? 'all';
  const tenderFilter = params.tender ?? 'all';
  const statusFilter = params.status ?? 'all';
  const limit = Math.min(500, Math.max(1, Math.floor(Number(params.limit ?? 150))));
  const offset = Math.max(0, Math.floor(Number(params.offset ?? 0) || 0));
  const fetchLimit = Math.min(limit + offset + 1, 501);
  const storeId = params.storeId && params.storeId !== 'all' ? params.storeId : null;

  const fetchRetail = channel !== 'wholesale' && tenderFilter !== 'wholesale';
  const fetchWholesale = (channel === 'all' || channel === 'wholesale') && (tenderFilter === 'all' || tenderFilter === 'wholesale');

  const retailConds = [
    gte(ordersTable.createdAt, period.startUtc),
    lte(ordersTable.createdAt, period.endUtc),
  ];
  if (storeId) retailConds.push(eq(ordersTable.storeId, storeId));
  if (channel === 'pos') retailConds.push(eq(ordersTable.source, 'pos'));
  if (channel === 'app') retailConds.push(sql`(${ordersTable.source} IS NULL OR ${ordersTable.source} != 'pos')`);
  if (statusFilter === 'active') retailConds.push(sql`${ordersTable.status} NOT IN ('cancelled','refunded','voided')`);
  else if (statusFilter !== 'all') retailConds.push(eq(ordersTable.status, statusFilter as any));

  const wsConds = [
    or(
      and(gte(wholesaleOrdersTable.createdAt, period.startUtc), lte(wholesaleOrdersTable.createdAt, period.endUtc)),
      and(
        eq(wholesaleOrdersTable.isPaid, true),
        gte(wholesaleOrdersTable.paidAt, period.startUtc),
        lte(wholesaleOrdersTable.paidAt, period.endUtc),
      ),
    )!,
  ];
  if (statusFilter === 'active') wsConds.push(sql`${wholesaleOrdersTable.status} NOT IN ('cancelled','refunded','voided')`);
  else if (statusFilter !== 'all') wsConds.push(eq(wholesaleOrdersTable.status, statusFilter));

  // When filtering by a specific tender (e.g. cash, split, other), avoid applying SQL LIMIT
  // before tender filtering runs so older matching orders in the date range are not dropped.
  const retailQuery = db
    .select({
      id: ordersTable.id,
      orderNumber: ordersTable.orderNumber,
      userId: ordersTable.userId,
      staffUserId: ordersTable.staffUserId,
      contactName: ordersTable.contactName,
      status: ordersTable.status,
      source: ordersTable.source,
      type: ordersTable.type,
      totalCents: ordersTable.totalCents,
      discountCents: ordersTable.discountCents,
      surchargeCents: ordersTable.surchargeCents,
      tipCents: ordersTable.tipCents,
      paymentMethod: ordersTable.paymentMethod,
      paymentMethodType: ordersTable.paymentMethodType,
      splitPayments: ordersTable.splitPayments,
      createdAt: ordersTable.createdAt,
    })
    .from(ordersTable)
    .where(and(...retailConds))
    .orderBy(desc(ordersTable.createdAt));

  const [retailRows, wsRows] = await Promise.all([
    fetchRetail
      ? tenderFilter === 'all'
        ? retailQuery.limit(fetchLimit)
        : retailQuery
      : Promise.resolve([]),
    fetchWholesale
      ? db
          .select({
            id: wholesaleOrdersTable.id,
            orderNumber: wholesaleOrdersTable.orderNumber,
            invoiceNumber: wholesaleOrdersTable.invoiceNumber,
            accountId: wholesaleOrdersTable.accountId,
            status: wholesaleOrdersTable.status,
            invoiceStatus: wholesaleOrdersTable.invoiceStatus,
            isPaid: wholesaleOrdersTable.isPaid,
            paidAt: wholesaleOrdersTable.paidAt,
            totalCents: wholesaleOrdersTable.totalCents,
            refundedCents: wholesaleOrdersTable.refundedCents,
            createdAt: wholesaleOrdersTable.createdAt,
          })
          .from(wholesaleOrdersTable)
          .where(and(...wsConds))
          .orderBy(desc(wholesaleOrdersTable.createdAt))
          .limit(fetchLimit)
      : Promise.resolve([]),
  ]);

  // Filter retail rows by tender BEFORE looking up user names so lookups stay strictly bounded
  const matchedRetail: Array<{
    row: (typeof retailRows)[number];
    isSplit: boolean;
    alloc: { card: number; cash: number; other: number };
    tenderLabel: string;
  }> = [];

  for (const r of retailRows) {
    const splits = normalizeSplitPayments(r.splitPayments);
    const isSplit = splits.length > 1 || String(r.paymentMethod ?? '').toLowerCase() === 'split';
    const rawMethod = r.paymentMethod || r.paymentMethodType || null;
    const alloc = allocatePaymentBreakdown(r.totalCents, normalizePaymentMethodLabel(rawMethod), r.splitPayments);

    if (tenderFilter === 'split' && !isSplit) continue;
    if (tenderFilter === 'eftpos' && alloc.card <= 0) continue;
    if (tenderFilter === 'cash' && alloc.cash <= 0) continue;
    if (tenderFilter === 'other' && alloc.other <= 0) continue;

    const tenderLabel = isSplit
      ? 'Split'
      : alloc.cash > 0
        ? 'Cash'
        : alloc.other > 0
          ? 'Other'
          : 'EFTPOS / Card';

    matchedRetail.push({ row: r, isSplit, alloc, tenderLabel });
    if (matchedRetail.length >= fetchLimit) break;
  }

  // Bounded lookup for only the users and wholesale accounts referenced in the matched rows
  const userIds = Array.from(
    new Set([
      ...matchedRetail.map((m) => m.row.userId).filter(Boolean),
      ...matchedRetail.map((m) => m.row.staffUserId).filter((v): v is string => Boolean(v)),
    ]),
  );
  const accountIds = Array.from(new Set(wsRows.map((w) => w.accountId).filter(Boolean)));

  const [users, accounts] = await Promise.all([
    userIds.length > 0
      ? db.select({ id: usersTable.id, name: usersTable.name }).from(usersTable).where(inArray(usersTable.id, userIds))
      : Promise.resolve([]),
    accountIds.length > 0
      ? db
          .select({ id: wholesaleAccountsTable.id, companyName: wholesaleAccountsTable.companyName })
          .from(wholesaleAccountsTable)
          .where(inArray(wholesaleAccountsTable.id, accountIds))
      : Promise.resolve([]),
  ]);

  const userNameMap = new Map(users.map((u) => [u.id, u.name]));
  const accountNameMap = new Map(accounts.map((a) => [a.id, a.companyName]));

  type UnifiedTransaction = {
    id: string;
    reference: string;
    channel: 'pos' | 'app' | 'wholesale';
    customerName: string;
    operatorName: string | null;
    status: string;
    isActiveRevenue: boolean;
    totalCents: number;
    discountCents: number;
    refundedCents: number;
    tenderLabel: string;
    isSplit: boolean;
    tenders: { eftposCents: number; cashCents: number; otherCents: number; wholesaleCents: number };
    createdAt: string;
    paidAt: string | null;
  };

  const transactions: UnifiedTransaction[] = [];

  for (const { row: r, isSplit, alloc, tenderLabel } of matchedRetail) {
    transactions.push({
      id: r.id,
      reference: r.orderNumber ?? r.id.slice(-8).toUpperCase(),
      channel: r.source === 'pos' ? 'pos' : 'app',
      customerName: r.contactName || userNameMap.get(r.userId) || (r.source === 'pos' ? 'Walk-in' : 'Customer'),
      operatorName: r.staffUserId ? userNameMap.get(r.staffUserId) ?? null : null,
      status: r.status,
      isActiveRevenue: isActiveOrderStatus(r.status),
      totalCents: Math.max(0, Number(r.totalCents ?? 0)),
      discountCents: Math.max(0, Number(r.discountCents ?? 0)),
      refundedCents: r.status === 'refunded' ? Math.max(0, Number(r.totalCents ?? 0)) : 0,
      tenderLabel,
      isSplit,
      tenders: { eftposCents: alloc.card, cashCents: alloc.cash, otherCents: alloc.other, wholesaleCents: 0 },
      createdAt: r.createdAt.toISOString(),
      paidAt: r.createdAt.toISOString(),
    });
  }

  for (const w of wsRows) {
    const active = isActiveOrderStatus(w.status);
    transactions.push({
      id: w.id,
      reference: formatInvoiceNumber(w as any),
      channel: 'wholesale',
      customerName: accountNameMap.get(w.accountId) ?? 'Wholesale Account',
      operatorName: null,
      status: w.isPaid ? 'paid' : w.invoiceStatus ?? w.status,
      isActiveRevenue: active && w.isPaid,
      totalCents: Math.max(0, Number(w.totalCents ?? 0)),
      discountCents: 0,
      refundedCents: Math.max(0, Number(w.refundedCents ?? 0)),
      tenderLabel: w.isPaid ? 'Wholesale (Paid)' : 'Wholesale (Unpaid)',
      isSplit: false,
      tenders: { eftposCents: 0, cashCents: 0, otherCents: 0, wholesaleCents: w.isPaid ? w.totalCents : 0 },
      createdAt: w.createdAt.toISOString(),
      paidAt: w.paidAt ? w.paidAt.toISOString() : null,
    });
  }

  transactions.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const sliced = transactions.slice(offset, offset + limit);
  const hasMore = transactions.length > offset + sliced.length;

  const activeTotalCents = sliced.reduce((sum, t) => sum + (t.isActiveRevenue ? t.totalCents : 0), 0);

  return {
    period: { from: period.from, to: period.to },
    totalCount: sliced.length,
    limit,
    offset,
    hasMore,
    activeRevenueCents: activeTotalCents,
    transactions: sliced,
  };
}
