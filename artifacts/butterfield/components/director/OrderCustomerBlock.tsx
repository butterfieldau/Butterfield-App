import { Feather } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import React from 'react';
import { Linking, Pressable, StyleSheet, Text, View } from 'react-native';
import type { ApiOrder } from '@/lib/api';
import { deriveOrderChannel } from '@/lib/orderStatus';
import { openMapWithChoice } from './ordersHelpers';
import {
  SURFACE,
  BORDER,
  TEXT,
  TEXT_MUTED,
  BRAND,
  AMBER,
} from './commandCenterColors';

export function OrderCustomerBlock({ order }: { order: ApiOrder }) {
  const channel = deriveOrderChannel(order);
  const isWholesale = channel === 'wholesale';
  const isPos = channel === 'pos';
  const isDineIn = order.source === 'dine_in';
  const tableNumber = order.tableNumber ?? null;

  const address = (
    order.deliveryAddress ??
    [order.street, order.suburb, order.postcode].filter(Boolean).join(', ') ??
    ''
  ).trim();
  const phone = order.customerPhone || order.contactPhone || null;
  const email = order.customerEmail || null;
  const hasQuickActions = !!(phone || email || address);

  const scheduledTs = order.scheduledFor ?? order.scheduledDate ?? null;
  const isDelivery = order.type === 'delivery' || order.deliveryType === 'delivery';

  return (
    <View style={{ gap: 12, marginBottom: 18 }}>
      {hasQuickActions && (
        <View style={{ flexDirection: 'row', gap: 10 }}>
          {phone && (
            <Pressable
              onPress={() => {
                Haptics.selectionAsync();
                Linking.openURL(`tel:${phone}`);
              }}
              style={({ pressed }) => [s.contactBtn, { opacity: pressed ? 0.8 : 1 }]}
            >
              <Feather name="phone" size={18} color={BRAND} />
              <Text style={s.contactLabel}>Call</Text>
            </Pressable>
          )}
          {email && (
            <Pressable
              onPress={() => {
                Haptics.selectionAsync();
                Linking.openURL(`mailto:${email}`);
              }}
              style={({ pressed }) => [s.contactBtn, { opacity: pressed ? 0.8 : 1 }]}
            >
              <Feather name="mail" size={18} color={BRAND} />
              <Text style={s.contactLabel}>Email</Text>
            </Pressable>
          )}
          {address.length > 0 && (
            <Pressable
              onPress={() => {
                Haptics.selectionAsync();
                openMapWithChoice(address);
              }}
              style={({ pressed }) => [s.contactBtn, { flex: 1.8, opacity: pressed ? 0.8 : 1 }]}
            >
              <Feather name="map-pin" size={18} color={BRAND} />
              <Text style={[s.contactLabel, { flex: 1 }]} numberOfLines={1}>
                {address}
              </Text>
            </Pressable>
          )}
        </View>
      )}

      <View style={s.card}>
        <Text style={s.cardTitle}>
          {isWholesale ? 'Account & Delivery' : isPos ? 'Customer & Terminal' : 'Customer & Fulfilment'}
        </Text>
        <View style={{ gap: 8, marginTop: 10 }}>
          {order.customerName ? (
            <View style={s.row}>
              <Feather name={isWholesale ? 'briefcase' : 'user'} size={14} color={TEXT_MUTED} />
              <Text style={s.rowValue}>{order.customerName}</Text>
            </View>
          ) : null}

          {isPos && order.operatorName ? (
            <View style={s.row}>
              <Feather name="monitor" size={14} color={TEXT_MUTED} />
              <Text style={s.rowValue}>Operator: {order.operatorName}</Text>
            </View>
          ) : null}

          {order.contactName && order.contactName !== order.customerName ? (
            <View style={s.row}>
              <Feather name="user-check" size={14} color={TEXT_MUTED} />
              <Text style={s.rowValue}>Contact: {order.contactName}</Text>
            </View>
          ) : null}

          {phone ? (
            <View style={s.row}>
              <Feather name="phone" size={14} color={TEXT_MUTED} />
              <Text style={s.rowValue}>{phone}</Text>
            </View>
          ) : null}

          {email ? (
            <View style={s.row}>
              <Feather name="mail" size={14} color={TEXT_MUTED} />
              <Text style={s.rowValue}>{email}</Text>
            </View>
          ) : null}

          {order.companyAbn ? (
            <View style={s.row}>
              <Feather name="hash" size={14} color={TEXT_MUTED} />
              <Text style={s.rowValue}>ABN {order.companyAbn}</Text>
            </View>
          ) : null}

          {isWholesale && order.poReference ? (
            <View style={s.row}>
              <Feather name="file-text" size={14} color={TEXT_MUTED} />
              <Text style={s.rowValue}>PO Ref: {order.poReference}</Text>
            </View>
          ) : null}

          {isDineIn ? (
            <View style={s.dineInPill}>
              <Feather name="coffee" size={14} color={AMBER} />
              <Text style={{ fontSize: 13, fontWeight: '700', color: AMBER }}>
                Dine-in{tableNumber ? ` · Table ${tableNumber}` : ''}
              </Text>
            </View>
          ) : !isPos ? (
            <View style={s.row}>
              <Feather name={isDelivery ? 'truck' : 'shopping-bag'} size={14} color={TEXT_MUTED} />
              <Text style={s.rowValue}>
                {isDelivery ? 'Delivery' : scheduledTs ? 'Scheduled Pickup' : 'ASAP Pickup'}
              </Text>
            </View>
          ) : null}

          {scheduledTs ? (
            <View style={s.row}>
              <Feather name="calendar" size={14} color={TEXT_MUTED} />
              <Text style={s.rowValue}>
                {new Date(scheduledTs).toLocaleDateString('en-AU', {
                  weekday: 'short',
                  day: 'numeric',
                  month: 'short',
                  year: 'numeric',
                  timeZone: 'Australia/Sydney',
                })}
                {!isWholesale
                  ? ` at ${new Date(scheduledTs).toLocaleTimeString('en-AU', {
                      hour: 'numeric',
                      minute: '2-digit',
                      hour12: true,
                      timeZone: 'Australia/Sydney',
                    })}`
                  : ''}
              </Text>
            </View>
          ) : null}

          {address.length > 0 ? (
            <Pressable
              onPress={() => {
                Haptics.selectionAsync();
                openMapWithChoice(address);
              }}
              style={s.addrRow}
            >
              <Feather name="navigation" size={14} color={BRAND} />
              <Text style={{ flex: 1, fontSize: 13, color: BRAND, fontWeight: '500' }}>{address}</Text>
              <Feather name="external-link" size={12} color={BRAND} />
            </Pressable>
          ) : null}
        </View>
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  contactBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: SURFACE,
    borderRadius: 14,
    paddingVertical: 12,
    paddingHorizontal: 10,
    borderWidth: 1,
    borderColor: BORDER,
  },
  contactLabel: {
    fontSize: 14,
    fontWeight: '600',
    color: BRAND,
  },
  card: {
    backgroundColor: SURFACE,
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: BORDER,
  },
  cardTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: TEXT,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  rowValue: {
    flex: 1,
    fontSize: 14,
    color: TEXT,
  },
  dineInPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#FEF3C7',
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  addrRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#EFF6FF',
    borderRadius: 10,
    padding: 10,
    borderWidth: 1,
    borderColor: '#BFDBFE',
  },
});

export default OrderCustomerBlock;
