import { Feather } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { ApiOrder } from '@/lib/api';
import { normalizeOrderItems } from '@/lib/orderItems';
import {
  CHANNEL_CONFIG,
  deriveFulfilmentStatus,
  deriveOrderChannel,
  derivePaymentStatus,
  formatPaymentMethodLabel,
  PAYMENT_STATUS_COLORS,
  PAYMENT_STATUS_LABEL,
  STATUS_COLORS,
  STATUS_LABEL,
} from '@/lib/orderStatus';
import { fmtCents, fmtScheduledFor, fmtTime, openMap } from './ordersHelpers';
import {
  SURFACE,
  BORDER,
  TEXT,
  TEXT_MUTED,
  TEXT_FAINT,
  BRAND,
  BRAND_TEXT_ON,
  AMBER,
  GREEN,
  RED,
  PURPLE,
} from './commandCenterColors';

export interface UnifiedOrderRowProps {
  order: ApiOrder;
  onPress: () => void;
  /** 'row' renders a compact grouped list item; 'card' renders a standalone bordered card. */
  variant?: 'row' | 'card';
  isLast?: boolean;
  showChannelBadge?: boolean;
  onPrint?: () => Promise<void> | void;
  printing?: boolean;
}

export const UnifiedOrderRow = React.memo(function UnifiedOrderRow({
  order,
  onPress,
  variant = 'row',
  isLast = false,
  showChannelBadge = true,
  onPrint,
  printing = false,
}: UnifiedOrderRowProps) {
  const channel = deriveOrderChannel(order);
  const channelCfg = CHANNEL_CONFIG[channel];
  const fulfilmentStatus = deriveFulfilmentStatus(order);
  const paymentStatus = derivePaymentStatus(order);

  const fulfilmentColors = STATUS_COLORS[fulfilmentStatus] ?? { bg: '#F3F4F6', text: '#4B5563' };
  const fulfilmentLabel = order.fulfilmentLabel ?? STATUS_LABEL[fulfilmentStatus] ?? fulfilmentStatus;
  const paymentColors = PAYMENT_STATUS_COLORS[paymentStatus] ?? { bg: '#F3F4F6', text: '#4B5563' };
  const paymentLabel = order.paymentLabel ?? PAYMENT_STATUS_LABEL[paymentStatus] ?? paymentStatus;

  const isWholesale = channel === 'wholesale';
  const isPos = channel === 'pos';
  const isDineIn = order.source === 'dine_in';
  const isDelivery = !isWholesale && !isPos && (order.type === 'delivery' || order.deliveryType === 'delivery');

  const rawRef = isWholesale
    ? (order.orderNumber ?? order.invoiceNumber ?? order.poReference ?? order.id.slice(0, 8).toUpperCase())
    : (order.orderNumber ?? order.id.slice(0, 8).toUpperCase());
  const orderRef = rawRef.startsWith('#') ? rawRef : `#${rawRef}`;

  const items = normalizeOrderItems(order.items);
  const itemCount = items.reduce((sum, it) => sum + (it.quantity ?? 1), 0);
  const splits = Array.isArray(order.splitPayments) ? order.splitPayments : [];

  const subtitleParts: string[] = [];
  if (isPos) {
    subtitleParts.push(formatPaymentMethodLabel(order.paymentMethod));
    if (order.operatorName) subtitleParts.push(order.operatorName);
  } else if (isWholesale) {
    if (order.poReference) subtitleParts.push(`PO ${order.poReference}`);
    if (order.invoiceDueDate && paymentStatus !== 'paid') {
      subtitleParts.push(
        `Due ${new Date(order.invoiceDueDate).toLocaleDateString('en-AU', { day: 'numeric', month: 'short' })}`,
      );
    }
  } else if (isDineIn) {
    subtitleParts.push(order.tableNumber ? `Table ${order.tableNumber}` : 'Dine-In');
  } else {
    subtitleParts.push(isDelivery ? 'Delivery' : order.scheduledFor ? 'Pickup' : 'ASAP Pickup');
  }
  subtitleParts.push(`${itemCount} item${itemCount !== 1 ? 's' : ''}`);

  const isOverdue = paymentStatus === 'overdue';
  const isExcluded = order.countsTowardRevenue === false || ['cancelled', 'refunded', 'voided'].includes(order.status);

  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`Order ${orderRef} ${order.customerName ?? ''} ${fulfilmentLabel} ${paymentLabel}`}
      style={({ pressed }) => [
        variant === 'card' ? s.card : s.row,
        variant === 'row' && !isLast && s.rowBorder,
        variant === 'card' && isOverdue && { borderColor: RED, borderLeftWidth: 3 },
        pressed && { opacity: 0.88, backgroundColor: '#F8FAFC' },
      ]}
    >
      <View style={{ flex: 1, gap: 6 }}>
        {/* Top line: Order ref + Channel badge + Customer + Time + Total */}
        <View style={{ flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: 8 }}>
          <View style={{ flex: 1, gap: 2 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
              <Text style={s.orderRef} numberOfLines={1}>
                {orderRef}
              </Text>
              {showChannelBadge && (
                <View style={[s.channelPill, { backgroundColor: channelCfg.bg }]}>
                  <Text style={[s.channelPillText, { color: channelCfg.text }]}>
                    {channelCfg.shortLabel}
                  </Text>
                </View>
              )}
              {isDineIn && (
                <View style={[s.channelPill, { backgroundColor: '#FEF3C7' }]}>
                  <Text style={[s.channelPillText, { color: AMBER }]}>
                    {order.tableNumber ? `TABLE ${order.tableNumber}` : 'DINE-IN'}
                  </Text>
                </View>
              )}
            </View>
            {order.customerName ? (
              <Text style={s.customerName} numberOfLines={1}>
                {order.customerName}
              </Text>
            ) : null}
          </View>

          <View style={{ alignItems: 'flex-end', gap: 2 }}>
            <Text style={[s.total, isExcluded && s.totalExcluded]}>
              {fmtCents(order.totalCents ?? 0)}
            </Text>
            <Text style={s.time}>{fmtTime(order.createdAt)}</Text>
          </View>
        </View>

        {/* Distinct Fulfilment Status + Payment Status badges */}
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
            <View style={[s.statusPill, { backgroundColor: fulfilmentColors.bg, borderColor: fulfilmentColors.text + '30' }]}>
              <Text style={[s.statusPillText, { color: fulfilmentColors.text }]}>
                {fulfilmentLabel}
              </Text>
            </View>
            <View style={[s.statusPill, { backgroundColor: paymentColors.bg, borderColor: paymentColors.text + '30' }]}>
              <Feather
                name={paymentStatus === 'paid' || paymentStatus === 'free' ? 'check' : paymentStatus === 'overdue' ? 'alert-circle' : 'credit-card'}
                size={9}
                color={paymentColors.text}
              />
              <Text style={[s.statusPillText, { color: paymentColors.text }]}>
                {paymentLabel}
              </Text>
            </View>
            {order.status === 'scheduled' && (
              <View style={[s.statusPill, { backgroundColor: '#FEF3C7', borderColor: AMBER + '50' }]}>
                <Text style={[s.statusPillText, { color: AMBER }]}>Needs Acceptance</Text>
              </View>
            )}
          </View>

          <Text style={s.meta} numberOfLines={1}>
            {subtitleParts.join(' · ')}
          </Text>
        </View>

        {/* Split tender line (POS) */}
        {splits.length > 0 && (
          <Text style={s.splitLine} numberOfLines={1}>
            {splits
              .map((sp) => `${formatPaymentMethodLabel(sp.method)} ${fmtCents(Number(sp.amountCents ?? 0))}`)
              .join(' · ')}
          </Text>
        )}

        {/* Card-only details: scheduled time, delivery address, item preview, quick print */}
        {variant === 'card' && (
          <>
            {order.scheduledFor && !isWholesale && (
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                <Feather name="clock" size={11} color={BRAND} />
                <Text style={{ fontSize: 11, fontWeight: '600', color: BRAND }}>
                  Scheduled: {fmtScheduledFor(order.scheduledFor)}
                </Text>
              </View>
            )}
            {isDelivery && (order.deliveryAddress || order.street) && (() => {
              const addr = order.deliveryAddress ?? order.street ?? '';
              return (
                <Pressable
                  onPress={(e) => {
                    e.stopPropagation?.();
                    openMap(addr);
                    Haptics.selectionAsync();
                  }}
                  style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}
                >
                  <Feather name="map-pin" size={11} color={BRAND} />
                  <Text style={{ fontSize: 11, color: BRAND, flex: 1 }} numberOfLines={1}>
                    {addr}
                  </Text>
                  <Feather name="external-link" size={10} color={BRAND} />
                </Pressable>
              );
            })()}
            {items.length > 0 && (
              <Text style={s.itemPreview} numberOfLines={2}>
                {items
                  .slice(0, 3)
                  .map((it) => `${it.quantity > 1 ? `${it.quantity}× ` : ''}${it.name}`)
                  .join(', ')}
                {items.length > 3 ? ` +${items.length - 3} more` : ''}
              </Text>
            )}
            {onPrint && (
              <View style={{ flexDirection: 'row', justifyContent: 'flex-end', marginTop: 2 }}>
                <Pressable
                  onPress={(e) => {
                    e.stopPropagation?.();
                    onPrint();
                  }}
                  disabled={printing}
                  style={[s.printBtn, { backgroundColor: printing ? TEXT_MUTED : BRAND }]}
                >
                  <Feather name="printer" size={11} color={BRAND_TEXT_ON} />
                  <Text style={{ fontSize: 11, fontWeight: '700', color: BRAND_TEXT_ON }}>
                    {printing ? '...' : 'Print'}
                  </Text>
                </Pressable>
              </View>
            )}
          </>
        )}
      </View>

      <Feather name="chevron-right" size={18} color={TEXT_FAINT} style={{ marginLeft: 8, alignSelf: 'center' }} />
    </Pressable>
  );
});

