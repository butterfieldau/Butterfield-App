import type { ApiOrder, PosTransaction } from './api';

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

export const EXCLUDED_REVENUE_STATUSES = new Set(['cancelled', 'refunded', 'voided']);

export function isOrderExcludedFromRevenue(status: string | null | undefined): boolean {
  return EXCLUDED_REVENUE_STATUSES.has(String(status ?? '').toLowerCase());
}

/** Returns true if a wholesale order has been paid, regardless of workflow status. */
export function isWholesaleOrderPaid(order: ApiOrder): boolean {
  return !!(
    (order as any).isPaid ||
    String((order as any).stripePaymentStatus ?? '').toLowerCase() === 'paid' ||
    String((order as any).invoiceStatus ?? '').toLowerCase() === 'paid' ||
    String(order.status ?? '').toLowerCase() === 'paid'
  );
}

export const CHANNEL_CONFIG: Record<OrderChannel, { label: string; shortLabel: string; bg: string; text: string; icon: 'smartphone' | 'monitor' | 'briefcase' }> = {
  app:       { label: 'App',       shortLabel: 'APP',       bg: '#DBEAFE', text: '#1D4ED8', icon: 'smartphone' },
  pos:       { label: 'POS',       shortLabel: 'POS',       bg: '#F3E8FF', text: '#7C3AED', icon: 'monitor' },
  wholesale: { label: 'Wholesale', shortLabel: 'WHOLESALE', bg: '#DCFCE7', text: '#15803D', icon: 'briefcase' },
};

export const STATUS_COLORS: Record<string, { bg: string; text: string }> = {
  received:                  { bg: '#FEF9C3', text: '#854D0E' },
  being_prepared:            { bg: '#EDE9FE', text: '#5B21B6' },
  ready_for_pickup:          { bg: '#DCFCE7', text: '#166534' },
  out_for_delivery:          { bg: '#DBEAFE', text: '#1E40AF' },
  completed:                 { bg: '#F3F4F6', text: '#4B5563' },
  cancelled:                 { bg: '#FEE2E2', text: '#991B1B' },
  refunded:                  { bg: '#F3E8FF', text: '#6B21A8' },
  voided:                    { bg: '#FEE2E2', text: '#991B1B' },
  pending:                   { bg: '#DBEAFE', text: '#1E40AF' },
  confirmed:                 { bg: '#DCFCE7', text: '#166534' },
  processing:                { bg: '#FEF3C7', text: '#92400E' },
  dispatched:                { bg: '#EDE9FE', text: '#5B21B6' },
  delivered:                 { bg: '#DCFCE7', text: '#166534' },
  scheduled:                 { bg: '#FEF3C7', text: '#92400E' },
  accepted:                  { bg: '#DCFCE7', text: '#166534' },
  pending_customer_approval: { bg: '#FEF3C7', text: '#92400E' },
};

export const STATUS_LABEL: Record<string, string> = {
  received:                  'Pending',
  being_prepared:            'Preparing',
  ready_for_pickup:          'Ready',
  out_for_delivery:          'Out for Delivery',
  completed:                 'Completed',
  cancelled:                 'Cancelled',
  refunded:                  'Refunded',
  voided:                    'Voided',
  pending:                   'Pending',
  confirmed:                 'Confirmed',
  processing:                'Processing',
  dispatched:                'Dispatched',
  delivered:                 'Delivered',
  scheduled:                 'Scheduled',
  accepted:                  'Confirmed',
  pending_customer_approval: 'Awaiting Approval',
};

export const PAYMENT_STATUS_COLORS: Record<OrderPaymentStatus, { bg: string; text: string }> = {
  paid:               { bg: '#DCFCE7', text: '#15803D' },
  unpaid:             { bg: '#FEF3C7', text: '#B45309' },
  overdue:            { bg: '#FEE2E2', text: '#B91C1C' },
  pending:            { bg: '#FEF9C3', text: '#854D0E' },
  pay_at_pickup:      { bg: '#E0F2FE', text: '#0369A1' },
  free:               { bg: '#F3F4F6', text: '#4B5563' },
  refunded:           { bg: '#F3E8FF', text: '#7C3AED' },
  partially_refunded: { bg: '#F3E8FF', text: '#7C3AED' },
  voided:             { bg: '#FEE2E2', text: '#991B1B' },
};

export const PAYMENT_STATUS_LABEL: Record<OrderPaymentStatus, string> = {
  paid:               'Paid',
  unpaid:             'Unpaid',
  overdue:            'Overdue',
  pending:            'Pending',
  pay_at_pickup:      'Pay at Pickup',
  free:               'Free',
  refunded:           'Refunded',
  partially_refunded: 'Partial Refund',
  voided:             'Voided',
};

export function deriveOrderChannel(order: ApiOrder): OrderChannel {
  if (order.channel === 'app' || order.channel === 'pos' || order.channel === 'wholesale') {
    return order.channel;
  }
  if (order.orderSource === 'wholesale' || order.type === 'wholesale' || order.source === 'wholesale') {
    return 'wholesale';
  }
  if (order.orderSource === 'pos' || order.source === 'pos' || order.type === 'pos') {
    return 'pos';
  }
  return 'app';
}

