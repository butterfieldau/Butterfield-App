import { Feather } from '@expo/vector-icons';
import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import type { ApiOrder, OrderTransactionEntry } from '@/lib/api';
import {
  deriveOrderChannel,
  derivePaymentStatus,
  formatPaymentMethodLabel,
  PAYMENT_STATUS_COLORS,
  PAYMENT_STATUS_LABEL,
} from '@/lib/orderStatus';
import { fmtCents, fmtTime } from './ordersHelpers';
import {
  SURFACE,
  BORDER,
  TEXT,
  TEXT_MUTED,
  GREEN,
  RED,
  PURPLE,
  BRAND,
} from './commandCenterColors';

function fmtDateAndTime(iso: string | null | undefined): string {
  if (!iso) return '';
  try {
    const d = new Date(iso);
    const datePart = d.toLocaleDateString('en-AU', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
      timeZone: 'Australia/Sydney',
    });
    return `${datePart} · ${fmtTime(iso)}`;
  } catch {
    return '';
  }
}

function getKindMeta(kind: OrderTransactionEntry['kind']): {
  label: string;
  icon: React.ComponentProps<typeof Feather>['name'];
  color: string;
  isNegative: boolean;
} {
  switch (kind) {
    case 'split_tender':
      return { label: 'Split Tender', icon: 'layers', color: PURPLE, isNegative: false };
    case 'refund':
      return { label: 'Refund', icon: 'rotate-ccw', color: RED, isNegative: true };
    case 'void':
      return { label: 'Voided', icon: 'x-circle', color: RED, isNegative: true };
    case 'credit_memo':
      return { label: 'Credit Memo', icon: 'file-minus', color: RED, isNegative: true };
    case 'invoice':
      return { label: 'Invoice', icon: 'file-text', color: BRAND, isNegative: false };
    default:
      return { label: 'Payment', icon: 'credit-card', color: GREEN, isNegative: false };
  }
}

