import {
  db,
  ordersTable,
  wholesaleOrdersTable,
  wholesaleAccountsTable,
  usersTable,
  posOrderRefundsTable,
} from '@workspace/db';
import { and, desc, gte, inArray, lte, sql } from 'drizzle-orm';
import { normalizeSplitPayments, type SplitTenderMethod } from './registers.js';
import { syncWholesaleInvoiceStatuses } from './stripeWholesaleInvoices.js';
import { formatInvoiceNumber } from './formatInvoiceNumber.js';

export type OrderChannel = 'app' | 'pos' | 'wholesale';

export type OrderPaymentStatus =
  | 'paid'
  | 'unpaid'
  | 'overdue'
  | 'pending'
  | 'pay_at_pickup'
  | 'free'
  | 'refunded'
  | 'partially_refunded'
  | 'voided';

export interface OrderTransactionEntry {
  id: string;
  kind: 'payment' | 'split_tender' | 'refund' | 'void' | 'credit_memo' | 'invoice';
  method: string;
  amountCents: number;
  status: string;
  reference: string | null;
  timestamp: string | null;
  note: string | null;
}

export interface UnifiedOrder {
  id: string;
  orderNumber: string | null;
  userId: string;
  storeId: string | null;
  channel: OrderChannel;
  orderSource: 'customer' | 'pos' | 'wholesale';
  source: string | null;
  type: string;
  deliveryType?: string | null;
  /** Authoritative raw status column (preserved for status transition endpoints). */
  status: string;
  /** Canonical fulfilment status separated from payment state. */
  fulfilmentStatus: string;
  fulfilmentLabel: string;
  /** Canonical payment status separated from fulfilment state. */
  paymentStatus: OrderPaymentStatus;
  paymentLabel: string;
  paymentMethod: string;
  countsTowardRevenue: boolean;
  totalCents: number;
  discountCents: number;
  deliveryFeeCents: number;
  tipCents: number;
  surchargeCents: number;
  refundedCents: number;
  items: any[];
  notes: string | null;
  cancelReason: string | null;
  createdAt: string;
  updatedAt: string;
  scheduledFor: string | null;
  scheduledDate: string | null;
  tableNumber: string | null;
  customerName: string | null;
  customerEmail: string | null;
  customerPhone: string | null;
  contactName: string | null;
  contactPhone: string | null;
  deliveryAddress: string | null;
  companyAbn: string | null;
  operatorName: string | null;
  // Payment & invoice metadata
  stripePaymentIntentId: string | null;
  stripePaymentStatus: string | null;
  paymentMethodType: string | null;
  splitPayments: Array<{ method: SplitTenderMethod; amountCents: number }> | null;
  isPaid: boolean | null;
  paidAt: string | null;
  paymentReference: string | null;
  invoiceNumber: string | null;
  invoiceStatus: string | null;
  invoiceDueDate: string | null;
  invoiceUrl: string | null;
  invoicePdfUrl: string | null;
  stripeInvoiceId: string | null;
  poReference: string | null;
  receiptEmailSentAt: string | null;
  // Loyalty & modification metadata
  loyaltyPointsEarned: number;
  loyaltyPointsUsed: number;
  originalItems?: any[] | null;
  modifiedItems?: any[] | null;
  modificationReason?: string | null;
  modificationExpiresAt?: string | null;
  modificationTotalDeltaCents?: number | null;
  editHistory?: any[];
  creditMemos?: any[];
  /** Unified transaction and payment history entries for the order detail view. */
  transactions: OrderTransactionEntry[];
}

export interface UnifiedOrdersSummary {
  totalCount: number;
  revenueOrderCount: number;
  excludedOrderCount: number;
  totalRevenueCents: number;
  byChannel: Record<OrderChannel, { count: number; revenueOrderCount: number; revenueCents: number }>;
}

export interface UnifiedOrdersQueryFilters {
  channel?: 'all' | OrderChannel;
  status?: string | null;
  paymentStatus?: string | null;
  date?: string | null;
  from?: string | null;
  to?: string | null;
  search?: string | null;
  limit?: number;
  offset?: number;
  includePos?: boolean;
  includeWholesale?: boolean;
}

export const EXCLUDED_REVENUE_STATUSES = ['cancelled', 'refunded', 'voided'] as const;
const EXCLUDED_REVENUE_STATUS_SET = new Set<string>(EXCLUDED_REVENUE_STATUSES);

export function isOrderExcludedFromRevenue(status: string | null | undefined): boolean {
  return EXCLUDED_REVENUE_STATUS_SET.has(String(status ?? '').toLowerCase());
}

const FULFILMENT_LABELS: Record<string, string> = {
  received: 'Pending',
  scheduled: 'Scheduled',
  accepted: 'Confirmed',
  pending_customer_approval: 'Awaiting Approval',
  being_prepared: 'Preparing',
  ready_for_pickup: 'Ready',
  out_for_delivery: 'Out for Delivery',
  completed: 'Completed',
  cancelled: 'Cancelled',
  voided: 'Voided',
  pending: 'Pending',
  confirmed: 'Confirmed',
  processing: 'Processing',
  dispatched: 'Dispatched',
  delivered: 'Delivered',
};

