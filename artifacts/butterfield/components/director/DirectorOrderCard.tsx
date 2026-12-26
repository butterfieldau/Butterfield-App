import { Feather } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import React from 'react';
import { Pressable, Text, View } from 'react-native';
import { normalizeOrderItems } from '@/lib/orderItems';
import { STATUS_LABEL } from '@/lib/orderStatus';
import type { ApiOrder } from '@/lib/api';
import { fmtTime, fmtScheduledFor, openMap } from './ordersHelpers';
import { Badge, Button, Card } from './kit';
import * as T from './kit/theme';

export default function DirectorOrderCard({ order, onPress, onPrint, printing }: { order: ApiOrder; onPress: () => void; onPrint: () => Promise<void> | void; printing: boolean }) {
  const isWholesale = order.orderSource === 'wholesale' || order.type === 'wholesale';
  const label = STATUS_LABEL[order.status] ?? order.status;
  const items  = normalizeOrderItems(order.items);
  const statusTone = ['completed', 'delivered', 'ready_for_pickup'].includes(order.status) ? 'green'
    : ['cancelled', 'refunded'].includes(order.status) ? 'red'
    : ['scheduled', 'pending_customer_approval'].includes(order.status) ? 'amber' : 'blue';
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`Order ${order.orderNumber ?? order.id.slice(0, 8).toUpperCase()} ${order.customerName ?? ''} ${STATUS_LABEL[order.status] ?? order.status}`}
      style={({ pressed }) => ({ marginBottom: 10, opacity: pressed ? 0.92 : 1 })}
    >
      <Card style={{ padding: 14, gap: 8 }}>
        <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 8 }}>
          <View style={{ flex: 1, gap: 2 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              <Text style={{ fontSize: 14, fontWeight: '700', color: T.NAVY }}>
                {isWholesale
                  ? `#${order.orderNumber ?? order.poReference ?? order.id.slice(0, 8).toUpperCase()}`
                  : (order.orderNumber ?? `#${order.id.slice(0, 8).toUpperCase()}`)}
              </Text>
              <Badge label={isWholesale ? 'Wholesale' : 'App'} tone={isWholesale ? 'green' : 'blue'} />
            </View>
            {!!(order.customerName) && (<Text style={{ color: T.MUTED, fontWeight: '500', fontSize: 12 }}>{order.customerName}</Text>)}
          </View>
          <View style={{ alignItems: 'flex-end', gap: 4 }}>
            <Badge label={label} tone={statusTone} />
            <Text style={{ color: T.NAVY, fontWeight: '700', fontSize: 14 }}>${((order.totalCents ?? 0) / 100).toFixed(2)}</Text>
          </View>
        </View>
        {!isWholesale && (() => {
          const isDelivery = order.type === 'delivery' || order.deliveryType === 'delivery';
          const isDineIn = (order as any).source === 'dine_in';
          const tableNumber = (order as any).tableNumber ?? null;
          return (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 6 }}>
              {isDineIn ? (
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: T.AMBER_SOFT, borderRadius: 8, paddingHorizontal: 8, paddingVertical: 3 }}>
                  <Feather name="coffee" size={11} color={T.AMBER} />
                  <Text style={{ fontSize: 11, fontWeight: '700', color: T.AMBER }}>
                    {tableNumber ? `Table ${tableNumber}` : 'Dine-In'}
                  </Text>
                </View>
              ) : (
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: isDelivery ? T.BLUE_SOFT : T.GREEN_SOFT, borderRadius: 8, paddingHorizontal: 8, paddingVertical: 3 }}>
                  <Feather name={isDelivery ? 'truck' : 'shopping-bag'} size={11} color={isDelivery ? T.BLUE : T.GREEN} />
                  <Text style={{ fontSize: 11, fontWeight: '700', color: isDelivery ? T.BLUE : T.GREEN }}>
                    {isDelivery ? 'Delivery' : (order.scheduledFor ? 'Pickup' : 'ASAP Pickup')}
                  </Text>
                </View>
              )}
              {isDelivery && (order.deliveryAddress || order.street) && (() => {
                const addr = order.deliveryAddress ?? order.street ?? '';
                return (
                  <Pressable onPress={(e) => { e.stopPropagation?.(); openMap(addr); Haptics.selectionAsync(); }}
                    style={{ flexDirection: 'row', alignItems: 'center', gap: 3, flex: 1 }}>
                    <Text style={{ fontSize: 11, color: T.BLUE, fontWeight: '400', flex: 1 }} numberOfLines={1}>{addr}</Text>
                    <Feather name="external-link" size={10} color={T.BLUE} />
                  </Pressable>
                );
              })()}
            </View>
          );
        })()}
        {!!(order.scheduledFor && !isWholesale) && (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 4 }}>
            <Feather name="clock" size={11} color={T.BLUE} />
            <Text style={{ fontSize: 11, fontWeight: '600', color: T.BLUE }}>
              Scheduled: {fmtScheduledFor(order.scheduledFor)}
            </Text>
          </View>
        )}
        {order.status === 'scheduled' && (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 2 }}>
            <Feather name="alert-circle" size={11} color={T.AMBER} />
            <Text style={{ fontSize: 11, fontWeight: '700', color: T.AMBER }}>Needs Acceptance</Text>
          </View>
        )}
        {items.length === 0 ? (
          <Text style={{ color: T.MUTED, fontWeight: '400', fontSize: 12, marginTop: 4 }}>No items</Text>
        ) : (
          <View style={{ marginTop: 4, gap: 2 }}>
            {items.slice(0, 3).map((it, idx) => (
              <View key={idx}>
                <Text style={{ color: T.MUTED, fontWeight: '500', fontSize: 12 }} numberOfLines={1}>
                  {it.quantity > 1 ? `${it.quantity}× ` : ''}{it.name}{it.variantName ? ` (${it.variantName})` : ''}
                </Text>
                {it.notableOptions.length > 0 && (
                  <Text style={{ color: T.MUTED, fontWeight: '400', fontSize: 11, marginLeft: 10 }} numberOfLines={1}>
                    {it.notableOptions.join(' · ')}
                  </Text>
                )}
              </View>
            ))}
            {items.length > 3 && (
              <Text style={{ color: T.MUTED, fontWeight: '400', fontSize: 11, fontStyle: 'italic' }}>
                +{items.length - 3} more
              </Text>
            )}
          </View>
        )}
        {items.some((it) => it.boxContents.length > 0) && (
          <View style={{ marginTop: 4, gap: 2 }}>
            {items.filter((it) => it.boxContents.length > 0).map((it, bi) => (
              <View key={bi}>
                {items.length > 1 && (
                  <Text style={{ color: T.MUTED, fontWeight: '600', fontSize: 10, letterSpacing: 0.3 }}>{it.name}:</Text>
                )}
                <Text style={{ color: T.MUTED, fontWeight: '400', fontSize: 11 }} numberOfLines={3}>
                  {it.boxContents.join(' · ')}
                </Text>
              </View>
            ))}
          </View>
        )}
        {isWholesale && (Array.isArray((order as any).editHistory) && (order as any).editHistory.length > 0 || Array.isArray((order as any).creditMemos) && (order as any).creditMemos.length > 0) && (
          <View style={{ flexDirection: 'row', gap: 4, marginTop: 4, flexWrap: 'wrap' }}>
            {Array.isArray((order as any).editHistory) && (order as any).editHistory.length > 0 && (
              <Badge label="Modified" tone="blue" />
            )}
            {Array.isArray((order as any).creditMemos) && (order as any).creditMemos.length > 0 && (
              <Badge label="Credit issued" tone="red" />
            )}
          </View>
        )}
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 6, gap: 8 }}>
          <Text style={{ color: T.MUTED, fontWeight: '400', fontSize: 11 }}>{fmtTime(order.createdAt)}</Text>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap', justifyContent: 'flex-end' }}>
            <Button title={printing ? 'Printing…' : 'Print'} icon="printer" onPress={onPrint} loading={printing} style={{ minHeight: 36, paddingHorizontal: 10 }} />
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 3 }}>
              <Feather name="chevron-right" size={12} color={T.BLUE} />
              <Text style={{ color: T.BLUE, fontWeight: '600', fontSize: 11 }}>Tap to manage</Text>
            </View>
          </View>
        </View>
      </Card>
    </Pressable>
  );
}
