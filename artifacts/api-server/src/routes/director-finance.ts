import { Router } from 'express';
import { db, ordersTable, wholesaleOrdersTable, wholesaleAccountsTable, payrollRunItemsTable, payrollRunsTable } from '@workspace/db';
import { and, desc, eq, gte, inArray, lte, ne, sql } from 'drizzle-orm';
import { requireRole } from '../middlewares/auth.js';
import { requireManagerPermission } from '../middlewares/managerPermission.js';
import {
  aggregateReconciledItemSales,
  getUnifiedFinancialOverview,
  getUnifiedFinancialTransactions,
  getWastageExpensesSummary,
  parseSydneyDateRange,
  type FinanceChannel,
} from '../lib/financialService.js';
import { ensureWorkforceSchemaReady } from '../lib/ensureWorkforceSchemaReady.js';
import { formatInvoiceNumber } from '../lib/formatInvoiceNumber.js';

const router = Router();
const guardFinance = [requireRole('director', 'manager', 'master'), requireManagerPermission('reports')] as const;

const VALID_CHANNELS = new Set<FinanceChannel>(['all', 'app', 'pos', 'wholesale']);
const VALID_TENDERS = new Set(['all', 'eftpos', 'cash', 'split', 'other', 'wholesale'] as const);
const VALID_STATUSES = new Set(['all', 'active', 'refunded', 'voided', 'cancelled'] as const);