const PAYMENT_LABELS: Record<OrderPaymentStatus, string> = {
  paid: 'Paid',
  unpaid: 'Unpaid',
  overdue: 'Overdue',
  pending: 'Pending',
  pay_at_pickup: 'Pay at Pickup',
  free: 'Free',
  refunded: 'Refunded',
  partially_refunded: 'Partial Refund',
  voided: 'Voided',
};

export function getFulfilmentLabel(status: string): string {
  return FULFILMENT_LABELS[status] ?? status.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
}

export function getPaymentLabel(paymentStatus: OrderPaymentStatus): string {
  return PAYMENT_LABELS[paymentStatus] ?? paymentStatus;
}

// ── POS Split-Payment Integrity Validation ──────────────────────────────────

export type SplitPaymentValidationResult =
  | {
      ok: true;
      splits: Array<{
        method: SplitTenderMethod;
        amountCents: number;
        linklySessionId?: string | null;
        confirmed?: boolean;
      }>;
      totalAllocatedCents: number;
    }
  | {
      ok: false;
      code: 'INVALID_SPLIT_PAYMENT' | 'INSUFFICIENT_PAYMENT' | 'OVER_ALLOCATED_PAYMENT';
      error: string;
    };

export function validatePosSplitPayments(
  orderTotalCents: number,
  rawSplitPayments: unknown,
): SplitPaymentValidationResult {
  if (!Array.isArray(rawSplitPayments) || rawSplitPayments.length === 0) {
    return {
      ok: false,
      code: 'INVALID_SPLIT_PAYMENT',
      error: 'Split payments require at least one payment component.',
    };
  }

  const sanitized: Array<{
    method: SplitTenderMethod;
    amountCents: number;
    linklySessionId?: string | null;
    confirmed?: boolean;
  }> = [];

  for (const part of rawSplitPayments) {
    const rawMethod = part && typeof part === 'object' ? String((part as any).method ?? '').toLowerCase() : '';
    const method = rawMethod === 'card' ? 'eftpos' : rawMethod;
    const rawAmount = part && typeof part === 'object' ? Number((part as any).amountCents ?? 0) : 0;
    const amountCents = Math.round(rawAmount);

    if (!['cash', 'eftpos', 'other'].includes(method) || !Number.isFinite(rawAmount) || amountCents <= 0) {
      return {
        ok: false,
        code: 'INVALID_SPLIT_PAYMENT',
        error: 'Each split payment must have a valid method (cash, eftpos, or other) and positive amount.',
      };
    }

    sanitized.push({
      method: method as SplitTenderMethod,
      amountCents,
      ...(typeof (part as any).linklySessionId === 'string' && (part as any).linklySessionId
        ? { linklySessionId: (part as any).linklySessionId }
        : {}),
      ...((part as any).confirmed === true ? { confirmed: true } : {}),
    });
  }

  const expectedTotal = Math.max(0, Math.round(orderTotalCents));
  const totalAllocatedCents = sanitized.reduce((sum, p) => sum + p.amountCents, 0);

  if (totalAllocatedCents < expectedTotal) {
    return {
      ok: false,
      code: 'INSUFFICIENT_PAYMENT',
      error: 'Split payments must cover the full order total before completing the order.',
    };
  }

  if (totalAllocatedCents > expectedTotal) {
    return {
      ok: false,
      code: 'OVER_ALLOCATED_PAYMENT',
      error: 'Split payment allocations cannot exceed the order total.',
    };
  }

  return { ok: true, splits: sanitized, totalAllocatedCents };
}

// ── Per-Channel Status Derivation ───────────────────────────────────────────

function toIsoString(val: Date | string | null | undefined): string | null {
  if (!val) return null;
  if (val instanceof Date) return val.toISOString();
  const d = new Date(val);
  return Number.isNaN(d.getTime()) ? String(val) : d.toISOString();
}

export function deriveAppOrderStatuses(order: {
  status: string;
  totalCents: number;
  stripePaymentStatus?: string | null;
  paymentMethodType?: string | null;
  stripePaymentIntentId?: string | null;
}): {
  fulfilmentStatus: string;
  fulfilmentLabel: string;
  paymentStatus: OrderPaymentStatus;
  paymentLabel: string;
  paymentMethod: string;
  countsTowardRevenue: boolean;
} {
  const rawStatus = String(order.status ?? 'received').toLowerCase();
  const rawPay = String(order.stripePaymentStatus ?? '').toLowerCase();

  // Separate fulfilment from payment: a refunded order was cancelled/returned on fulfilment
  const fulfilmentStatus = rawStatus === 'refunded' ? 'cancelled' : rawStatus;

  let paymentStatus: OrderPaymentStatus;
  if (rawStatus === 'refunded' || rawPay === 'refunded') {
    paymentStatus = 'refunded';
  } else if (rawStatus === 'voided') {
    paymentStatus = 'voided';
  } else if (rawPay === 'free' || Number(order.totalCents ?? 0) === 0) {
    paymentStatus = 'free';
  } else if (rawPay === 'pay_at_pickup') {
    paymentStatus = rawStatus === 'completed' ? 'paid' : 'pay_at_pickup';
  } else if (rawPay === 'paid' || rawPay === 'succeeded') {
    paymentStatus = 'paid';
  } else if (rawStatus === 'cancelled') {
    paymentStatus = order.stripePaymentIntentId ? 'refunded' : 'voided';
  } else {
    paymentStatus = 'pending';
  }

  const paymentMethod = rawPay === 'pay_at_pickup'
    ? 'pay_at_pickup'
    : rawPay === 'free' || Number(order.totalCents ?? 0) === 0
    ? 'free'
    : (order.paymentMethodType || 'card');

  return {
    fulfilmentStatus,
    fulfilmentLabel: getFulfilmentLabel(fulfilmentStatus),
    paymentStatus,
    paymentLabel: getPaymentLabel(paymentStatus),
    paymentMethod,
    countsTowardRevenue: !isOrderExcludedFromRevenue(rawStatus),
  };
}