export function deriveFulfilmentStatus(order: ApiOrder): string {
  if (order.fulfilmentStatus) return order.fulfilmentStatus;
  const raw = String(order.status ?? 'received').toLowerCase();
  const channel = deriveOrderChannel(order);
  if (channel === 'wholesale' && raw === 'paid') return 'delivered';
  if (raw === 'refunded') return channel === 'pos' ? 'completed' : 'cancelled';
  return raw;
}

export function derivePaymentStatus(order: ApiOrder): OrderPaymentStatus {
  if (order.paymentStatus && order.paymentStatus in PAYMENT_STATUS_LABEL) {
    return order.paymentStatus as OrderPaymentStatus;
  }
  const channel = deriveOrderChannel(order);
  const raw = String(order.status ?? '').toLowerCase();

  if (channel === 'wholesale') {
    if (raw === 'refunded') return 'refunded';
    if (raw === 'voided') return 'voided';
    if (raw === 'cancelled') return isWholesaleOrderPaid(order) ? 'refunded' : 'voided';
    if (isWholesaleOrderPaid(order)) return 'paid';
    if (String(order.invoiceStatus ?? '').toLowerCase() === 'overdue') return 'overdue';
    if (order.invoiceDueDate && new Date(order.invoiceDueDate) < new Date()) return 'overdue';
    return 'unpaid';
  }

  if (channel === 'pos') {
    if (raw === 'voided' || raw === 'cancelled') return 'voided';
    if (raw === 'refunded') return 'refunded';
    if (Number(order.totalCents ?? 0) === 0) return 'free';
    return 'paid';
  }

  const stripePay = String(order.stripePaymentStatus ?? '').toLowerCase();
  if (raw === 'refunded' || stripePay === 'refunded') return 'refunded';
  if (raw === 'voided') return 'voided';
  if (stripePay === 'free' || Number(order.totalCents ?? 0) === 0) return 'free';
  if (stripePay === 'pay_at_pickup') return raw === 'completed' ? 'paid' : 'pay_at_pickup';
  if (stripePay === 'paid' || stripePay === 'succeeded') return 'paid';
  if (raw === 'cancelled') return order.stripePaymentIntentId ? 'refunded' : 'voided';
  return 'pending';
}

export function formatPaymentMethodLabel(method: string | null | undefined): string {
  const m = String(method ?? '').toLowerCase();
  if (m === 'eftpos' || m === 'card') return 'EFTPOS / Card';
  if (m === 'cash') return 'Cash';
  if (m === 'split') return 'Split Tender';
  if (m === 'other') return 'Other';
  if (m === 'pay_at_pickup') return 'Pay at Pickup';
  if (m === 'invoice') return 'Invoice';
  if (m === 'bank_transfer') return 'Bank Transfer';
  if (m === 'free') return 'Complimentary';
  if (!m) return 'Card';
  return m.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
}

/** Convert a PosTransaction into the canonical ApiOrder shape for UnifiedOrderDetailModal. */
export function posTransactionToApiOrder(tx: PosTransaction): ApiOrder {
  const rawStatus = String(tx.status ?? 'completed').toLowerCase();
  const hasSplit = Array.isArray(tx.splitPayments) && tx.splitPayments.length > 0;
  const method = hasSplit && tx.splitPayments.length > 1
    ? 'split'
    : (tx.paymentMethod ?? 'eftpos').toLowerCase();
  const paymentStatus: OrderPaymentStatus =
    rawStatus === 'voided' || rawStatus === 'cancelled'
      ? 'voided'
      : rawStatus === 'refunded'
      ? 'refunded'
      : tx.totalCents === 0
      ? 'free'
      : 'paid';
  const fulfilmentStatus = rawStatus === 'refunded' ? 'completed' : rawStatus;

  return {
    id: tx.id,
    orderNumber: tx.orderNumber,
    userId: '',
    status: tx.status,
    type: 'pos',
    channel: 'pos',
    orderSource: 'pos',
    source: 'pos',
    fulfilmentStatus,
    fulfilmentLabel: STATUS_LABEL[fulfilmentStatus] ?? fulfilmentStatus,
    paymentStatus,
    paymentLabel: PAYMENT_STATUS_LABEL[paymentStatus],
    paymentMethod: method,
    countsTowardRevenue: !isOrderExcludedFromRevenue(rawStatus),
    totalCents: tx.totalCents,
    discountCents: tx.discountCents,
    tipCents: tx.tipCents,
    surchargeCents: tx.surchargeCents,
    splitPayments: hasSplit ? tx.splitPayments : null,
    items: tx.items ?? [],
    notes: tx.notes ?? undefined,
    createdAt: tx.createdAt,
    updatedAt: tx.createdAt,
    customerName: 'Walk-in customer',
    operatorName: tx.operatorName,
    isPaid: paymentStatus === 'paid' || paymentStatus === 'free',
    transactions: hasSplit
      ? tx.splitPayments.map((sp: any, idx: number) => ({
          id: `${tx.id}:split:${idx}`,
          kind: 'split_tender' as const,
          method: String(sp?.method ?? 'eftpos'),
          amountCents: Number(sp?.amountCents ?? 0),
          status: 'paid',
          reference: sp?.linklySessionId ?? null,
          timestamp: tx.createdAt,
          note: `Split tender #${idx + 1}`,
        }))
      : [
          {
            id: `${tx.id}:payment`,
            kind: 'payment' as const,
            method,
            amountCents: tx.totalCents,
            status: paymentStatus === 'voided' ? 'voided' : 'paid',
            reference: tx.orderNumber ?? null,
            timestamp: tx.createdAt,
            note: 'POS terminal payment',
          },
        ],
  };
}