function csvCell(value: unknown): string {
  const raw = value === null || value === undefined ? '' : String(value);
  // Neutralize spreadsheet formula injection
  const safe = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
  if (/[",\r\n]/.test(safe)) return `"${safe.replace(/"/g, '""')}"`;
  return safe;
}

function toCsv(headers: string[], rows: unknown[][]): string {
  const lines = [headers.map(csvCell).join(',')];
  for (const row of rows) {
    lines.push(row.map(csvCell).join(','));
  }
  return lines.join('\r\n') + '\r\n';
}

function centsToAud(cents: number): string {
  return (Math.round(cents) / 100).toFixed(2);
}

// ── GET /director/finance/overview ───────────────────────────────────────────
router.get('/finance/overview', ...guardFinance, async (req, res) => {
  const q = req.query as Record<string, string | undefined>;
  const rawChannel = (q.channel ?? 'all').toLowerCase() as FinanceChannel;
  const channel: FinanceChannel = VALID_CHANNELS.has(rawChannel) ? rawChannel : 'all';
  const storeId = q.storeId && q.storeId !== 'all' ? q.storeId : null;

  const data = await getUnifiedFinancialOverview({
    from: q.from,
    to: q.to,
    storeId,
    channel,
  });

  res.setHeader('Cache-Control', 'private, no-store');
  return res.json({ data });
});

// ── GET /director/finance/transactions ───────────────────────────────────────
router.get('/finance/transactions', ...guardFinance, async (req, res) => {
  const q = req.query as Record<string, string | undefined>;
  const rawChannel = (q.channel ?? 'all').toLowerCase() as FinanceChannel;
  const channel: FinanceChannel = VALID_CHANNELS.has(rawChannel) ? rawChannel : 'all';
  const rawTender = (q.tender ?? 'all').toLowerCase() as any;
  const tender = VALID_TENDERS.has(rawTender) ? rawTender : 'all';
  const rawStatus = (q.status ?? 'all').toLowerCase() as any;
  const status = VALID_STATUSES.has(rawStatus) ? rawStatus : 'all';
  const storeId = q.storeId && q.storeId !== 'all' ? q.storeId : null;
  const limit = q.limit ? Number(q.limit) : 150;
  const offset = q.offset ? Number(q.offset) : 0;

  const data = await getUnifiedFinancialTransactions({
    from: q.from,
    to: q.to,
    channel,
    tender,
    status,
    storeId,
    limit,
    offset,
  });

  res.setHeader('Cache-Control', 'private, no-store');
  return res.json({ data });
});

// ── GET /director/finance/export/csv ─────────────────────────────────────────
router.get('/finance/export/csv', ...guardFinance, async (req, res) => {
  const q = req.query as Record<string, string | undefined>;
  const type = (q.type ?? 'summary').toLowerCase();
  const period = parseSydneyDateRange({ from: q.from, to: q.to });
  const storeId = q.storeId && q.storeId !== 'all' ? q.storeId : null;

  let csv = '';
  let filename = `butterfield-${type}-${period.from}-to-${period.to}.csv`;

  if (type === 'summary') {
    const overview = await getUnifiedFinancialOverview({ from: period.from, to: period.to, storeId });
    csv = toCsv(
      ['Section', 'Metric', 'Amount (AUD)', 'Count / Notes'],
      [
        ['Revenue', 'Total Collected Revenue (incl. GST)', centsToAud(overview.sales.totalRevenueCents), `${overview.sales.orderCount} orders`],
        ['Revenue', 'Net Revenue (excl. GST)', centsToAud(overview.sales.netRevenueCents), ''],
        ['Revenue', 'GST Collected (10% incl.)', centsToAud(overview.sales.gstCents), ''],
        ['Channel', 'POS Revenue', centsToAud(overview.sales.posCents), `${overview.sales.posCount} orders`],
        ['Channel', 'Retail App Revenue', centsToAud(overview.sales.retailAppCents), `${overview.sales.retailAppCount} orders`],
        ['Channel', 'Wholesale Paid Revenue', centsToAud(overview.sales.wholesalePaidCents), `${overview.sales.wholesalePaidCount} invoices paid`],
        ['Channel', 'Wholesale Invoiced (Orders Placed)', centsToAud(overview.sales.wholesaleInvoicedCents), `${overview.sales.wholesaleInvoicedCount} orders placed`],
        ['Tenders', 'EFTPOS / Card', centsToAud(overview.tenders.eftposCents), `${overview.tenders.eftposOrderCount} orders`],
        ['Tenders', 'Cash', centsToAud(overview.tenders.cashCents), `${overview.tenders.cashOrderCount} orders`],
        ['Tenders', 'Wholesale Invoices (Paid)', centsToAud(overview.tenders.wholesaleCents), `${overview.tenders.wholesaleOrderCount} invoices`],
        ['Tenders', 'Other', centsToAud(overview.tenders.otherCents), `${overview.tenders.otherOrderCount} orders`],
        ['Tenders', 'Split Transactions (informational — already allocated above)', centsToAud(overview.tenders.splitTotalCents), `${overview.tenders.splitTransactionCount} split orders`],
        ['Adjustments', 'Discounts Given', centsToAud(overview.sales.totalDiscountCents), `${overview.refunds.discounts.count} orders`],
        ['Adjustments', 'Refunds (All Channels)', centsToAud(overview.refunds.totalRefundCents), `${overview.refunds.refundCount} refund events`],
        ['Adjustments', 'Voided Orders', centsToAud(overview.refunds.voidCents), `${overview.refunds.voidCount} orders`],
        ['Adjustments', 'Cancelled Orders', centsToAud(overview.refunds.cancelCents), `${overview.refunds.cancelCount} orders`],
        ['Receivables', 'Wholesale Outstanding Balance', centsToAud(overview.receivables.totalOutstandingCents), `${overview.receivables.unpaidInvoiceCount} unpaid invoices`],
        ['Receivables', 'Wholesale Overdue Balance', centsToAud(overview.receivables.overdueCents), `${overview.receivables.overdueInvoiceCount} overdue invoices`],
        ['Operating Costs', 'Finalised Payroll (Gross + Super)', centsToAud(overview.payroll.finalisedTotalCostCents), `${overview.payroll.finalisedHours} hrs across ${overview.payroll.finalisedRunCount} runs`],
        ['Operating Costs', 'Approved Unbatched Shifts (Est.)', centsToAud(overview.payroll.approvedUnbatchedCostCents), `${overview.payroll.approvedUnbatchedHours} hrs`],
        ['Operating Costs', 'Wastage & Logged Expenses', centsToAud(overview.expenses.wastageTotalCents), `${overview.expenses.wastageCount} entries`],
        ['Operating Summary', 'Est. Operating Margin (Ex-GST Rev - Finalised Payroll - Wastage)', centsToAud(overview.operatingSummary.estimatedOperatingSurplusCents), ''],
      ],
    );
  } else if (type === 'transactions') {
    const ledger = await getUnifiedFinancialTransactions({
      from: period.from,
      to: period.to,
      storeId,
      limit: 500,
    });
    csv = toCsv(
      ['Date (UTC)', 'Reference', 'Channel', 'Customer', 'Operator', 'Status', 'Active Revenue', 'Tender', 'EFTPOS (AUD)', 'Cash (AUD)', 'Other (AUD)', 'Wholesale (AUD)', 'Discount (AUD)', 'Refunded (AUD)', 'Total (AUD)'],
      ledger.transactions.map((t) => [
        t.createdAt,
        t.reference,
        t.channel.toUpperCase(),
        t.customerName,
        t.operatorName ?? '',
        t.status,
        t.isActiveRevenue ? 'Yes' : 'No',
        t.tenderLabel,
        centsToAud(t.tenders.eftposCents),
        centsToAud(t.tenders.cashCents),
        centsToAud(t.tenders.otherCents),
        centsToAud(t.tenders.wholesaleCents),
        centsToAud(t.discountCents),
        centsToAud(t.refundedCents),
        centsToAud(t.totalCents),
      ]),
    );
  } else if (type === 'products') {
    const orders = await db
      .select({
        status: ordersTable.status,
        totalCents: ordersTable.totalCents,
        discountCents: ordersTable.discountCents,
        surchargeCents: ordersTable.surchargeCents,
        tipCents: ordersTable.tipCents,
        items: ordersTable.items,
      })
      .from(ordersTable)
      .where(
        and(
          gte(ordersTable.createdAt, period.startUtc),
          lte(ordersTable.createdAt, period.endUtc),
          sql`${ordersTable.status} NOT IN ('cancelled','refunded','voided')`,
          storeId ? eq(ordersTable.storeId, storeId) : undefined,
        ),
      );
    const reconciled = aggregateReconciledItemSales(orders);
    const rows: unknown[][] = reconciled.items.map((item) => [
      item.name,
      item.addons.join('; '),
      item.units,
      centsToAud(item.revenueCents),
    ]);
    rows.push(['', '', '', '']);
    rows.push(['Gross Item Subtotal', '', reconciled.totalUnits, centsToAud(reconciled.grossItemSubtotalCents)]);
    rows.push(['Less: Discounts', '', '', `-${centsToAud(reconciled.totalDiscountCents)}`]);
    rows.push(['Plus: Surcharges', '', '', centsToAud(reconciled.totalSurchargeCents)]);
    rows.push(['Plus: Tips', '', '', centsToAud(reconciled.totalTipCents)]);
    rows.push(['Plus: Delivery Fees & Adjustments', '', '', centsToAud(reconciled.feesAndAdjustmentsCents)]);
    rows.push(['Reconciled Order Revenue', '', '', centsToAud(reconciled.orderRevenueCents)]);
    csv = toCsv(['Product Name', 'Add-ons / Options', 'Units Sold', 'Line Revenue (AUD)'], rows);
  } else if (type === 'payroll') {
    await ensureWorkforceSchemaReady();
    const itemRows = await db
      .select({
        shiftDate: payrollRunItemsTable.shiftDate,
        staffName: payrollRunItemsTable.staffName,
        staffPosition: payrollRunItemsTable.staffPosition,
        paidMinutes: payrollRunItemsTable.paidMinutes,
        hourlyRateCents: payrollRunItemsTable.hourlyRateCents,
        grossPayCents: payrollRunItemsTable.grossPayCents,
        superCents: payrollRunItemsTable.superCents,
        taxEstCents: payrollRunItemsTable.taxEstCents,
        netEstCents: payrollRunItemsTable.netEstCents,
        runStatus: payrollRunsTable.status,
        periodStart: payrollRunsTable.periodStart,
        periodEnd: payrollRunsTable.periodEnd,
      })
      .from(payrollRunItemsTable)
      .innerJoin(payrollRunsTable, eq(payrollRunItemsTable.payrollRunId, payrollRunsTable.id))
      .where(
        and(
          eq(payrollRunItemsTable.isActive, true),
          ne(payrollRunsTable.status, 'voided'),
          gte(payrollRunItemsTable.shiftDate, period.from),
          lte(payrollRunItemsTable.shiftDate, period.to),
          storeId ? eq(payrollRunItemsTable.storeId, storeId) : undefined,
        ),
      )
      .orderBy(desc(payrollRunItemsTable.shiftDate));

    csv = toCsv(
      ['Shift Date', 'Staff Member', 'Position', 'Run Period', 'Run Status', 'Paid Hours', 'Hourly Rate (AUD)', 'Gross Pay (AUD)', 'Super (AUD)', 'Total Labour Cost (AUD)', 'Est. Tax (AUD)', 'Est. Net (AUD)'],
      itemRows.map((r) => [
        r.shiftDate,
        r.staffName,
        r.staffPosition,
        `${r.periodStart} to ${r.periodEnd}`,
        r.runStatus,
        (Number(r.paidMinutes ?? 0) / 60).toFixed(2),
        centsToAud(Number(r.hourlyRateCents ?? 0)),
        centsToAud(Number(r.grossPayCents ?? 0)),
        centsToAud(Number(r.superCents ?? 0)),
        centsToAud(Number(r.grossPayCents ?? 0) + Number(r.superCents ?? 0)),
        centsToAud(Number(r.taxEstCents ?? 0)),
        centsToAud(Number(r.netEstCents ?? 0)),
      ]),
    );
  } else if (type === 'wastage') {
    const wastage = await getWastageExpensesSummary({
      startUtc: period.startUtc,
      endUtc: period.endUtc,
      maxEntries: Number.POSITIVE_INFINITY,
    });
    csv = toCsv(
      ['Date (UTC)', 'Product', 'Quantity', 'Unit', 'Reason', 'Staff', 'Estimated Cost (AUD)'],
      wastage.recentEntries.map((e) => [
        e.createdAt,
        e.productName,
        e.quantity,
        e.unit,
        e.reason,
        e.staffName,
        centsToAud(e.estimatedCostCents),
      ]),
    );
  } else if (type === 'wholesale') {
    const wsOrders = await db
      .select()
      .from(wholesaleOrdersTable)
      .where(and(gte(wholesaleOrdersTable.createdAt, period.startUtc), lte(wholesaleOrdersTable.createdAt, period.endUtc)))
      .orderBy(desc(wholesaleOrdersTable.createdAt))
      .limit(500);
    const accountIds = Array.from(new Set(wsOrders.map((o) => o.accountId).filter(Boolean)));
    const accounts = accountIds.length > 0
      ? await db
          .select({ id: wholesaleAccountsTable.id, companyName: wholesaleAccountsTable.companyName, paymentTerms: wholesaleAccountsTable.paymentTerms })
          .from(wholesaleAccountsTable)
          .where(inArray(wholesaleAccountsTable.id, accountIds))
      : [];
    const acctMap = new Map(accounts.map((a) => [a.id, a]));
    csv = toCsv(
      ['Invoice #', 'Company', 'PO Ref', 'Order Date (UTC)', 'Due Date', 'Order Status', 'Invoice Status', 'Paid', 'Paid At (UTC)', 'Refunded (AUD)', 'Total (AUD)'],
      wsOrders.map((o) => [
        formatInvoiceNumber(o),
        acctMap.get(o.accountId)?.companyName ?? 'Unknown',
        o.poReference ?? '',
        o.createdAt.toISOString(),
        o.invoiceDueDate ?? '',
        o.status,
        o.invoiceStatus ?? '',
        o.isPaid ? 'Yes' : 'No',
        o.paidAt ? o.paidAt.toISOString() : '',
        centsToAud(Number(o.refundedCents ?? 0)),
        centsToAud(Number(o.totalCents ?? 0)),
      ]),
    );
  } else {
    return res.status(400).json({ error: 'Unsupported export type. Use summary, transactions, products, payroll, wastage, or wholesale.' });
  }

  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
  res.setHeader('Cache-Control', 'private, no-store');
  return res.send(csv);
});

export default router;