export function derivePosOrderStatuses(
  order: {
    status: string;
    totalCents: number;
    paymentMethod?: string | null;
    splitPayments?: unknown;
  },
  refundedTotalCents = 0,
): {
  fulfilmentStatus: string;
  fulfilmentLabel: string;
  paymentStatus: OrderPaymentStatus;
  paymentLabel: string;
  paymentMethod: string;
  countsTowardRevenue: boolean;
} {
  const rawStatus = String(order.status ?? 'completed').toLowerCase();
  const normalizedSplits = normalizeSplitPayments(order.splitPayments);
  const rawMethod = String(order.paymentMethod ?? 'eftpos').toLowerCase();
  const paymentMethod =
    rawMethod === 'split' || normalizedSplits.length > 1
      ? 'split'
      : rawMethod === 'card'
      ? 'eftpos'
      : rawMethod || 'eftpos';

  const fulfilmentStatus = rawStatus === 'refunded' ? 'completed' : rawStatus;

  let paymentStatus: OrderPaymentStatus;
  if (rawStatus === 'voided') {
    paymentStatus = 'voided';
  } else if (rawStatus === 'refunded') {
    paymentStatus = 'refunded';
  } else if (rawStatus === 'cancelled') {
    paymentStatus = 'voided';
  } else if (refundedTotalCents > 0 && refundedTotalCents < Number(order.totalCents ?? 0)) {
    paymentStatus = 'partially_refunded';
  } else if (Number(order.totalCents ?? 0) === 0) {
    paymentStatus = 'free';
  } else {
    paymentStatus = 'paid';
  }

  return {
    fulfilmentStatus,
    fulfilmentLabel: getFulfilmentLabel(fulfilmentStatus),
    paymentStatus,
    paymentLabel: getPaymentLabel(paymentStatus),
    paymentMethod,
    countsTowardRevenue: !isOrderExcludedFromRevenue(rawStatus),
  };
}

export function deriveWholesaleOrderStatuses(
  order: {
    status: string;
    totalCents: number;
    isPaid?: boolean | null;
    stripePaymentStatus?: string | null;
    invoiceStatus?: string | null;
    invoiceDueDate?: string | Date | null;
    refundedCents?: number | null;
    paymentMethodType?: string | null;
  },
  now: Date = new Date(),
): {
  fulfilmentStatus: string;
  fulfilmentLabel: string;
  paymentStatus: OrderPaymentStatus;
  paymentLabel: string;
  paymentMethod: string;
  countsTowardRevenue: boolean;
} {
  const rawStatus = String(order.status ?? 'pending').toLowerCase();
  const invStatus = String(order.invoiceStatus ?? '').toLowerCase();
  const stripePay = String(order.stripePaymentStatus ?? '').toLowerCase();
  const refundedCents = Number(order.refundedCents ?? 0);
  const totalCents = Number(order.totalCents ?? 0);

  // Separate fulfilment from payment: legacy payment flow wrote status='paid'
  const fulfilmentStatus =
    rawStatus === 'paid'
      ? 'delivered'
      : rawStatus === 'refunded'
      ? 'cancelled'
      : rawStatus;

  const isPaid = !!(order.isPaid || stripePay === 'paid' || invStatus === 'paid' || rawStatus === 'paid');

  let paymentStatus: OrderPaymentStatus;
  if (rawStatus === 'refunded' || (refundedCents > 0 && refundedCents >= totalCents && totalCents > 0)) {
    paymentStatus = 'refunded';
  } else if (rawStatus === 'voided' || invStatus === 'void' || invStatus === 'voided') {
    paymentStatus = 'voided';
  } else if (rawStatus === 'cancelled') {
    paymentStatus = isPaid ? 'refunded' : 'voided';
  } else if (refundedCents > 0 && refundedCents < totalCents) {
    paymentStatus = 'partially_refunded';
  } else if (isPaid) {
    paymentStatus = 'paid';
  } else if (invStatus === 'overdue') {
    paymentStatus = 'overdue';
  } else if (order.invoiceDueDate && new Date(order.invoiceDueDate) < now) {
    paymentStatus = 'overdue';
  } else {
    paymentStatus = 'unpaid';
  }

  const paymentMethod = order.paymentMethodType || 'invoice';

  return {
    fulfilmentStatus,
    fulfilmentLabel: getFulfilmentLabel(fulfilmentStatus),
    paymentStatus,
    paymentLabel: getPaymentLabel(paymentStatus),
    paymentMethod,
    countsTowardRevenue: !isOrderExcludedFromRevenue(rawStatus),
  };
}