export function OrderTransactionHistory({ order }: { order: ApiOrder }) {
  const channel = deriveOrderChannel(order);
  const paymentStatus = derivePaymentStatus(order);
  const payColors = PAYMENT_STATUS_COLORS[paymentStatus];
  const payLabel = order.paymentLabel ?? PAYMENT_STATUS_LABEL[paymentStatus];
  const methodLabel = formatPaymentMethodLabel(order.paymentMethod ?? order.paymentMethodType);

  const splits = Array.isArray(order.splitPayments) ? order.splitPayments : [];
  const transactions: OrderTransactionEntry[] =
    Array.isArray(order.transactions) && order.transactions.length > 0
      ? order.transactions
      : [
          {
            id: `${order.id}:fallback`,
            kind: channel === 'wholesale' ? 'invoice' : 'payment',
            method: order.paymentMethod ?? order.paymentMethodType ?? (channel === 'wholesale' ? 'invoice' : 'card'),
            amountCents: order.totalCents ?? 0,
            status: paymentStatus,
            reference: order.paymentReference ?? order.stripePaymentIntentId ?? order.invoiceNumber ?? null,
            timestamp: order.paidAt ?? order.createdAt,
            note: channel === 'wholesale' ? 'Wholesale invoice' : 'Order payment',
          },
        ];

  return (
    <View style={s.card}>
      <View style={s.header}>
        <View style={{ flex: 1 }}>
          <Text style={s.title}>Payment & Transactions</Text>
          <Text style={s.subtitle}>{methodLabel}</Text>
        </View>
        <View style={[s.badge, { backgroundColor: payColors.bg, borderColor: payColors.text + '35' }]}>
          <Text style={[s.badgeText, { color: payColors.text }]}>{payLabel}</Text>
        </View>
      </View>

      {/* Split tender summary strip */}
      {splits.length > 0 && (
        <View style={s.splitBox}>
          <Text style={s.splitHeading}>SPLIT TENDER ALLOCATION</Text>
          {splits.map((part, idx) => (
            <View key={idx} style={s.splitRow}>
              <Text style={s.splitMethod}>{formatPaymentMethodLabel(part.method)}</Text>
              <Text style={s.splitAmount}>{fmtCents(Number(part.amountCents ?? 0))}</Text>
            </View>
          ))}
        </View>
      )}

      {/* Wholesale invoice due / paid / receipt metadata */}
      {channel === 'wholesale' && (
        <View style={s.metaBlock}>
          {order.invoiceNumber ? (
            <View style={s.metaRow}>
              <Text style={s.metaLabel}>Invoice #</Text>
              <Text style={s.metaValue}>{order.invoiceNumber}</Text>
            </View>
          ) : null}
          {order.invoiceDueDate ? (
            <View style={s.metaRow}>
              <Text style={s.metaLabel}>Due date</Text>
              <Text style={[s.metaValue, paymentStatus === 'overdue' && { color: RED, fontWeight: '700' }]}>
                {new Date(order.invoiceDueDate).toLocaleDateString('en-AU', {
                  day: 'numeric',
                  month: 'short',
                  year: 'numeric',
                })}
              </Text>
            </View>
          ) : null}
          {order.paidAt ? (
            <View style={s.metaRow}>
              <Text style={s.metaLabel}>Settled</Text>
              <Text style={[s.metaValue, { color: GREEN }]}>{fmtDateAndTime(order.paidAt)}</Text>
            </View>
          ) : null}
          {order.receiptEmailSentAt ? (
            <View style={s.metaRow}>
              <Text style={s.metaLabel}>Receipt emailed</Text>
              <Text style={[s.metaValue, { color: GREEN }]}>{fmtDateAndTime(order.receiptEmailSentAt)}</Text>
            </View>
          ) : null}
        </View>
      )}

      {/* Transaction ledger entries */}
      <View style={{ marginTop: 10 }}>
        {transactions.map((tx, idx) => {
          const meta = getKindMeta(tx.kind);
          const isLast = idx === transactions.length - 1;
          return (
            <View key={tx.id} style={[s.txRow, !isLast && s.txRowBorder]}>
              <View style={[s.txIcon, { backgroundColor: meta.color + '16' }]}>
                <Feather name={meta.icon} size={13} color={meta.color} />
              </View>
              <View style={{ flex: 1, gap: 2 }}>
                <Text style={s.txTitle}>
                  {meta.label} · {formatPaymentMethodLabel(tx.method)}
                </Text>
                {tx.note ? (
                  <Text style={s.txNote} numberOfLines={2}>
                    {tx.note}
                  </Text>
                ) : null}
                <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
                  {tx.timestamp ? <Text style={s.txSub}>{fmtDateAndTime(tx.timestamp)}</Text> : null}
                  {tx.reference ? (
                    <Text style={s.txSub} numberOfLines={1}>
                      Ref {tx.reference.length > 18 ? `${tx.reference.slice(0, 18)}…` : tx.reference}
                    </Text>
                  ) : null}
                </View>
              </View>
              <Text style={[s.txAmount, meta.isNegative && { color: RED }]}>
                {meta.isNegative ? '−' : ''}
                {fmtCents(Number(tx.amountCents ?? 0))}
              </Text>
            </View>
          );
        })}
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  card: {
    backgroundColor: SURFACE,
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: BORDER,
    marginBottom: 18,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    paddingBottom: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: BORDER,
  },
  title: {
    fontSize: 15,
    fontWeight: '700',
    color: TEXT,
  },
  subtitle: {
    fontSize: 12,
    color: TEXT_MUTED,
    marginTop: 2,
  },
  badge: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 12,
    borderWidth: 1,
  },
  badgeText: {
    fontSize: 11,
    fontWeight: '700',
  },
  splitBox: {
    marginTop: 10,
    backgroundColor: '#FAF5FF',
    borderRadius: 10,
    padding: 10,
    borderWidth: 1,
    borderColor: '#E9D5FF',
    gap: 4,
  },
  splitHeading: {
    fontSize: 10,
    fontWeight: '700',
    color: PURPLE,
    letterSpacing: 0.6,
    marginBottom: 2,
  },
  splitRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  splitMethod: {
    fontSize: 13,
    color: TEXT,
    fontWeight: '500',
  },
  splitAmount: {
    fontSize: 13,
    color: PURPLE,
    fontWeight: '700',
  },
  metaBlock: {
    marginTop: 10,
    gap: 5,
    paddingBottom: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: BORDER,
  },
  metaRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  metaLabel: {
    fontSize: 12,
    color: TEXT_MUTED,
  },
  metaValue: {
    fontSize: 12,
    fontWeight: '600',
    color: TEXT,
  },
  txRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    paddingVertical: 9,
  },
  txRowBorder: {
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: BORDER,
  },
  txIcon: {
    width: 28,
    height: 28,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 1,
  },
  txTitle: {
    fontSize: 13,
    fontWeight: '600',
    color: TEXT,
  },
  txNote: {
    fontSize: 12,
    color: TEXT_MUTED,
  },
  txSub: {
    fontSize: 11,
    color: TEXT_MUTED,
  },
  txAmount: {
    fontSize: 13,
    fontWeight: '700',
    color: TEXT,
  },
});

export default OrderTransactionHistory;