export const ACTION_LABEL: Record<string, string> = {
  accepted:         'Accept Order',
  being_prepared:   'Start Preparing',
  ready_for_pickup: 'Mark Ready for Pickup',
  out_for_delivery: 'Mark Out for Delivery',
  completed:        'Mark Complete',
  cancelled:        'Cancel Order',
  refunded:         'Process Refund',
  received:         'Move Back to Pending',
  processing:       'Start Processing',
  dispatched:       'Mark Dispatched',
  delivered:        'Mark Delivered',
  pending:          'Move Back to Pending',
};

export const WHOLESALE_NEXT: Record<string, string[]> = {
  pending:    ['processing', 'cancelled', 'refunded'],
  processing: ['pending', 'dispatched', 'cancelled', 'refunded'],
  dispatched: ['processing', 'delivered', 'cancelled', 'refunded'],
  delivered: [], cancelled: [], refunded: [],
};

/** Single next forward status for the blue CTA button (no modal). */
export const WHOLESALE_FORWARD: Record<string, string> = {
  pending:    'processing',
  processing: 'dispatched',
  dispatched: 'delivered',
};

/** All valid non-terminal wholesale statuses — used by the Update Status picker. */
export const WHOLESALE_ALL_STATUSES = ['pending', 'processing', 'dispatched', 'delivered'] as const;

export function getCustomerNextStatuses(order: ApiOrder): string[] {
  const isDelivery = order.type === 'delivery' || order.deliveryType === 'delivery';
  const isQuickPickup = !isDelivery && !order.scheduledFor;

  const transitions: Record<string, string[]> = isQuickPickup
    ? {
        received:       ['being_prepared', 'cancelled', 'refunded'],
        being_prepared: ['completed', 'cancelled', 'refunded'],
      }
    : isDelivery
    ? {
        scheduled:        ['accepted', 'cancelled', 'refunded'],
        accepted:         ['being_prepared', 'cancelled', 'refunded'],
        being_prepared:   ['out_for_delivery', 'cancelled', 'refunded'],
        out_for_delivery: ['completed', 'cancelled', 'refunded'],
      }
    : {
        scheduled:        ['accepted', 'cancelled', 'refunded'],
        accepted:         ['being_prepared', 'cancelled', 'refunded'],
        being_prepared:   ['ready_for_pickup', 'cancelled', 'refunded'],
        ready_for_pickup: ['completed', 'cancelled', 'refunded'],
      };

  return transitions[order.status] ?? [];
}

export const ORDER_STATUS_SECTIONS = [
  {
    key:          'active',
    label:        'Active',
    accentColor:  '#F59E0B',
    statuses:     new Set(['received', 'being_prepared', 'processing', 'dispatched']),
    isWholesale:  false,
  },
  {
    key:          'scheduled',
    label:        'Scheduled',
    accentColor:  '#8B5CF6',
    statuses:     new Set(['scheduled', 'accepted']),
    isWholesale:  false,
  },
  {
    key:          'ready',
    label:        'Ready',
    accentColor:  '#16A34A',
    statuses:     new Set(['ready_for_pickup', 'out_for_delivery']),
    isWholesale:  false,
  },
  {
    key:          'wholesale',
    label:        'Wholesale',
    accentColor:  '#16A34A',
    statuses:     new Set<string>(),
    isWholesale:  true,
  },
  {
    key:          'completed',
    label:        'Completed',
    accentColor:  '#6B7280',
    statuses:     new Set(['completed', 'delivered']),
    isWholesale:  false,
  },
  {
    key:          'cancelled',
    label:        'Cancelled / Refunded',
    accentColor:  '#DC2626',
    statuses:     new Set(['cancelled', 'refunded', 'voided']),
    isWholesale:  false,
  },
] as const;

export type OrderSectionKey = (typeof ORDER_STATUS_SECTIONS)[number]['key'];

export function getOrderSectionKey(order: ApiOrder): OrderSectionKey {
  if (order.orderSource === 'wholesale') return 'wholesale';
  if (['received', 'being_prepared', 'processing', 'dispatched'].includes(order.status)) return 'active';
  if (['scheduled', 'accepted'].includes(order.status)) return 'scheduled';
  if (['ready_for_pickup', 'out_for_delivery'].includes(order.status)) return 'ready';
  if (['completed', 'delivered'].includes(order.status)) return 'completed';
  if (['cancelled', 'refunded', 'voided'].includes(order.status)) return 'cancelled';
  return 'active';
}