const s = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 12,
    backgroundColor: SURFACE,
  },
  rowBorder: {
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: BORDER,
  },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: SURFACE,
    borderRadius: 14,
    padding: 14,
    borderWidth: 1,
    borderColor: BORDER,
    marginBottom: 10,
  },
  orderRef: {
    fontSize: 15,
    fontWeight: '700',
    color: TEXT,
  },
  customerName: {
    fontSize: 13,
    fontWeight: '500',
    color: TEXT_MUTED,
  },
  total: {
    fontSize: 15,
    fontWeight: '700',
    color: TEXT,
  },
  totalExcluded: {
    color: TEXT_MUTED,
    textDecorationLine: 'line-through',
  },
  time: {
    fontSize: 11,
    color: TEXT_MUTED,
  },
  channelPill: {
    borderRadius: 5,
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  channelPillText: {
    fontSize: 9,
    fontWeight: '800',
    letterSpacing: 0.4,
  },
  statusPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 10,
    borderWidth: 1,
  },
  statusPillText: {
    fontSize: 11,
    fontWeight: '700',
  },
  meta: {
    fontSize: 11,
    color: TEXT_MUTED,
  },
  splitLine: {
    fontSize: 11,
    fontWeight: '600',
    color: PURPLE,
  },
  itemPreview: {
    fontSize: 12,
    color: TEXT_MUTED,
    lineHeight: 17,
  },
  printBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
  },
});

export default UnifiedOrderRow;
