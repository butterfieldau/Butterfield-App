import { Feather } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import React, { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import type { PosTransaction } from '@/lib/api';
import { fmtTime } from './ordersHelpers';
import { Card } from './kit';
import * as T from './kit/theme';

const fmtCents = (cents: number) => `$${(cents / 100).toFixed(2)}`;
const methodLabel = (method?: string | null) => {
  const m = String(method ?? 'eftpos').toLowerCase();
  return m === 'cash' ? 'Cash' : m === 'other' ? 'Other' : m === 'split' ? 'Split' : 'EFTPOS';
};

/** A compact POS sale: what was bought is shown when the row is tapped. */
export default function PosTransactionCard({ tx, onVoid, onRefund, onReprint, onRestore }: {
  tx: PosTransaction; onVoid?: () => void; onRefund?: () => void; onReprint?: () => void; onRestore?: () => void;
}) {
  const [open, setOpen] = useState(false);
  const orderLabel = tx.orderNumber ?? tx.id.slice(0, 8).toUpperCase();
  const items: any[] = Array.isArray(tx.items) ? tx.items : [];
  const splits: any[] = Array.isArray(tx.splitPayments) ? tx.splitPayments : [];
  const method = splits.length > 1 ? 'Split' : methodLabel(tx.paymentMethod);
  const statusColor = ['refunded', 'voided', 'cancelled'].includes(tx.status) ? T.RED : T.BLUE;
  // Void is for unsettled sales; completed sales are refunded so they reconcile.
  const actions = [
    onReprint && tx.status !== 'cancelled' ? { label: 'Reprint', icon: 'printer' as const, color: T.NAVY, run: onReprint } : null,
    onRefund && tx.status === 'completed' ? { label: 'Refund', icon: 'rotate-ccw' as const, color: T.BLUE, run: onRefund } : null,
    onVoid && !['voided', 'cancelled', 'refunded', 'completed'].includes(tx.status) ? { label: 'Void', icon: 'x-circle' as const, color: T.RED, run: onVoid } : null,
    onRestore && tx.status === 'voided' ? { label: 'Restore', icon: 'rotate-ccw' as const, color: T.GREEN, run: onRestore } : null,
  ].filter(a => a !== null);
  const extras = [
    tx.discountCents > 0 ? `−${fmtCents(tx.discountCents)} discount` : null,
    tx.surchargeCents > 0 ? `+${fmtCents(tx.surchargeCents)} surcharge` : null,
    tx.tipCents > 0 ? `+${fmtCents(tx.tipCents)} tip` : null,
  ].filter(Boolean).join(' · ');
  return (
    <Card style={{ marginBottom: 8, overflow: 'hidden' }}>
      <Pressable accessibilityRole="button" accessibilityState={{ expanded: open }}
        accessibilityLabel={`${orderLabel}, ${fmtCents(tx.totalCents)}, ${method}`}
        onPress={() => { Haptics.selectionAsync(); setOpen(v => !v); }}
        style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 14, paddingVertical: 12 }}>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={{ fontSize: 14, fontWeight: '700', color: T.TEXT }} numberOfLines={1}>{orderLabel}</Text>
          <Text style={{ fontSize: 12, color: T.MUTED }} numberOfLines={1}>
            {fmtTime(tx.createdAt)} · {method}
            {tx.status !== 'completed' ? <Text style={{ color: statusColor, fontWeight: '700' }}> · {tx.status.replace(/_/g, ' ')}</Text> : null}
          </Text>
        </View>
        <Text style={{ fontSize: 15, fontWeight: '700', color: T.TEXT }}>{fmtCents(tx.totalCents)}</Text>
        <Feather name={open ? 'chevron-up' : 'chevron-down'} size={16} color={T.MUTED} />
      </Pressable>
      {open && (
        <View style={{ borderTopWidth: 1, borderTopColor: T.DIVIDER, paddingHorizontal: 14, paddingVertical: 12, gap: 6 }}>
          {items.length === 0 && <Text style={{ fontSize: 13, color: T.MUTED }}>No items recorded.</Text>}
          {items.map((item, i) => (
            <Text key={i} style={{ fontSize: 13, color: T.TEXT }}>
              {item.quantity ?? item.qty ?? 1}× {item.name ?? item.productName ?? 'Item'}
            </Text>
          ))}
          {splits.length > 0 && <Text style={{ fontSize: 12, color: T.MUTED }}>{splits.map(sp => `${methodLabel(sp?.method)} ${fmtCents(Number(sp?.amountCents ?? 0))}`).join(' · ')}</Text>}
          {extras ? <Text style={{ fontSize: 12, color: T.MUTED }}>{extras}</Text> : null}
          {tx.operatorName ? <Text style={{ fontSize: 12, color: T.MUTED }}>Served by {tx.operatorName}</Text> : null}
          {tx.notes ? <Text style={{ fontSize: 12, color: T.MUTED }}>Note: {tx.notes}</Text> : null}
          {actions.length > 0 && (
            <View style={{ flexDirection: 'row', gap: 8, marginTop: 4 }}>
              {actions.map(a => (
                <Pressable key={a.label} accessibilityRole="button" accessibilityLabel={a.label}
                  onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium); a.run(); }}
                  style={{ flex: 1, minHeight: 40, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, borderRadius: 12, borderWidth: 1, borderColor: T.BORDER }}>
                  <Feather name={a.icon} size={14} color={a.color} />
                  <Text style={{ fontSize: 13, fontWeight: '700', color: a.color }}>{a.label}</Text>
                </Pressable>
              ))}
            </View>
          )}
        </View>
      )}
    </Card>
  );
}
