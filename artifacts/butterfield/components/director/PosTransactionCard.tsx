import React from 'react';
import { Text, View } from 'react-native';
import type { PosTransaction } from '@/lib/api';
import { fmtTime } from './ordersHelpers';
import { Badge, Card } from './kit';
import * as T from './kit/theme';
import { Feather } from '@expo/vector-icons';

function fmtCents(cents: number): string {
  return `$${(cents / 100).toFixed(2)}`;
}
function summarisePosItems(items: any[]): string {
  if (!items || items.length === 0) return 'No items';
  const names = items.map((i: any) => {
    const qty = i.quantity ?? i.qty ?? 1;
    const name = i.name ?? i.productName ?? 'Item';
    return qty > 1 ? `${qty}× ${name}` : name;
  });
  if (names.length <= 3) return names.join(', ');
  return names.slice(0, 2).join(', ') + ` & ${names.length - 2} more`;
}
function getPosPaymentLabel(tx: PosTransaction): { label: string; tone: 'blue' | 'green' | 'amber' } {
  if (tx.splitPayments && Array.isArray(tx.splitPayments) && tx.splitPayments.length > 1) {
    return { label: 'Split', tone: 'blue' };
  }
  const pm = (tx.paymentMethod ?? 'eftpos').toLowerCase();
  return { label: pm.toUpperCase(), tone: pm === 'cash' ? 'green' : pm === 'other' ? 'amber' : 'blue' };
}

export default function PosTransactionCard({ tx }: { tx: PosTransaction }) {
  const statusTone = tx.status === 'completed' ? 'green' : ['refunded', 'voided', 'cancelled'].includes(tx.status) ? 'red' : 'blue';
  const payMethod = getPosPaymentLabel(tx);
  const hasExtras = tx.tipCents > 0 || tx.surchargeCents > 0 || tx.discountCents > 0;
  return (
    <Card style={{ padding: 14, gap: 8, marginBottom: 10 }}>
      <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 12 }}>
        <View style={{ flex: 1, gap: 2 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <Text style={{ fontSize: 15, fontWeight: '700', color: T.NAVY }}>
              {tx.orderNumber ?? tx.id.slice(0, 8).toUpperCase()}
            </Text>
            <Badge label={tx.status.charAt(0).toUpperCase() + tx.status.slice(1)} tone={statusTone} />
          </View>
          <Text style={{ fontSize: 12, color: T.MUTED }}>{fmtTime(tx.createdAt)}</Text>
        </View>
        <View style={{ alignItems: 'flex-end', gap: 4 }}>
          <Text style={{ fontSize: 17, fontWeight: '700', color: T.NAVY }}>{fmtCents(tx.totalCents)}</Text>
          <Badge label={payMethod.label} tone={payMethod.tone} />
        </View>
      </View>
      <View style={{ height: 1, backgroundColor: T.DIVIDER }} />
      <Text style={{ fontSize: 13, color: T.MUTED, lineHeight: 18 }} numberOfLines={2}>
        {summarisePosItems(tx.items)}
      </Text>
      {Array.isArray(tx.splitPayments) && tx.splitPayments.length > 0 && (
        <Text style={{ fontSize: 11, color: T.BLUE, fontWeight: '600' }}>
          {tx.splitPayments.map((sp: any) => `${sp?.method === 'cash' ? 'Cash' : sp?.method === 'other' ? 'Other' : 'EFTPOS'} ${fmtCents(Number(sp?.amountCents ?? 0))}`).join(' · ')}
        </Text>
      )}
      {hasExtras && (
        <View style={{ flexDirection: 'row', gap: 10, flexWrap: 'wrap' }}>
          {tx.discountCents > 0 && <Text style={{ fontSize: 12, color: T.GREEN }}>−{fmtCents(tx.discountCents)} disc</Text>}
          {tx.surchargeCents > 0 && <Text style={{ fontSize: 12, color: T.MUTED }}>+{fmtCents(tx.surchargeCents)} surcharge</Text>}
          {tx.tipCents > 0 && <Text style={{ fontSize: 12, color: T.AMBER }}>+{fmtCents(tx.tipCents)} tip</Text>}
        </View>
      )}
      {tx.operatorName ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
          <Feather name="user" size={11} color={T.MUTED} />
          <Text style={{ fontSize: 12, color: T.MUTED }}>{tx.operatorName}</Text>
        </View>
      ) : null}
    </Card>
  );
}