// ── Transaction History Builders ────────────────────────────────────────────

function buildAppTransactions(order: any, paymentStatus: OrderPaymentStatus, paymentMethod: string): OrderTransactionEntry[] {
  const entries: OrderTransactionEntry[] = [];
  const createdAt = toIsoString(order.createdAt);
  const updatedAt = toIsoString(order.updatedAt);

  entries.push({
    id: `${order.id}:payment`,
    kind: 'payment',
    method: paymentMethod,
    amountCents: Number(order.totalCents ?? 0),
    status: paymentStatus === 'refunded' ? 'paid' : paymentStatus,
    reference: order.stripePaymentIntentId ?? null,
    timestamp: createdAt,
    note: paymentMethod === 'pay_at_pickup'
      ? 'Pay at pickup'
      : paymentMethod === 'free'
      ? 'Complimentary / reward order'
      : 'Online card payment',
  });

  if (paymentStatus === 'refunded') {
    entries.push({
      id: `${order.id}:refund`,
      kind: 'refund',
      method: paymentMethod,
      amountCents: Number(order.totalCents ?? 0),
      status: 'refunded',
      reference: order.stripePaymentIntentId ?? null,
      timestamp: updatedAt,
      note: order.cancelReason ?? 'Order refunded',
    });
  } else if (paymentStatus === 'voided') {
    entries.push({
      id: `${order.id}:void`,
      kind: 'void',
      method: paymentMethod,
      amountCents: Number(order.totalCents ?? 0),
      status: 'voided',
      reference: null,
      timestamp: updatedAt,
      note: order.cancelReason ?? 'Order cancelled',
    });
  }

  return entries;
}

function buildPosTransactions(
  order: any,
  paymentStatus: OrderPaymentStatus,
  paymentMethod: string,
  posRefundRows: Array<{
    id: string;
    refundAmountCents: number;
    refundMethod: string;
    reason: string | null;
    isVoid: boolean;
    createdAt: Date | string;
  }>,
): OrderTransactionEntry[] {
  const entries: OrderTransactionEntry[] = [];
  const createdAt = toIsoString(order.createdAt);
  const normalizedSplits = normalizeSplitPayments(order.splitPayments);

  if (normalizedSplits.length > 0) {
    normalizedSplits.forEach((part, idx) => {
      entries.push({
        id: `${order.id}:split:${idx}`,
        kind: 'split_tender',
        method: part.method,
        amountCents: part.amountCents,
        status: 'paid',
        reference: (Array.isArray(order.splitPayments) ? (order.splitPayments[idx] as any)?.linklySessionId : null) ?? null,
        timestamp: createdAt,
        note: `Split tender #${idx + 1}`,
      });
    });
  } else {
    entries.push({
      id: `${order.id}:payment`,
      kind: 'payment',
      method: paymentMethod,
      amountCents: Number(order.totalCents ?? 0),
      status: paymentStatus === 'voided' ? 'voided' : 'paid',
      reference: order.stripePaymentIntentId ?? order.invoiceNumber ?? null,
      timestamp: createdAt,
      note: 'POS terminal payment',
    });
  }

  for (const ref of posRefundRows) {
    entries.push({
      id: ref.id,
      kind: ref.isVoid ? 'void' : 'refund',
      method: ref.refundMethod,
      amountCents: Number(ref.refundAmountCents ?? 0),
      status: ref.isVoid ? 'voided' : 'refunded',
      reference: null,
      timestamp: toIsoString(ref.createdAt),
      note: ref.reason ?? (ref.isVoid ? 'POS void' : 'POS refund'),
    });
  }

  // Fallback entry when a director voided/refunded from Director Portal without a pos_order_refunds row
  if (posRefundRows.length === 0 && (paymentStatus === 'refunded' || paymentStatus === 'voided')) {
    entries.push({
      id: `${order.id}:${paymentStatus}`,
      kind: paymentStatus === 'voided' ? 'void' : 'refund',
      method: paymentMethod,
      amountCents: Number(order.totalCents ?? 0),
      status: paymentStatus,
      reference: null,
      timestamp: toIsoString(order.updatedAt),
      note: order.notes ?? (paymentStatus === 'voided' ? 'Voided from Director Orders' : 'Refunded from Director Orders'),
    });
  }

  return entries;
}

