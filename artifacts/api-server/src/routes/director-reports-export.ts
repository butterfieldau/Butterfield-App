import { Router } from 'express';
import ExcelJS from 'exceljs';
import { and, gte, lte, eq, desc, inArray } from 'drizzle-orm';
import {
  db, ordersTable, usersTable, wholesaleAccountsTable,
} from '@workspace/db';
import { requireRole } from '../middlewares/auth.js';
import { requireManagerPermission } from '../middlewares/managerPermission.js';
import {
  aggregateReconciledItemSales,
  getUnifiedFinancialOverview,
  isActiveOrderStatus,
  parseSydneyDateRange,
} from '../lib/financialService.js';

const router = Router();

const BRAND_NAVY  = 'FF1A2B4A';
const BRAND_BLUE  = 'FF1493FF';
const LIGHT_BLUE  = 'FFEBF5FF';
const LIGHT_GREY  = 'FFF5F6FA';
const WHITE       = 'FFFFFFFF';
const BORDER_GREY = 'FFE5E7EB';

function fmtMoney(cents: number) {
  return (Math.round(cents) / 100).toFixed(2);
}

function fmtDateTime(d: Date | string | null | undefined) {
  if (!d) return '';
  const date = typeof d === 'string' ? new Date(d) : d;
  if (isNaN(date.getTime())) return '';
  return date.toLocaleString('en-AU', {
    timeZone: 'Australia/Sydney',
    day: '2-digit', month: 'short', year: 'numeric',
    hour: '2-digit', minute: '2-digit', hour12: true,
  });
}

function fmtDateOnly(d: Date | string) {
  const date = typeof d === 'string' ? new Date(d) : d;
  return date.toLocaleDateString('en-AU', {
    timeZone: 'Australia/Sydney',
    day: '2-digit', month: 'short', year: 'numeric',
  });
}

function addBrandHeader(ws: ExcelJS.Worksheet, title: string, cols: number, dateFrom: string, dateTo: string) {
  const colLetter = String.fromCharCode(64 + cols);

  ws.addRow([`Butterfield Cookies — ${title}`]);
  const r1 = ws.lastRow!;
  ws.mergeCells(`A${r1.number}:${colLetter}${r1.number}`);
  r1.font      = { bold: true, size: 14, color: { argb: WHITE }, name: 'Calibri' };
  r1.fill      = { type: 'pattern', pattern: 'solid', fgColor: { argb: BRAND_NAVY } };
  r1.alignment = { vertical: 'middle', horizontal: 'center' };
  r1.height    = 26;

  ws.addRow([`Date Range (Australia/Sydney): ${dateFrom}  →  ${dateTo}`]);
  const r2 = ws.lastRow!;
  ws.mergeCells(`A${r2.number}:${colLetter}${r2.number}`);
  r2.font      = { size: 10, color: { argb: BRAND_NAVY }, name: 'Calibri', italic: true };
  r2.fill      = { type: 'pattern', pattern: 'solid', fgColor: { argb: LIGHT_BLUE } };
  r2.alignment = { vertical: 'middle', horizontal: 'center' };
  r2.height    = 17;

  ws.addRow([]);
}

function styleHeader(row: ExcelJS.Row) {
  row.eachCell({ includeEmpty: true }, cell => {
    cell.font      = { bold: true, color: { argb: WHITE }, name: 'Calibri', size: 11 };
    cell.fill      = { type: 'pattern', pattern: 'solid', fgColor: { argb: BRAND_BLUE } };
    cell.alignment = { vertical: 'middle', horizontal: 'center', wrapText: false };
    cell.border    = {
      top:    { style: 'thin',  color: { argb: BRAND_BLUE } },
      bottom: { style: 'thin',  color: { argb: BRAND_BLUE } },
      left:   { style: 'thin',  color: { argb: BORDER_GREY } },
      right:  { style: 'thin',  color: { argb: BORDER_GREY } },
    };
  });
  row.height = 20;
}