function buildWholesaleTransactions(order: any, paymentStatus: OrderPaymentStatus): OrderTransactionEntry[] {
  const entries: OrderTransactionEntry[] = [];
  const invoiceNum = formatInvoiceNumber(order);
  entries.push({
    id: `${order.id}:invoice`,
    kind: 'invoice',
    method: 'invoice',
    amountCents: Number(order.totalCents ?? 0),
    status: paymentStatus,
    reference: invoiceNum,
    timestamp: toIsoString(order.createdAt),
    note: order.invoiceDueDate ? `Due ${order.invoiceDueDate}` : 'Wholesale invoice issued',
  });

  if (order.isPaid || paymentStatus === 'paid') {
    entries.push({
      id: `${order.id}:paid`,
      kind: 'payment',
      method: order.paymentMethodType || (order.stripePaymentIntentId ? 'card' : 'bank_transfer'),
      amountCents: Number(order.totalCents ?? 0),
      status: 'paid',
      reference: order.paymentReference ?? order.stripePaymentIntentId ?? null,
      timestamp: toIsoString(order.paidAt ?? order.updatedAt),
      note: order.paymentReference ? `Ref: ${order.paymentReference}` : 'Invoice settled',
    });
  }

  const creditMemos = Array.isArray(order.creditMemos) ? order.creditMemos : [];
  creditMemos.forEach((memo: any, idx: number) => {
    entries.push({
      id: `${order.id}:credit:${idx}`,
      kind: 'credit_memo',
      method: 'credit',
      amountCents: Number(memo?.amountCents ?? memo?.creditCents ?? 0),
      status: 'refunded',
      reference: memo?.id ?? null,
      timestamp: toIsoString(memo?.createdAt ?? order.updatedAt),
      note: memo?.reason ?? 'Wholesale credit memo',
    });
  });

  if (creditMemos.length === 0 && Number(order.refundedCents ?? 0) > 0) {
    entries.push({
      id: `${order.id}:refund`,
      kind: 'refund',
      method: 'invoice',
      amountCents: Number(order.refundedCents),
      status: 'refunded',
      reference: null,
      timestamp: toIsoString(order.updatedAt),
      note: order.cancelReason ?? 'Wholesale refund',
    });
  }

  return entries;
}

// ── Sydney Date Bounds Helper ───────────────────────────────────────────────

function sydneyDayBoundsUtc(dateStr: string): { startUtc: Date; endUtc: Date } | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return null;
  const [y, m, d] = dateStr.split('-').map(Number);
  const probe = new Date(Date.UTC(y!, m! - 1, d!, 2, 0, 0));
  const sydHour = parseInt(
    new Intl.DateTimeFormat('en-AU', {
      timeZone: 'Australia/Sydney',
      hour: 'numeric',
      hour12: false,
    }).format(probe),
    10,
  );
  const offsetHours = sydHour - 2;
  const startUtc = new Date(Date.UTC(y!, m! - 1, d!, -offsetHours, 0, 0));
  const endUtc = new Date(startUtc.getTime() + 86_400_000 - 1);
  return { startUtc, endUtc };
}

// ── Summary Computation (Single Source of Truth) ────────────────────────────

export function computeUnifiedOrdersSummary(orders: UnifiedOrder[]): UnifiedOrdersSummary {
  const byChannel: UnifiedOrdersSummary['byChannel'] = {
    app: { count: 0, revenueOrderCount: 0, revenueCents: 0 },
    pos: { count: 0, revenueOrderCount: 0, revenueCents: 0 },
    wholesale: { count: 0, revenueOrderCount: 0, revenueCents: 0 },
  };

  let revenueOrderCount = 0;
  let excludedOrderCount = 0;
  let totalRevenueCents = 0;

  for (const order of orders) {
    const bucket = byChannel[order.channel];
    bucket.count += 1;
    if (order.countsTowardRevenue) {
      revenueOrderCount += 1;
      totalRevenueCents += Number(order.totalCents ?? 0);
      bucket.revenueOrderCount += 1;
      bucket.revenueCents += Number(order.totalCents ?? 0);
    } else {
      excludedOrderCount += 1;
    }
  }

  return {
    totalCount: orders.length,
    revenueOrderCount,
    excludedOrderCount,
    totalRevenueCents,
    byChannel,
  };
}

// ── Canonical Query Service ─────────────────────────────────────────────────

export async function queryUnifiedOrders(
  filters: UnifiedOrdersQueryFilters = {},
): Promise<{
  data: UnifiedOrder[];
  summary: UnifiedOrdersSummary;
  pagination: { total: number; limit: number; offset: number; hasMore: boolean };
}> {
  const channelFilter = filters.channel ?? 'all';
  const includeApp = channelFilter === 'all' || channelFilter === 'app';
  const includePos = (filters.includePos ?? true) && (channelFilter === 'all' || channelFilter === 'pos');
  const includeWholesale = (filters.includeWholesale ?? true) && (channelFilter === 'all' || channelFilter === 'wholesale');
  const limit = Math.min(Math.max(1, Number(filters.limit ?? 300) || 300), 500);
  const offset = Math.max(0, Math.floor(Number(filters.offset ?? 0) || 0));
  const fetchLimit = Math.min(limit + offset, 500);

  // Date bounds (Sydney-local YYYY-MM-DD)
  let rangeStart: Date | null = null;
  let rangeEnd: Date | null = null;
  if (filters.date) {
    const bounds = sydneyDayBoundsUtc(filters.date.trim());
    if (bounds) {
      rangeStart = bounds.startUtc;
      rangeEnd = bounds.endUtc;
    }
  } else {
    if (filters.from) {
      const b = sydneyDayBoundsUtc(filters.from.trim());
      if (b) rangeStart = b.startUtc;
    }
    if (filters.to) {
      const b = sydneyDayBoundsUtc(filters.to.trim());
      if (b) rangeEnd = b.endUtc;
    }
  }

  // Push date range bounds directly into SQL so historical date queries don't miss older orders
  const appConds = [sql`(source IS NULL OR source != 'pos')`];
  const posConds = [sql`source = 'pos'`];
  const wsConds: any[] = [];
  if (rangeStart) {
    appConds.push(gte(ordersTable.createdAt, rangeStart));
    posConds.push(gte(ordersTable.createdAt, rangeStart));
    wsConds.push(gte(wholesaleOrdersTable.createdAt, rangeStart));
  }
  if (rangeEnd) {
    appConds.push(lte(ordersTable.createdAt, rangeEnd));
    posConds.push(lte(ordersTable.createdAt, rangeEnd));
    wsConds.push(lte(wholesaleOrdersTable.createdAt, rangeEnd));
  }

  const [appRows, posRows, wholesaleRows] = await Promise.all([
    includeApp
      ? db
          .select()
          .from(ordersTable)
          .where(and(...appConds))
          .orderBy(desc(ordersTable.createdAt))
          .limit(fetchLimit)
      : Promise.resolve([]),
    includePos
      ? db
          .select()
          .from(ordersTable)
          .where(and(...posConds))
          .orderBy(desc(ordersTable.createdAt))
          .limit(fetchLimit)
      : Promise.resolve([]),
    includeWholesale
      ? db
          .select()
          .from(wholesaleOrdersTable)
          .where(wsConds.length > 0 ? and(...wsConds) : undefined)
          .orderBy(desc(wholesaleOrdersTable.createdAt))
          .limit(Math.min(fetchLimit, 300))
      : Promise.resolve([]),
  ]);

  // Bounded lookups: only fetch users and wholesale accounts referenced by the returned orders
  const referencedUserIds = Array.from(
    new Set([
      ...appRows.map((o) => o.userId),
      ...appRows.map((o) => o.processedByUserId),
      ...posRows.map((o) => o.userId),
      ...posRows.map((o) => o.staffUserId),
      ...wholesaleRows.map((wo) => wo.userId),
    ].filter((id): id is string => Boolean(id))),
  );
  const referencedWsUserIds = Array.from(
    new Set(wholesaleRows.map((wo) => wo.userId).filter((id): id is string => Boolean(id))),
  );

  const [referencedUsers, wsAccounts, syncedWholesaleMap, posRefundRows] = await Promise.all([
    referencedUserIds.length > 0
      ? db
          .select({
            id: usersTable.id,
            name: usersTable.name,
            email: usersTable.email,
            phone: usersTable.phone,
          })
          .from(usersTable)
          .where(inArray(usersTable.id, referencedUserIds))
      : Promise.resolve([]),
    referencedWsUserIds.length > 0
      ? db
          .select({
            id: wholesaleAccountsTable.id,
            userId: wholesaleAccountsTable.userId,
            companyName: wholesaleAccountsTable.companyName,
            abn: wholesaleAccountsTable.abn,
            deliveryAddress: wholesaleAccountsTable.deliveryAddress,
          })
          .from(wholesaleAccountsTable)
          .where(inArray(wholesaleAccountsTable.userId, referencedWsUserIds))
      : Promise.resolve([]),
    includeWholesale && wholesaleRows.length > 0
      ? syncWholesaleInvoiceStatuses(wholesaleRows.map((o) => o.id)).catch(() => ({} as Record<string, any>))
      : Promise.resolve({} as Record<string, any>),
    includePos && posRows.length > 0
      ? db
          .select()
          .from(posOrderRefundsTable)
          .where(inArray(posOrderRefundsTable.orderId, posRows.map((o) => o.id)))
          .catch(() => [])
      : Promise.resolve([]),
  ]);

  const userMap = Object.fromEntries(referencedUsers.map((u) => [u.id, u]));
  const wsMap = Object.fromEntries(wsAccounts.map((w) => [w.userId, w]));
  const refundsByOrderId = new Map<string, typeof posRefundRows>();
  for (const r of posRefundRows) {
    const list = refundsByOrderId.get(r.orderId) ?? [];
    list.push(r);
    refundsByOrderId.set(r.orderId, list);
  }

  const now = new Date();
  const unified: UnifiedOrder[] = [];

  for (const o of appRows) {
    const derived = deriveAppOrderStatuses(o);
    unified.push({
      id: o.id,
      orderNumber: o.orderNumber ?? null,
      userId: o.userId,
      storeId: o.storeId ?? null,
      channel: 'app',
      orderSource: 'customer',
      source: o.source ?? 'customer_app',
      type: o.type,
      deliveryType: o.type,
      status: o.status,
      ...derived,
      totalCents: Number(o.totalCents ?? 0),
      discountCents: Number(o.discountCents ?? 0),
      deliveryFeeCents: 0,
      tipCents: Number(o.tipCents ?? 0),
      surchargeCents: Number(o.surchargeCents ?? 0),
      refundedCents: derived.paymentStatus === 'refunded' ? Number(o.totalCents ?? 0) : 0,
      items: Array.isArray(o.items) ? (o.items as any[]) : [],
      notes: o.notes ?? null,
      cancelReason: o.cancelReason ?? null,
      createdAt: toIsoString(o.createdAt) ?? new Date().toISOString(),
      updatedAt: toIsoString(o.updatedAt) ?? new Date().toISOString(),
      scheduledFor: toIsoString(o.scheduledFor),
      scheduledDate: null,
      tableNumber: o.tableNumber ?? null,
      customerName: o.contactName || userMap[o.userId]?.name || null,
      customerEmail: o.contactEmail || userMap[o.userId]?.email || null,
      customerPhone: o.contactPhone || userMap[o.userId]?.phone || null,
      contactName: o.contactName ?? null,
      contactPhone: o.contactPhone ?? null,
      deliveryAddress: o.deliveryAddress ?? null,
      companyAbn: null,
      operatorName: o.processedByUserId ? (userMap[o.processedByUserId]?.name ?? null) : null,
      stripePaymentIntentId: o.stripePaymentIntentId ?? null,
      stripePaymentStatus: o.stripePaymentStatus ?? null,
      paymentMethodType: o.paymentMethodType ?? null,
      splitPayments: null,
      isPaid: derived.paymentStatus === 'paid' || derived.paymentStatus === 'free',
      paidAt: derived.paymentStatus === 'paid' ? toIsoString(o.createdAt) : null,
      paymentReference: o.stripePaymentIntentId ?? null,
      invoiceNumber: o.invoiceNumber ?? null,
      invoiceStatus: null,
      invoiceDueDate: null,
      invoiceUrl: null,
      invoicePdfUrl: null,
      stripeInvoiceId: null,
      poReference: null,
      receiptEmailSentAt: null,
      loyaltyPointsEarned: Number(o.loyaltyPointsEarned ?? 0),
      loyaltyPointsUsed: Number(o.loyaltyPointsUsed ?? 0),
      originalItems: (o.originalItems as any[] | null) ?? null,
      modifiedItems: (o.modifiedItems as any[] | null) ?? null,
      modificationReason: o.modificationReason ?? null,
      modificationExpiresAt: toIsoString(o.modificationExpiresAt),
      modificationTotalDeltaCents: o.modificationTotalDeltaCents ?? null,
      transactions: buildAppTransactions(o, derived.paymentStatus, derived.paymentMethod),
    });
  }

  for (const o of posRows) {
    const orderRefunds = refundsByOrderId.get(o.id) ?? [];
    const refundedSum = orderRefunds.reduce((s, r) => s + Number(r.refundAmountCents ?? 0), 0);
    const derived = derivePosOrderStatuses(o, refundedSum);
    const splits = normalizeSplitPayments(o.splitPayments);
    const attachedCustomer = o.userId && o.userId !== o.staffUserId ? userMap[o.userId] : null;
    unified.push({
      id: o.id,
      orderNumber: o.orderNumber ?? null,
      userId: o.userId,
      storeId: o.storeId ?? null,
      channel: 'pos',
      orderSource: 'pos',
      source: 'pos',
      type: 'pos',
      deliveryType: 'pickup',
      status: o.status,
      ...derived,
      totalCents: Number(o.totalCents ?? 0),
      discountCents: Number(o.discountCents ?? 0),
      deliveryFeeCents: 0,
      tipCents: Number(o.tipCents ?? 0),
      surchargeCents: Number(o.surchargeCents ?? 0),
      refundedCents: derived.paymentStatus === 'refunded' ? Number(o.totalCents ?? 0) : refundedSum,
      items: Array.isArray(o.items) ? (o.items as any[]) : [],
      notes: o.notes ?? null,
      cancelReason: o.cancelReason ?? null,
      createdAt: toIsoString(o.createdAt) ?? new Date().toISOString(),
      updatedAt: toIsoString(o.updatedAt) ?? new Date().toISOString(),
      scheduledFor: null,
      scheduledDate: null,
      tableNumber: o.tableNumber ?? null,
      customerName: o.contactName || attachedCustomer?.name || 'Walk-in customer',
      customerEmail: o.contactEmail || attachedCustomer?.email || null,
      customerPhone: o.contactPhone || attachedCustomer?.phone || null,
      contactName: o.contactName ?? null,
      contactPhone: o.contactPhone ?? null,
      deliveryAddress: null,
      companyAbn: null,
      operatorName: o.staffUserId ? (userMap[o.staffUserId]?.name ?? null) : null,
      stripePaymentIntentId: o.stripePaymentIntentId ?? null,
      stripePaymentStatus: o.stripePaymentStatus ?? null,
      paymentMethodType: derived.paymentMethod,
      splitPayments: splits.length > 0 ? splits : null,
      isPaid: derived.paymentStatus === 'paid' || derived.paymentStatus === 'free',
      paidAt: derived.paymentStatus === 'paid' ? toIsoString(o.createdAt) : null,
      paymentReference: o.invoiceNumber ?? o.stripePaymentIntentId ?? null,
      invoiceNumber: o.invoiceNumber ?? null,
      invoiceStatus: null,
      invoiceDueDate: null,
      invoiceUrl: null,
      invoicePdfUrl: null,
      stripeInvoiceId: null,
      poReference: null,
      receiptEmailSentAt: null,
      loyaltyPointsEarned: Number(o.loyaltyPointsEarned ?? 0),
      loyaltyPointsUsed: Number(o.loyaltyPointsUsed ?? 0),
      transactions: buildPosTransactions(o, derived.paymentStatus, derived.paymentMethod, orderRefunds),
    });
  }

  for (const wo of wholesaleRows) {
    const live = (syncedWholesaleMap as Record<string, any>)[wo.id] ?? wo;
    const derived = deriveWholesaleOrderStatuses(live, now);
    const wsAccount = wsMap[live.userId];
    unified.push({
      id: live.id,
      orderNumber: live.orderNumber ?? null,
      userId: live.userId,
      storeId: null,
      channel: 'wholesale',
      orderSource: 'wholesale',
      source: 'wholesale',
      type: 'wholesale',
      deliveryType: live.deliveryType ?? 'pickup',
      status: live.status,
      ...derived,
      totalCents: Number(live.totalCents ?? 0),
      discountCents: 0,
      deliveryFeeCents: Number(live.deliveryFeeCents ?? 0),
      tipCents: 0,
      surchargeCents: 0,
      refundedCents: Number(live.refundedCents ?? 0),
      items: Array.isArray(live.items) ? (live.items as any[]) : [],
      notes: live.notes ?? null,
      cancelReason: live.cancelReason ?? null,
      createdAt: toIsoString(live.createdAt) ?? new Date().toISOString(),
      updatedAt: toIsoString(live.updatedAt) ?? new Date().toISOString(),
      scheduledFor: null,
      scheduledDate: live.scheduledDate ?? null,
      tableNumber: null,
      customerName: wsAccount?.companyName ?? userMap[live.userId]?.name ?? null,
      customerEmail: userMap[live.userId]?.email ?? null,
      customerPhone: userMap[live.userId]?.phone ?? null,
      contactName: null,
      contactPhone: null,
      deliveryAddress: wsAccount?.deliveryAddress ?? null,
      companyAbn: wsAccount?.abn ?? null,
      operatorName: null,
      stripePaymentIntentId: live.stripePaymentIntentId ?? null,
      stripePaymentStatus: live.stripePaymentStatus ?? null,
      paymentMethodType: live.paymentMethodType ?? 'invoice',
      splitPayments: null,
      isPaid: derived.paymentStatus === 'paid',
      paidAt: toIsoString(live.paidAt),
      paymentReference: live.paymentReference ?? null,
      invoiceNumber: live.invoiceNumber ?? formatInvoiceNumber(live),
      invoiceStatus: live.invoiceStatus ?? null,
      invoiceDueDate: live.invoiceDueDate ?? null,
      invoiceUrl: live.invoiceUrl ?? null,
      invoicePdfUrl: live.invoicePdfUrl ?? null,
      stripeInvoiceId: live.stripeInvoiceId ?? null,
      poReference: live.poReference ?? null,
      receiptEmailSentAt: toIsoString(live.receiptEmailSentAt),
      loyaltyPointsEarned: 0,
      loyaltyPointsUsed: 0,
      editHistory: Array.isArray(live.editHistory) ? live.editHistory : [],
      creditMemos: Array.isArray(live.creditMemos) ? live.creditMemos : [],
      transactions: buildWholesaleTransactions(live, derived.paymentStatus),
    });
  }

  // Apply date, status, paymentStatus, and search filters consistently across all channels
  const statusFilter = filters.status?.trim().toLowerCase() || null;
  const paymentStatusFilter = filters.paymentStatus?.trim().toLowerCase() || null;
  const searchNeedle = filters.search?.trim().toLowerCase() || null;

  const filtered = unified
    .filter((o) => {
      if (rangeStart || rangeEnd) {
        const ts = new Date(o.createdAt).getTime();
        if (rangeStart && ts < rangeStart.getTime()) return false;
        if (rangeEnd && ts > rangeEnd.getTime()) return false;
      }

      if (statusFilter && statusFilter !== 'all') {
        if (statusFilter === 'active') {
          if (['completed', 'delivered', 'cancelled', 'refunded', 'voided'].includes(o.fulfilmentStatus)) return false;
        } else if (statusFilter === 'scheduled_all') {
          if (!['scheduled', 'accepted'].includes(o.fulfilmentStatus)) return false;
        } else if (statusFilter === 'completed_all') {
          if (!['completed', 'delivered'].includes(o.fulfilmentStatus)) return false;
        } else if (statusFilter === 'issues') {
          if (!['cancelled', 'voided'].includes(o.fulfilmentStatus) && o.paymentStatus !== 'refunded' && o.paymentStatus !== 'overdue') {
            return false;
          }
        } else if (o.status.toLowerCase() !== statusFilter && o.fulfilmentStatus.toLowerCase() !== statusFilter) {
          return false;
        }
      }

      if (paymentStatusFilter && paymentStatusFilter !== 'all') {
        if (o.paymentStatus !== paymentStatusFilter) return false;
      }

      if (searchNeedle) {
        const haystacks = [
          o.orderNumber,
          o.id,
          o.invoiceNumber,
          o.poReference,
          o.customerName,
          o.customerEmail,
          o.operatorName,
          o.paymentReference,
        ]
          .filter(Boolean)
          .map((s) => String(s).toLowerCase());
        const itemMatch = Array.isArray(o.items) && o.items.some((it: any) =>
          String(it?.name ?? it?.productName ?? '').toLowerCase().includes(searchNeedle),
        );
        if (!itemMatch && !haystacks.some((h) => h.includes(searchNeedle))) {
          return false;
        }
      }

      return true;
    })
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

  const total = filtered.length;
  const paged = filtered.slice(offset, offset + limit);

  return {
    data: paged,
    summary: computeUnifiedOrdersSummary(filtered),
    pagination: {
      total,
      limit,
      offset,
      hasMore: offset + paged.length < total,
    },
  };
}