function styleData(row: ExcelJS.Row, isAlt: boolean) {
  row.eachCell({ includeEmpty: true }, cell => {
    cell.fill   = { type: 'pattern', pattern: 'solid', fgColor: { argb: isAlt ? LIGHT_GREY : WHITE } };
    cell.border = {
      bottom: { style: 'hair', color: { argb: BORDER_GREY } },
      left:   { style: 'hair', color: { argb: BORDER_GREY } },
      right:  { style: 'hair', color: { argb: BORDER_GREY } },
    };
    cell.font = { name: 'Calibri', size: 10 };
  });
  row.height = 16;
}

function freezeAfterHeader(ws: ExcelJS.Worksheet) {
  const headerRow = ws.lastRow?.number ?? 4;
  ws.views = [{ state: 'frozen', ySplit: headerRow }];
}

function addWorksheetWithTabColor(wb: ExcelJS.Workbook, name: string, tabColor: string) {
  const ws = wb.addWorksheet(name);
  (ws.properties as ExcelJS.WorksheetProperties & { tabColor?: { argb: string } }).tabColor = { argb: tabColor };
  return ws;
}

router.get('/reports/export', requireRole('director', 'master', 'manager'), requireManagerPermission('reports'), async (req, res) => {
  const { from, to } = req.query as { from?: string; to?: string };

  if (!from || !to) {
    return res.status(400).json({ error: 'Query params "from" and "to" are required (YYYY-MM-DD)' });
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(from) || !/^\d{4}-\d{2}-\d{2}$/.test(to)) {
    return res.status(400).json({ error: 'Invalid date format. Use YYYY-MM-DD' });
  }

  const period = parseSydneyDateRange({ from, to });
  if (period.dayCount > 366) {
    return res.status(400).json({ error: 'Export date range cannot exceed 366 days.' });
  }
  const dateFromLabel = fmtDateOnly(period.startUtc);
  const dateToLabel   = fmtDateOnly(period.endUtc);

  // Authoritative financial overview + date-bounded retail/POS orders + new customers
  const [overview, orders, newCustomers] = await Promise.all([
    getUnifiedFinancialOverview({ from: period.from, to: period.to }),
    db.select({
      id: ordersTable.id,
      orderNumber: ordersTable.orderNumber,
      userId: ordersTable.userId,
      status: ordersTable.status,
      type: ordersTable.type,
      source: ordersTable.source,
      totalCents: ordersTable.totalCents,
      discountCents: ordersTable.discountCents,
      surchargeCents: ordersTable.surchargeCents,
      tipCents: ordersTable.tipCents,
      items: ordersTable.items,
      contactName: ordersTable.contactName,
      contactEmail: ordersTable.contactEmail,
      contactPhone: ordersTable.contactPhone,
      paymentMethod: ordersTable.paymentMethod,
      paymentMethodType: ordersTable.paymentMethodType,
      stripePaymentStatus: ordersTable.stripePaymentStatus,
      createdAt: ordersTable.createdAt,
    }).from(ordersTable)
      .where(and(gte(ordersTable.createdAt, period.startUtc), lte(ordersTable.createdAt, period.endUtc)))
      .orderBy(desc(ordersTable.createdAt)),
    db.select({ id: usersTable.id, name: usersTable.name, email: usersTable.email, createdAt: usersTable.createdAt })
      .from(usersTable)
      .where(and(
        eq(usersTable.role, 'customer' as any),
        gte(usersTable.createdAt, period.startUtc),
        lte(usersTable.createdAt, period.endUtc),
      ))
      .orderBy(desc(usersTable.createdAt)),
  ]);

  // Bounded lookup: only fetch users & wholesale accounts referenced by orders in this date range
  const orderUserIds = Array.from(new Set(orders.map(o => o.userId).filter(Boolean)));
  const [referencedUsers, referencedWsAccounts] = await Promise.all([
    orderUserIds.length > 0
      ? db.select({ id: usersTable.id, name: usersTable.name, email: usersTable.email, phone: usersTable.phone })
          .from(usersTable)
          .where(inArray(usersTable.id, orderUserIds))
      : Promise.resolve([]),
    orderUserIds.length > 0
      ? db.select({ id: wholesaleAccountsTable.id, userId: wholesaleAccountsTable.userId, companyName: wholesaleAccountsTable.companyName })
          .from(wholesaleAccountsTable)
          .where(inArray(wholesaleAccountsTable.userId, orderUserIds))
      : Promise.resolve([]),
  ]);

  const userMap = Object.fromEntries(referencedUsers.map(u => [u.id, u]));
  const wsMap   = Object.fromEntries(referencedWsAccounts.map(w => [w.userId, w]));

  const enriched = orders.map(o => ({
    ...o,
    customerName:  wsMap[o.userId]?.companyName ?? o.contactName ?? userMap[o.userId]?.name ?? 'Unknown',
    customerEmail: o.contactEmail ?? userMap[o.userId]?.email ?? '',
    customerPhone: o.contactPhone ?? userMap[o.userId]?.phone ?? '',
  }));

  const activeOrders    = enriched.filter(o => isActiveOrderStatus(o.status));
  const completedOrders = enriched.filter(o => o.status === 'completed');
  const cancelledOrders = enriched.filter(o => o.status === 'cancelled');
  const refundedOrders  = enriched.filter(o => o.status === 'refunded');
  const voidedOrders    = enriched.filter(o => o.status === 'voided');
  const deliveryOrders  = enriched.filter(o => o.type === 'delivery');
  const pickupOrders    = enriched.filter(o => o.type === 'pickup');

  // Reconciled item-level sales (uses authoritative lineCents + reconciles discounts/fees/surcharges)
  const reconciledItems = aggregateReconciledItemSales(activeOrders);
  const itemSales = reconciledItems.items;

  const statusMap = new Map<string, number>();
  for (const o of enriched) statusMap.set(o.status, (statusMap.get(o.status) ?? 0) + 1);

  const STATUS_LABELS: Record<string, string> = {
    completed: 'Completed', cancelled: 'Cancelled', refunded: 'Refunded', voided: 'Voided',
    received: 'Received', being_prepared: 'Being Prepared',
    ready_for_pickup: 'Ready for Pickup', out_for_delivery: 'Out for Delivery',
    scheduled: 'Scheduled', accepted: 'Accepted',
  };

  const wb = new ExcelJS.Workbook();
  wb.creator  = 'Butterfield Cookies';
  wb.created  = new Date();
  wb.modified = new Date();

  // ─── Sheet 1: Summary (Reconciled with Finance & Home Dashboard) ──────────
  const wsSummary = addWorksheetWithTabColor(wb, 'Summary', BRAND_NAVY);
  addBrandHeader(wsSummary, 'Reconciled Financial Report', 2, dateFromLabel, dateToLabel);

  const sections: [string, string | number][] = [
    ['COLLECTED REVENUE (ALL CHANNELS)', ''],
    ['Total Collected Revenue (AUD incl. GST)', `$${fmtMoney(overview.sales.totalRevenueCents)}`],
    ['Net Revenue (AUD excl. GST)',             `$${fmtMoney(overview.sales.netRevenueCents)}`],
    ['GST Collected (10% incl.)',               `$${fmtMoney(overview.sales.gstCents)}`],
    ['Average Order Value',                     `$${fmtMoney(overview.sales.avgOrderValueCents)}`],
    ['', ''],
    ['CHANNEL BREAKDOWN', ''],
    ['POS Revenue',                             `$${fmtMoney(overview.sales.posCents)} (${overview.sales.posCount} orders)`],
    ['Retail App Revenue',                      `$${fmtMoney(overview.sales.retailAppCents)} (${overview.sales.retailAppCount} orders)`],
    ['Wholesale Paid Revenue (by paid date)',   `$${fmtMoney(overview.sales.wholesalePaidCents)} (${overview.sales.wholesalePaidCount} invoices)`],
    ['Wholesale Invoiced (orders placed)',      `$${fmtMoney(overview.sales.wholesaleInvoicedCents)} (${overview.sales.wholesaleInvoicedCount} orders)`],
    ['', ''],
    ['PAYMENT TENDERS (NO SPLIT DUPLICATION)', ''],
    ['EFTPOS / Card',                           `$${fmtMoney(overview.tenders.eftposCents)}`],
    ['Cash',                                    `$${fmtMoney(overview.tenders.cashCents)}`],
    ['Wholesale Invoices (Paid)',               `$${fmtMoney(overview.tenders.wholesaleCents)}`],
    ['Other',                                   `$${fmtMoney(overview.tenders.otherCents)}`],
    ['Split Transactions (info only, allocated above)', `${overview.tenders.splitTransactionCount} ($${fmtMoney(overview.tenders.splitTotalCents)})`],
    ['', ''],
    ['REFUNDS, VOIDS & DISCOUNTS', ''],
    ['Total Refunds (POS + App + Wholesale)',   `$${fmtMoney(overview.refunds.totalRefundCents)} (${overview.refunds.refundCount})`],
    ['Discounts Given',                         `$${fmtMoney(overview.sales.totalDiscountCents)}`],
    ['Voided Orders (excluded from revenue)',   `${voidedOrders.length} ($${fmtMoney(overview.refunds.voidCents)})`],
    ['Cancelled Orders (excluded from revenue)',`${cancelledOrders.length} ($${fmtMoney(overview.refunds.cancelCents)})`],
    ['', ''],
    ['OPERATING COSTS & RECEIVABLES', ''],
    ['Finalised Payroll (Gross + Super)',       `$${fmtMoney(overview.payroll.finalisedTotalCostCents)} (${overview.payroll.finalisedHours} hrs)`],
    ['Approved Unbatched Shifts (Est.)',        `$${fmtMoney(overview.payroll.approvedUnbatchedCostCents)} (${overview.payroll.approvedUnbatchedHours} hrs)`],
    ['Wastage & Logged Expenses',               `$${fmtMoney(overview.expenses.wastageTotalCents)} (${overview.expenses.wastageCount} logs)`],
    ['Est. Operating Margin (Ex-GST - Payroll - Wastage)', `$${fmtMoney(overview.operatingSummary.estimatedOperatingSurplusCents)}`],
    ['Wholesale Outstanding Receivables',       `$${fmtMoney(overview.receivables.totalOutstandingCents)} (${overview.receivables.unpaidInvoiceCount} unpaid)`],
    ['Wholesale Overdue Receivables',           `$${fmtMoney(overview.receivables.overdueCents)} (${overview.receivables.overdueInvoiceCount} overdue)`],
    ['', ''],
    ['RETAIL & POS ORDERS', ''],
    ['Total Orders (incl. cancelled/voided)',   enriched.length],
    ['Active Revenue Orders',                   activeOrders.length],
    ['Completed Orders',                        completedOrders.length],
    ['Delivery Orders',                         deliveryOrders.length],
    ['Pickup Orders',                           pickupOrders.length],
    ['Total Items Sold',                        reconciledItems.totalUnits],
    ['Unique Products Sold',                    itemSales.length],
    ['New Customers Registered',                newCustomers.length],
  ];

  const SECTION_KEYS = new Set([
    'COLLECTED REVENUE (ALL CHANNELS)',
    'CHANNEL BREAKDOWN',
    'PAYMENT TENDERS (NO SPLIT DUPLICATION)',
    'REFUNDS, VOIDS & DISCOUNTS',
    'OPERATING COSTS & RECEIVABLES',
    'RETAIL & POS ORDERS',
  ]);
  for (const [label, value] of sections) {
    const row = wsSummary.addRow([label, value]);
    if (SECTION_KEYS.has(label as string)) {
      row.getCell(1).font = { bold: true, size: 11, name: 'Calibri', color: { argb: BRAND_NAVY } };
      row.fill            = { type: 'pattern', pattern: 'solid', fgColor: { argb: LIGHT_BLUE } };
      row.height          = 18;
      wsSummary.mergeCells(`A${row.number}:B${row.number}`);
    } else if (label === '') {
      row.height = 6;
    } else {
      row.getCell(1).font      = { name: 'Calibri', size: 10, color: { argb: 'FF333333' } };
      row.getCell(2).font      = { bold: true, name: 'Calibri', size: 10 };
      row.getCell(2).alignment = { horizontal: 'right' };
      row.eachCell({ includeEmpty: true }, c => {
        c.border = { bottom: { style: 'hair', color: { argb: BORDER_GREY } } };
      });
    }
  }
  wsSummary.getColumn(1).width = 48;
  wsSummary.getColumn(2).width = 28;

  // ─── Sheet 2: Item Sales (Reconciled to Retail + POS Order Revenue) ───────
  const wsItems = addWorksheetWithTabColor(wb, 'Item Sales', BRAND_BLUE);
  addBrandHeader(wsItems, 'Item Sales (Reconciled)', 4, dateFromLabel, dateToLabel);

  const itemHdr = wsItems.addRow(['Item Name', 'Add-ons / Options', 'Qty Sold', 'Line Revenue (AUD)']);
  styleHeader(itemHdr);
  freezeAfterHeader(wsItems);

  for (const [i, item] of itemSales.entries()) {
    const row = wsItems.addRow([
      item.name,
      item.addons.join(', ') || '—',
      item.units,
      parseFloat(fmtMoney(item.revenueCents)),
    ]);
    styleData(row, i % 2 === 1);
    row.getCell(3).alignment = { horizontal: 'center' };
    row.getCell(4).numFmt    = '"$"#,##0.00';
    row.getCell(4).alignment = { horizontal: 'right' };
  }

  // Reconciliation footer so item lines reconcile to retail/POS order revenue
  const reconRows: Array<[string, string | number, number, boolean]> = [
    ['Gross Item Subtotal', '', reconciledItems.grossItemSubtotalCents, false],
    ['Less: Order Discounts', '', -reconciledItems.totalDiscountCents, false],
    ['Plus: Surcharges', '', reconciledItems.totalSurchargeCents, false],
    ['Plus: Tips', '', reconciledItems.totalTipCents, false],
    ['Plus: Delivery Fees & Adjustments', '', reconciledItems.feesAndAdjustmentsCents, false],
    ['RECONCILED RETAIL & POS ORDER REVENUE', reconciledItems.totalUnits, reconciledItems.orderRevenueCents, true],
  ];
  wsItems.addRow([]);
  for (const [label, qtyVal, cents, isBold] of reconRows) {
    const row = wsItems.addRow([label, '', qtyVal, parseFloat(fmtMoney(cents))]);
    row.font = { bold: isBold, name: 'Calibri', size: 10 };
    if (isBold) {
      row.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: LIGHT_BLUE } };
    }
    row.getCell(3).alignment = { horizontal: 'center' };
    row.getCell(4).numFmt    = '"$"#,##0.00';
    row.getCell(4).alignment = { horizontal: 'right' };
  }

  wsItems.getColumn(1).width = 40;
  wsItems.getColumn(2).width = 28;
  wsItems.getColumn(3).width = 13;
  wsItems.getColumn(4).width = 20;

  // ─── Sheet 3: Order Types ─────────────────────────────────────────────────
  const wsTypes = addWorksheetWithTabColor(wb, 'Order Types', 'FF22C55E');
  addBrandHeader(wsTypes, 'Order Types', 3, dateFromLabel, dateToLabel);

  const typeHdr = wsTypes.addRow(['Order Type', 'Active Count', 'Revenue (AUD)']);
  styleHeader(typeHdr);
  freezeAfterHeader(wsTypes);

  const typeBreakdown = [
    { label: 'Delivery', orders: deliveryOrders.filter(o => isActiveOrderStatus(o.status)) },
    { label: 'Pickup',   orders: pickupOrders.filter(o => isActiveOrderStatus(o.status))   },
  ];
  for (const [i, tb] of typeBreakdown.entries()) {
    const rev = tb.orders.reduce((s, o) => s + (o.totalCents ?? 0), 0);
    const row = wsTypes.addRow([tb.label, tb.orders.length, parseFloat(fmtMoney(rev))]);
    styleData(row, i % 2 === 1);
    row.getCell(2).alignment = { horizontal: 'center' };
    row.getCell(3).numFmt    = '"$"#,##0.00';
    row.getCell(3).alignment = { horizontal: 'right' };
  }
  wsTypes.getColumn(1).width = 18;
  wsTypes.getColumn(2).width = 14;
  wsTypes.getColumn(3).width = 18;

  // ─── Sheet 4: Order Status ────────────────────────────────────────────────
  const wsStatus = addWorksheetWithTabColor(wb, 'Order Status', 'FFF59E0B');
  addBrandHeader(wsStatus, 'Order Status', 2, dateFromLabel, dateToLabel);

  const statusHdr = wsStatus.addRow(['Status', 'Count']);
  styleHeader(statusHdr);
  freezeAfterHeader(wsStatus);

  const statusEntries = Array.from(statusMap.entries()).sort((a, b) => b[1] - a[1]);
  for (const [i, [status, cnt]] of statusEntries.entries()) {
    const row = wsStatus.addRow([STATUS_LABELS[status] ?? status, cnt]);
    styleData(row, i % 2 === 1);
    row.getCell(2).alignment = { horizontal: 'center' };
  }
  wsStatus.getColumn(1).width = 22;
  wsStatus.getColumn(2).width = 12;

  // ─── Sheet 5: New Customers ───────────────────────────────────────────────
  const wsCust = addWorksheetWithTabColor(wb, 'New Customers', 'FF8B5CF6');
  addBrandHeader(wsCust, 'New Customers', 3, dateFromLabel, dateToLabel);

  const custHdr = wsCust.addRow(['Name', 'Email', 'Registered']);
  styleHeader(custHdr);
  freezeAfterHeader(wsCust);

  if (newCustomers.length === 0) {
    wsCust.addRow(['No new customers in this date range', '', '']);
  } else {
    for (const [i, c] of newCustomers.entries()) {
      const row = wsCust.addRow([c.name ?? '', c.email, fmtDateTime(c.createdAt)]);
      styleData(row, i % 2 === 1);
    }
  }
  wsCust.getColumn(1).width = 28;
  wsCust.getColumn(2).width = 34;
  wsCust.getColumn(3).width = 24;

  // ─── Sheet 6: Detailed Orders ─────────────────────────────────────────────
  const wsOrders = addWorksheetWithTabColor(wb, 'Detailed Orders', 'FFD20001');
  addBrandHeader(wsOrders, 'Detailed Orders', 11, dateFromLabel, dateToLabel);

  const ordHdr = wsOrders.addRow([
    'Order #', 'Channel', 'Customer', 'Email', 'Phone',
    'Date & Time', 'Type', 'Status',
    'Items', 'Total (AUD)', 'Payment',
  ]);
  styleHeader(ordHdr);
  freezeAfterHeader(wsOrders);

  for (const [i, o] of enriched.entries()) {
    const items   = Array.isArray(o.items) ? o.items as any[] : [];
    const itemStr = items.map((it: any) => {
      const name = ((it?.name ?? it?.productName ?? it?.title ?? '') as string).trim() || 'Item';
      const qty  = it?.quantity ?? 1;
      return `${name} ×${qty}`;
    }).join('\n');

    const row = wsOrders.addRow([
      o.orderNumber ?? o.id.slice(-8).toUpperCase(),
      o.source === 'pos' ? 'POS' : 'App',
      o.customerName,
      o.customerEmail,
      o.customerPhone,
      fmtDateTime(o.createdAt),
      o.type.charAt(0).toUpperCase() + o.type.slice(1),
      STATUS_LABELS[o.status] ?? o.status,
      itemStr,
      parseFloat(fmtMoney(o.totalCents)),
      o.paymentMethod ?? o.paymentMethodType ?? o.stripePaymentStatus ?? 'Unknown',
    ]);
    styleData(row, i % 2 === 1);
    row.getCell(9).alignment  = { wrapText: true, vertical: 'top' };
    row.getCell(10).numFmt    = '"$"#,##0.00';
    row.getCell(10).alignment = { horizontal: 'right' };
    row.height = Math.min(80, Math.max(16, items.length * 16));
  }

  wsOrders.getColumn(1).width  = 14;
  wsOrders.getColumn(2).width  = 10;
  wsOrders.getColumn(3).width  = 24;
  wsOrders.getColumn(4).width  = 28;
  wsOrders.getColumn(5).width  = 16;
  wsOrders.getColumn(6).width  = 22;
  wsOrders.getColumn(7).width  = 12;
  wsOrders.getColumn(8).width  = 16;
  wsOrders.getColumn(9).width  = 38;
  wsOrders.getColumn(10).width = 14;
  wsOrders.getColumn(11).width = 14;

  const filename = `butterfield-report-${period.from}-to-${period.to}.xlsx`;
  res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
  res.setHeader('Cache-Control', 'no-cache');

  await wb.xlsx.write(res);
  return res.end();
});

export default router;
