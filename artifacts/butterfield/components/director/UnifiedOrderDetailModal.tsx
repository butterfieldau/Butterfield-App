import { Feather } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import React, { useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Keyboard,
  KeyboardAvoidingView,
  Linking,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { normalizeOrderItems } from '@/lib/orderItems';
import {
  ACTION_LABEL,
  CHANNEL_CONFIG,
  deriveFulfilmentStatus,
  deriveOrderChannel,
  derivePaymentStatus,
  getCustomerNextStatuses,
  isWholesaleOrderPaid,
  PAYMENT_STATUS_COLORS,
  PAYMENT_STATUS_LABEL,
  STATUS_COLORS,
  STATUS_LABEL,
  WHOLESALE_ALL_STATUSES,
  WHOLESALE_FORWARD,
  WHOLESALE_NEXT,
} from '@/lib/orderStatus';
import type { ApiOrder } from '@/lib/api';
import { api } from '@/lib/api';
import { fmtCents, fmtTime } from './ordersHelpers';
import { OrderCustomerBlock } from './OrderCustomerBlock';
import { OrderTransactionHistory } from './OrderTransactionHistory';
import {
  BG,
  SURFACE,
  SURFACE_RAISED,
  BORDER,
  TEXT,
  TEXT_MUTED,
  TEXT_FAINT,
  BRAND,
  BRAND_TEXT_ON,
  GREEN,
  GREEN_DIM,
  AMBER,
  AMBER_DIM,
  RED,
  RED_DIM,
  PURPLE,
  PURPLE_DIM,
} from './commandCenterColors';

const TWO_WEEKS_MS = 14 * 24 * 60 * 60 * 1000;

function getTimeline(order: ApiOrder): { label: string; done: boolean; current: boolean }[] {
  const channel = deriveOrderChannel(order);
  const fulfilment = deriveFulfilmentStatus(order);
  const isDelivery = order.type === 'delivery' || order.deliveryType === 'delivery';
  const isScheduled = !!order.scheduledFor;

  let steps: string[];
  let labels: string[];

  if (channel === 'wholesale') {
    steps = ['pending', 'processing', 'dispatched', 'delivered'];
    labels = ['Pending', 'Processing', 'Dispatched', 'Delivered'];
  } else if (isDelivery) {
    steps = ['scheduled', 'accepted', 'being_prepared', 'out_for_delivery', 'completed'];
    labels = ['Received', 'Confirmed', 'Preparing', 'Out for Delivery', 'Completed'];
  } else if (isScheduled) {
    steps = ['scheduled', 'accepted', 'being_prepared', 'ready_for_pickup', 'completed'];
    labels = ['Received', 'Confirmed', 'Preparing', 'Ready', 'Completed'];
  } else {
    steps = ['received', 'being_prepared', 'completed'];
    labels = ['Received', 'Preparing', 'Completed'];
  }

  const currentIdx = steps.indexOf(fulfilment);
  return steps.map((_, i) => ({
    label: labels[i],
    done: currentIdx > i,
    current: i === currentIdx,
  }));
}

function TimelineStep({ label, done, current }: { label: string; done: boolean; current: boolean }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
      <View
        style={[
          d.timelineDot,
          done && { backgroundColor: GREEN },
          current && { backgroundColor: BRAND },
          !done && !current && { backgroundColor: '#E5E7EB' },
        ]}
      >
        {done && <Feather name="check" size={12} color="#fff" />}
        {current && <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: '#fff' }} />}
      </View>
      <Text style={{ fontSize: 15, fontWeight: current ? '600' : '400', color: done || current ? TEXT : TEXT_MUTED }}>
        {label}
      </Text>
    </View>
  );
}

function SecondaryActionRow({
  icon,
  label,
  onPress,
  loading,
  border = true,
}: {
  icon: React.ComponentProps<typeof Feather>['name'];
  label: string;
  onPress: () => void;
  loading?: boolean;
  border?: boolean;
}) {
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [
        d.actionRow,
        !border && { borderBottomWidth: 0 },
        pressed && { backgroundColor: '#F8F8F8' },
      ]}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', flex: 1, gap: 12 }}>
        {loading ? (
          <ActivityIndicator color={BRAND} size="small" style={{ width: 22 }} />
        ) : (
          <Feather name={icon} size={18} color={BRAND} />
        )}
        <Text style={{ fontSize: 15, color: TEXT, fontWeight: '500' }}>{label}</Text>
      </View>
      <Feather name="chevron-right" size={18} color="#C7C7CC" />
    </Pressable>
  );
}

export interface UnifiedOrderDetailModalProps {
  order: ApiOrder | null;
  visible: boolean;
  onClose: () => void;
  onStatusChange?: (id: string, status: string, cancelReason?: string) => Promise<void>;
  onAcceptOrder?: (id: string) => Promise<void>;
  onPrintReceipt?: () => Promise<void>;
  onViewInvoice?: () => Promise<void>;
  printing?: boolean;
  canCancelRefund?: boolean;
  // Wholesale actions
  onEditWholesale?: (order: ApiOrder) => void;
  onAdjustWholesale?: (order: ApiOrder) => void;
  onSendRevisedInvoice?: (order: ApiOrder) => void;
  onMarkPaid?: (order: ApiOrder) => void;
  // POS actions
  onPosVoid?: (order: ApiOrder) => Promise<void> | void;
  onPosRestore?: (order: ApiOrder) => Promise<void> | void;
  onPosRefund?: (order: ApiOrder, reason?: string) => Promise<void> | void;
}

export function UnifiedOrderDetailModal({
  order,
  visible,
  onClose,
  onStatusChange,
  onAcceptOrder,
  onPrintReceipt,
  onViewInvoice,
  printing = false,
  canCancelRefund = false,
  onEditWholesale,
  onAdjustWholesale,
  onSendRevisedInvoice,
  onMarkPaid,
  onPosVoid,
  onPosRestore,
  onPosRefund,
}: UnifiedOrderDetailModalProps) {
  const insets = useSafeAreaInsets();
  const [updating, setUpdating] = useState(false);
  const [accepting, setAccepting] = useState(false);
  const [showCancelModal, setShowCancelModal] = useState(false);
  const [cancelReasonText, setCancelReasonText] = useState('');
  const [pendingStatus, setPendingStatus] = useState('');
  // App Modify Order sheet state
  const [showModifySheet, setShowModifySheet] = useState(false);
  const [modifyItems, setModifyItems] = useState<any[]>([]);
  const [modifyReason, setModifyReason] = useState('');
  const [modifyLoading, setModifyLoading] = useState(false);
  const [availProds, setAvailProds] = useState<any[]>([]);
  const [loadingProds, setLoadingProds] = useState(false);
  const [prodPickerQ, setProdPickerQ] = useState('');

  if (!order) return null;

  const channel = deriveOrderChannel(order);
  const channelCfg = CHANNEL_CONFIG[channel];
  const isWholesale = channel === 'wholesale';
  const isPos = channel === 'pos';
  const isApp = channel === 'app';

  const fulfilmentStatus = deriveFulfilmentStatus(order);
  const paymentStatus = derivePaymentStatus(order);
  const fulfilmentColors = STATUS_COLORS[fulfilmentStatus] ?? { bg: '#F3F4F6', text: '#4B5563' };
  const fulfilmentLabel = order.fulfilmentLabel ?? STATUS_LABEL[fulfilmentStatus] ?? fulfilmentStatus;
  const paymentColors = PAYMENT_STATUS_COLORS[paymentStatus] ?? { bg: '#F3F4F6', text: '#4B5563' };
  const paymentLabel = order.paymentLabel ?? PAYMENT_STATUS_LABEL[paymentStatus] ?? paymentStatus;

  const items = normalizeOrderItems(order.items);
  const rawRef = isWholesale
    ? (order.orderNumber ?? order.invoiceNumber ?? order.poReference ?? order.id.slice(0, 8).toUpperCase())
    : (order.orderNumber ?? order.id.slice(0, 8).toUpperCase());
  const orderRef = rawRef.startsWith('#') ? rawRef : `#${rawRef}`;

  const withinCancelWindow = Date.now() - new Date(order.updatedAt).getTime() < TWO_WEEKS_MS;
  const rawNext = isWholesale
    ? (WHOLESALE_NEXT[order.status] ?? [])
    : isApp
    ? getCustomerNextStatuses(order)
    : [];
  const nextWithWindow =
    canCancelRefund &&
    (order.status === 'completed' || order.status === 'delivered') &&
    withinCancelWindow &&
    !isPos
      ? ['cancelled', 'refunded']
      : rawNext;
  const next = canCancelRefund
    ? nextWithWindow
    : nextWithWindow.filter((s: string) => s !== 'cancelled' && s !== 'refunded');

  const discountCents = order.discountCents ?? 0;
  const surchargeCents = order.surchargeCents ?? 0;
  const tipCents = order.tipCents ?? 0;
  const deliveryFeeCents = order.deliveryFeeCents ?? 0;
  const loyaltyUsed = order.loyaltyPointsUsed ?? 0;
  const loyaltyEarned = order.loyaltyPointsEarned ?? 0;

  const isTerminalNegative = ['cancelled', 'refunded', 'voided'].includes(order.status);
  const timeline = isPos ? [] : getTimeline(order);

  // POS action eligibility
  const canPosVoid = isPos && !!onPosVoid && !['voided', 'cancelled', 'refunded', 'completed'].includes(order.status);
  const canPosRestore = isPos && !!onPosRestore && order.status === 'voided';
  const canPosRefund = isPos && !!onPosRefund && order.status === 'completed';

  const triggerCancel = (status: string) => {
    setPendingStatus(status);
    setCancelReasonText('');
    setShowCancelModal(true);
  };

  const handleWholesaleForward = () => {
    if (!onStatusChange) return;
    const forwardStatus = WHOLESALE_FORWARD[order.status];
    if (!forwardStatus) return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    setUpdating(true);
    onStatusChange(order.id, forwardStatus).finally(() => setUpdating(false));
  };

  const handleWholesaleUpdateStatus = () => {
    if (!onStatusChange) return;
    const options = WHOLESALE_ALL_STATUSES.filter((s) => s !== order.status);
    if (options.length === 0) return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    Alert.alert('Update Fulfilment Status', 'Move this order to:', [
      ...options.map((s) => ({
        text: STATUS_LABEL[s] ?? s,
        onPress: () => {
          setUpdating(true);
          onStatusChange(order.id, s).finally(() => setUpdating(false));
        },
      })),
      { text: 'Dismiss', style: 'cancel' as const },
    ]);
  };

  const handleWholesaleCancelRefund = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    Alert.alert('Cancel or Refund', 'Choose an action:', [
      { text: 'Cancel Order', onPress: () => triggerCancel('cancelled') },
      { text: 'Process Refund', onPress: () => triggerCancel('refunded') },
      { text: 'Dismiss', style: 'cancel' as const },
    ]);
  };

  const handleAppChangeStatus = () => {
    if (!onStatusChange) return;
    if (next.length === 0) {
      Alert.alert('No Changes Available', `This order is ${fulfilmentLabel} and has no further status options.`);
      return;
    }
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    Alert.alert('Update Fulfilment Status', 'Select action:', [
      ...next.map((s) => ({
        text: ACTION_LABEL[s] ?? STATUS_LABEL[s] ?? s,
        onPress: () => {
          if (s === 'cancelled' || s === 'refunded') {
            triggerCancel(s);
          } else {
            setUpdating(true);
            onStatusChange(order.id, s).finally(() => setUpdating(false));
          }
        },
      })),
      { text: 'Dismiss', style: 'cancel' as const },
    ]);
  };

  const handleConfirmCancel = async () => {
    if (!cancelReasonText.trim()) return;
    Keyboard.dismiss();
    const reason = cancelReasonText.trim();
    setShowCancelModal(false);
    setCancelReasonText('');
    setUpdating(true);
    try {
      if (isPos && pendingStatus === 'refunded' && onPosRefund) {
        await onPosRefund(order, reason);
      } else if (onStatusChange) {
        await onStatusChange(order.id, pendingStatus, reason);
      }
    } finally {
      setUpdating(false);
    }
  };

  return (
    <Modal visible={visible} animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose}>
      <View style={{ flex: 1, backgroundColor: BG }}>
        {/* Back nav bar */}
        <View style={{ paddingTop: insets.top + 4, paddingHorizontal: 4, backgroundColor: BG }}>
          <Pressable
            onPress={onClose}
            style={({ pressed }) => ({
              flexDirection: 'row',
              alignItems: 'center',
              padding: 8,
              opacity: pressed ? 0.7 : 1,
            })}
          >
            <Feather name="chevron-left" size={26} color={BRAND} />
            <Text style={{ fontSize: 17, fontWeight: '500', color: BRAND }}>Orders</Text>
          </Pressable>
        </View>

        <ScrollView
          contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: insets.bottom + 40 }}
          showsVerticalScrollIndicator={false}
        >
          {/* Hero header with separated Channel, Fulfilment, and Payment badges */}
          <View style={{ marginTop: 6, marginBottom: 16, gap: 6 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
              <Text style={d.heroOrder} numberOfLines={1}>
                {orderRef}
              </Text>
              <View style={[d.channelBadge, { backgroundColor: channelCfg.bg }]}>
                <Feather name={channelCfg.icon} size={11} color={channelCfg.text} />
                <Text style={[d.channelBadgeText, { color: channelCfg.text }]}>{channelCfg.shortLabel}</Text>
              </View>
            </View>

            {order.customerName ? <Text style={d.heroName}>{order.customerName}</Text> : null}

            <Text style={d.heroDate}>
              {new Date(order.createdAt).toLocaleDateString('en-AU', {
                weekday: 'short',
                day: 'numeric',
                month: 'short',
                year: 'numeric',
                timeZone: 'Australia/Sydney',
              })}{' '}
              · {fmtTime(order.createdAt)}
            </Text>

            {/* Distinct Fulfilment vs Payment status pills */}
            <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap', marginTop: 4 }}>
              <View style={[d.statusChip, { backgroundColor: fulfilmentColors.bg, borderColor: fulfilmentColors.text + '35' }]}>
                <Text style={[d.statusChipLabel, { color: fulfilmentColors.text }]}>Fulfilment:</Text>
                <Text style={[d.statusChipVal, { color: fulfilmentColors.text }]}>{fulfilmentLabel}</Text>
              </View>
              <View style={[d.statusChip, { backgroundColor: paymentColors.bg, borderColor: paymentColors.text + '35' }]}>
                <Text style={[d.statusChipLabel, { color: paymentColors.text }]}>Payment:</Text>
                <Text style={[d.statusChipVal, { color: paymentColors.text }]}>{paymentLabel}</Text>
              </View>
            </View>
          </View>

          {/* Scheduled awaiting acceptance banner (App) */}
          {isApp && order.status === 'scheduled' && onAcceptOrder && (
            <View style={{ backgroundColor: AMBER_DIM, borderRadius: 16, padding: 16, borderWidth: 1, borderColor: AMBER + '50', gap: 12, marginBottom: 16 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <Feather name="clock" size={16} color={AMBER} />
                <Text style={{ fontSize: 14, fontWeight: '700', color: AMBER, flex: 1 }}>Awaiting Acceptance</Text>
              </View>
              <Pressable
                onPress={() => {
                  Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
                  Alert.alert('Accept Order', `Confirm this ${order.type === 'delivery' ? 'delivery' : 'pickup'} order?`, [
                    { text: 'Cancel', style: 'cancel' },
                    {
                      text: 'Accept',
                      onPress: () => {
                        setAccepting(true);
                        onAcceptOrder(order.id).finally(() => setAccepting(false));
                      },
                    },
                  ]);
                }}
                disabled={accepting}
                style={{ backgroundColor: accepting ? TEXT_MUTED : AMBER, borderRadius: 12, height: 46, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 }}
              >
                {accepting ? (
                  <ActivityIndicator color="#fff" size="small" />
                ) : (
                  <>
                    <Feather name="check-circle" size={14} color="#fff" />
                    <Text style={{ color: '#fff', fontWeight: '700', fontSize: 14 }}>
                      Accept & Confirm {order.type === 'delivery' ? 'Delivery' : 'Pickup'}
                    </Text>
                  </>
                )}
              </Pressable>
            </View>
          )}

          {/* Pending customer approval banner (App) */}
          {isApp && order.status === 'pending_customer_approval' && (
            <View style={{ backgroundColor: AMBER_DIM, borderRadius: 16, padding: 16, borderWidth: 1, borderColor: AMBER + '50', gap: 8, marginBottom: 16 }}>
              <Text style={{ fontSize: 14, fontWeight: '700', color: AMBER }}>Awaiting Customer Approval</Text>
              {order.modificationReason ? (
                <Text style={{ fontSize: 13, color: AMBER, fontStyle: 'italic' }}>Reason: "{order.modificationReason}"</Text>
              ) : null}
            </View>
          )}

          {/* Customer / Account / Fulfilment summary block */}
          <OrderCustomerBlock order={order} />

          {/* Fulfilment timeline (App & Wholesale) */}
          {!isPos && !isTerminalNegative && timeline.length > 0 && (
            <View style={[d.card, { marginBottom: 18 }]}>
              <Text style={d.cardTitle}>Fulfilment Progress</Text>
              <View style={{ gap: 14, marginTop: 14 }}>
                {timeline.map((step, i) => (
                  <TimelineStep key={i} label={step.label} done={step.done} current={step.current} />
                ))}
              </View>
              {onStatusChange &&
                (isWholesale
                  ? fulfilmentStatus !== 'delivered' && WHOLESALE_ALL_STATUSES.filter((s) => s !== order.status).length > 0
                  : next.length > 0) && (
                  <Pressable
                    onPress={isWholesale ? handleWholesaleUpdateStatus : handleAppChangeStatus}
                    disabled={updating}
                    style={{
                      flexDirection: 'row',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: 6,
                      marginTop: 16,
                      paddingTop: 14,
                      borderTopWidth: StyleSheet.hairlineWidth,
                      borderTopColor: BORDER,
                    }}
                  >
                    {updating ? (
                      <ActivityIndicator color={BRAND} size="small" />
                    ) : (
                      <>
                        <Feather name="edit-3" size={14} color={BRAND} />
                        <Text style={{ color: BRAND, fontWeight: '600', fontSize: 14 }}>Update Fulfilment Status</Text>
                      </>
                    )}
                  </Pressable>
                )}
            </View>
          )}

          {/* Primary fulfilment CTA (App & Wholesale) */}
          {isWholesale && onStatusChange && WHOLESALE_FORWARD[order.status] && (
            <Pressable
              onPress={handleWholesaleForward}
              disabled={updating}
              style={({ pressed }) => [d.primaryBtn, { opacity: pressed || updating ? 0.8 : 1 }]}
            >
              {updating ? (
                <ActivityIndicator color="#fff" size="small" />
              ) : (
                <Text style={d.primaryBtnText}>
                  {ACTION_LABEL[WHOLESALE_FORWARD[order.status]] ??
                    `Mark as ${STATUS_LABEL[WHOLESALE_FORWARD[order.status]] ?? ''}`}
                </Text>
              )}
            </Pressable>
          )}

          {isApp && onStatusChange && next.filter((s) => s !== 'cancelled' && s !== 'refunded').length > 0 && (
            <Pressable
              onPress={handleAppChangeStatus}
              disabled={updating}
              style={({ pressed }) => [d.primaryBtn, { opacity: pressed || updating ? 0.8 : 1 }]}
            >
              {updating ? (
                <ActivityIndicator color="#fff" size="small" />
              ) : (
                <Text style={d.primaryBtnText}>
                  {ACTION_LABEL[next.filter((s) => s !== 'cancelled' && s !== 'refunded')[0]] ??
                    `Mark as ${STATUS_LABEL[next.filter((s) => s !== 'cancelled' && s !== 'refunded')[0]] ?? ''}`}
                </Text>
              )}
            </Pressable>
          )}

          {/* App Modify Order button */}
          {isApp && ['received', 'scheduled', 'accepted', 'being_prepared'].includes(order.status) && (
            <Pressable
              onPress={async () => {
                Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
                setModifyItems(
                  normalizeOrderItems(order.items).map((li) => ({
                    productId: (li as any).productId ?? null,
                    variantId: (li as any).variantId ?? null,
                    name: li.name,
                    variantName: li.variantName,
                    quantity: li.quantity,
                    unitCents: (li as any).unitCents ?? Math.round(li.lineTotalCents / Math.max(li.quantity, 1)),
                  })),
                );
                setModifyReason('');
                setProdPickerQ('');
                setShowModifySheet(true);
                setLoadingProds(true);
                try {
                  const res = await api.director.availableProductsForOrder(order.id);
                  setAvailProds(res.data ?? []);
                } catch {
                  setAvailProds([]);
                } finally {
                  setLoadingProds(false);
                }
              }}
              style={({ pressed }) => [
                {
                  flexDirection: 'row',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: 8,
                  height: 46,
                  borderRadius: 14,
                  backgroundColor: AMBER_DIM,
                  borderWidth: 1,
                  borderColor: AMBER + '40',
                  marginBottom: 16,
                  opacity: pressed ? 0.8 : 1,
                },
              ]}
            >
              <Feather name="edit-2" size={15} color={AMBER} />
              <Text style={{ color: AMBER, fontWeight: '600', fontSize: 15 }}>Modify Order</Text>
            </Pressable>
          )}

          {/* Order Items & Totals */}
          <View style={[d.card, { marginBottom: 18 }]}>
            <View style={{ paddingBottom: 12, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: BORDER, marginBottom: 12 }}>
              <Text style={d.cardTitle}>Order Items ({items.length})</Text>
            </View>
            {items.length === 0 ? (
              <Text style={{ fontSize: 13, color: TEXT_MUTED }}>No line items recorded.</Text>
            ) : (
              items.map((item, i) => (
                <View
                  key={i}
                  style={[
                    { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', paddingBottom: 10, gap: 8 },
                    i < items.length - 1 && { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: BORDER, marginBottom: 10 },
                  ]}
                >
                  <View style={{ flex: 1, gap: 2 }}>
                    <Text style={{ fontSize: 15, fontWeight: '500', color: TEXT }}>
                      <Text style={{ color: TEXT_MUTED }}>{item.quantity}×  </Text>
                      {item.name}
                      {item.variantName ? ` · ${item.variantName}` : ''}
                      {item.isFreeReward ? ' 🎁' : ''}
                    </Text>
                    {item.notableOptions.length > 0 && (
                      <Text style={{ fontSize: 12, color: TEXT_MUTED, marginLeft: 24 }}>{item.notableOptions.join(' · ')}</Text>
                    )}
                    {item.baristaNote ? (
                      <Text style={{ fontSize: 12, color: TEXT_MUTED, marginLeft: 24, fontStyle: 'italic' }}>"{item.baristaNote}"</Text>
                    ) : null}
                    {item.boxContents.length > 0 && (
                      <View style={{ marginLeft: 24, marginTop: 2, gap: 1 }}>
                        {item.boxContents.map((cookie, ci) => (
                          <Text key={ci} style={{ fontSize: 12, color: TEXT_MUTED }}>
                            · {cookie}
                          </Text>
                        ))}
                      </View>
                    )}
                  </View>
                  <Text style={{ fontSize: 15, fontWeight: '600', color: TEXT, flexShrink: 0 }}>
                    {fmtCents(item.lineTotalCents)}
                  </Text>
                </View>
              ))
            )}

            {/* Totals breakdown */}
            <View style={{ borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: BORDER, paddingTop: 12, marginTop: 4, gap: 6 }}>
              {discountCents > 0 && (
                <View style={d.totalRow}>
                  <Text style={d.totalLabel}>Discount</Text>
                  <Text style={[d.totalVal, { color: GREEN }]}>−{fmtCents(discountCents)}</Text>
                </View>
              )}
              {loyaltyUsed > 0 && (
                <View style={d.totalRow}>
                  <Text style={d.totalLabel}>Points redeemed</Text>
                  <Text style={[d.totalVal, { color: GREEN }]}>−{loyaltyUsed} pts</Text>
                </View>
              )}
              {deliveryFeeCents > 0 && (
                <View style={d.totalRow}>
                  <Text style={d.totalLabel}>Delivery fee</Text>
                  <Text style={d.totalVal}>{fmtCents(deliveryFeeCents)}</Text>
                </View>
              )}
              {surchargeCents > 0 && (
                <View style={d.totalRow}>
                  <Text style={d.totalLabel}>Card surcharge</Text>
                  <Text style={d.totalVal}>{fmtCents(surchargeCents)}</Text>
                </View>
              )}
              {tipCents > 0 && (
                <View style={d.totalRow}>
                  <Text style={d.totalLabel}>Tip</Text>
                  <Text style={d.totalVal}>{fmtCents(tipCents)}</Text>
                </View>
              )}
              <View style={[d.totalRow, { paddingTop: 8, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: BORDER }]}>
                <Text style={{ fontSize: 17, fontWeight: '700', color: TEXT }}>Total</Text>
                <Text style={{ fontSize: 17, fontWeight: '700', color: TEXT }}>{fmtCents(order.totalCents ?? 0)}</Text>
              </View>
              {loyaltyEarned > 0 && (
                <View style={d.totalRow}>
                  <Text style={{ fontSize: 12, color: TEXT_MUTED }}>Points earned</Text>
                  <Text style={{ fontSize: 12, color: AMBER, fontWeight: '600' }}>+{loyaltyEarned} pts</Text>
                </View>
              )}
            </View>
          </View>

          {/* Unified Transaction & Payment History */}
          <OrderTransactionHistory order={order} />

          {/* Secondary utility actions */}
          {(onPrintReceipt || (isWholesale && onViewInvoice && (order.invoicePdfUrl || order.invoiceUrl || order.stripeInvoiceId)) || order.customerEmail) && (
            <View style={[d.card, { marginBottom: 18, paddingVertical: 4 }]}>
              {onPrintReceipt && (
                <SecondaryActionRow
                  icon="printer"
                  label={isPos ? 'Reprint Receipt' : 'Print Receipt'}
                  onPress={onPrintReceipt}
                  loading={printing}
                  border={!!(isWholesale && onViewInvoice && (order.invoicePdfUrl || order.invoiceUrl || order.stripeInvoiceId)) || !!order.customerEmail}
                />
              )}
              {isWholesale && onViewInvoice && (order.invoicePdfUrl || order.invoiceUrl || order.stripeInvoiceId) && (
                <SecondaryActionRow
                  icon="file-text"
                  label={`View Invoice ${order.invoiceNumber ?? ''}`.trim()}
                  onPress={onViewInvoice}
                  border={!!order.customerEmail}
                />
              )}
              {order.customerEmail && (
                <SecondaryActionRow
                  icon="mail"
                  label="Email Customer"
                  onPress={() => {
                    Haptics.selectionAsync();
                    Linking.openURL(`mailto:${order.customerEmail}`);
                  }}
                  border={false}
                />
              )}
            </View>
          )}

          {/* POS-specific actions */}
          {isPos && (canPosVoid || canPosRestore || canPosRefund) && (
            <View style={{ gap: 10, marginBottom: 18 }}>
              {canPosRefund && (
                <Pressable
                  onPress={() => triggerCancel('refunded')}
                  disabled={updating}
                  style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, height: 48, borderRadius: 14, backgroundColor: PURPLE_DIM, borderWidth: 1, borderColor: PURPLE + '40' }}
                >
                  <Feather name="rotate-ccw" size={15} color={PURPLE} />
                  <Text style={{ color: PURPLE, fontWeight: '700', fontSize: 15 }}>Refund POS Transaction</Text>
                </Pressable>
              )}
              {canPosVoid && (
                <Pressable
                  onPress={() => {
                    Alert.alert('Void Transaction', `Void ${orderRef}?`, [
                      { text: 'Cancel', style: 'cancel' },
                      {
                        text: 'Void',
                        style: 'destructive',
                        onPress: () => {
                          setUpdating(true);
                          Promise.resolve(onPosVoid?.(order)).finally(() => setUpdating(false));
                        },
                      },
                    ]);
                  }}
                  disabled={updating}
                  style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, height: 48, borderRadius: 14, backgroundColor: RED_DIM, borderWidth: 1, borderColor: RED + '40' }}
                >
                  <Feather name="x-circle" size={15} color={RED} />
                  <Text style={{ color: RED, fontWeight: '700', fontSize: 15 }}>Void Transaction</Text>
                </Pressable>
              )}
              {canPosRestore && (
                <Pressable
                  onPress={() => {
                    Alert.alert('Restore Transaction', `Restore ${orderRef} from voided status?`, [
                      { text: 'Cancel', style: 'cancel' },
                      {
                        text: 'Restore',
                        onPress: () => {
                          setUpdating(true);
                          Promise.resolve(onPosRestore?.(order)).finally(() => setUpdating(false));
                        },
                      },
                    ]);
                  }}
                  disabled={updating}
                  style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, height: 48, borderRadius: 14, backgroundColor: GREEN_DIM, borderWidth: 1, borderColor: GREEN + '40' }}
                >
                  <Feather name="rotate-ccw" size={15} color={GREEN} />
                  <Text style={{ color: GREEN, fontWeight: '700', fontSize: 15 }}>Restore Voided Transaction</Text>
                </Pressable>
              )}
            </View>
          )}

          {/* Wholesale-specific actions */}
          {isWholesale && (
            <View style={{ gap: 10, marginBottom: 18 }}>
              {onEditWholesale && !isWholesaleOrderPaid(order) && !['dispatched', 'delivered', 'cancelled', 'refunded', 'completed'].includes(order.status) && (
                <Pressable
                  onPress={() => {
                    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                    onEditWholesale(order);
                  }}
                  style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, height: 48, borderRadius: 14, backgroundColor: BRAND + '12', borderWidth: 1, borderColor: BRAND + '40' }}
                >
                  <Feather name="edit-3" size={15} color={BRAND} />
                  <Text style={{ color: BRAND, fontWeight: '600', fontSize: 15 }}>Edit Items</Text>
                </Pressable>
              )}
              {onMarkPaid && !isWholesaleOrderPaid(order) && !isTerminalNegative && (
                <Pressable
                  onPress={() => {
                    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                    onMarkPaid(order);
                  }}
                  style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, height: 48, borderRadius: 14, backgroundColor: GREEN_DIM, borderWidth: 1, borderColor: GREEN + '40' }}
                >
                  <Feather name="check-circle" size={15} color={GREEN} />
                  <Text style={{ color: GREEN, fontWeight: '600', fontSize: 15 }}>Mark as Paid</Text>
                </Pressable>
              )}
              {onAdjustWholesale && isWholesaleOrderPaid(order) && (
                <Pressable
                  onPress={() => {
                    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                    onAdjustWholesale(order);
                  }}
                  style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, height: 48, borderRadius: 14, backgroundColor: RED_DIM, borderWidth: 1, borderColor: RED + '40' }}
                >
                  <Feather name="refresh-ccw" size={15} color={RED} />
                  <Text style={{ color: RED, fontWeight: '600', fontSize: 15 }}>Adjust / Credit</Text>
                </Pressable>
              )}
              {onSendRevisedInvoice && ((order.editHistory?.length ?? 0) > 0 || (order.creditMemos?.length ?? 0) > 0) && (
                <Pressable
                  onPress={() => {
                    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                    Alert.alert('Send Revised Invoice', 'Resend an updated invoice to the accounts email?', [
                      { text: 'Cancel', style: 'cancel' },
                      { text: 'Send', onPress: () => onSendRevisedInvoice(order) },
                    ]);
                  }}
                  style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, height: 48, borderRadius: 14, backgroundColor: PURPLE_DIM, borderWidth: 1, borderColor: PURPLE + '40' }}
                >
                  <Feather name="send" size={15} color={PURPLE} />
                  <Text style={{ color: PURPLE, fontWeight: '600', fontSize: 15 }}>Resend Revised Invoice</Text>
                </Pressable>
              )}
              {canCancelRefund && !isTerminalNegative && onStatusChange && (
                <Pressable
                  onPress={handleWholesaleCancelRefund}
                  style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, height: 48, borderRadius: 14, backgroundColor: RED_DIM, borderWidth: 1, borderColor: RED + '40' }}
                >
                  <Feather name="x-circle" size={15} color={RED} />
                  <Text style={{ color: RED, fontWeight: '600', fontSize: 15 }}>Cancel / Refund Order</Text>
                </Pressable>
              )}
            </View>
          )}

          {/* Notes */}
          {order.notes ? (
            <View style={[d.card, { marginBottom: 18 }]}>
              <Text style={d.cardTitle}>Notes</Text>
              <Text style={{ fontSize: 14, color: TEXT, marginTop: 8, lineHeight: 20 }}>{order.notes}</Text>
            </View>
          ) : null}

          {/* Cancellation reason */}
          {order.cancelReason ? (
            <View style={{ backgroundColor: RED_DIM, borderRadius: 16, padding: 16, borderWidth: 1, borderColor: RED + '40', gap: 6, marginBottom: 18 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                <Feather name="x-circle" size={14} color={RED} />
                <Text style={{ fontSize: 12, fontWeight: '700', color: RED, textTransform: 'uppercase', letterSpacing: 0.5 }}>
                  Cancellation Reason
                </Text>
              </View>
              <Text style={{ fontSize: 14, color: RED, lineHeight: 20 }}>{order.cancelReason}</Text>
            </View>
          ) : null}
        </ScrollView>

        {/* Modify Order sheet (App) */}
        <Modal
          visible={showModifySheet}
          transparent
          animationType="slide"
          onRequestClose={() => {
            Keyboard.dismiss();
            setShowModifySheet(false);
          }}
        >
          <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
            <View style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.55)' }}>
              <Pressable style={{ flex: 1 }} onPress={() => { Keyboard.dismiss(); setShowModifySheet(false); }} />
              <View style={{ backgroundColor: SURFACE_RAISED, borderTopLeftRadius: 24, borderTopRightRadius: 24, maxHeight: '90%', borderWidth: 1, borderBottomWidth: 0, borderColor: BORDER }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', padding: 16, borderBottomWidth: 1, borderBottomColor: BORDER }}>
                  <Pressable onPress={() => { Keyboard.dismiss(); setShowModifySheet(false); }} style={{ padding: 6 }}>
                    <Feather name="x" size={20} color={TEXT} />
                  </Pressable>
                  <Text style={{ flex: 1, textAlign: 'center', fontWeight: '700', fontSize: 16, color: TEXT }}>Modify Order</Text>
                  <View style={{ width: 32 }} />
                </View>
                <ScrollView contentContainerStyle={{ padding: 16, gap: 14, paddingBottom: 20 }} showsVerticalScrollIndicator={false}>
                  <Text style={{ fontSize: 11, fontWeight: '700', color: TEXT_MUTED, textTransform: 'uppercase', letterSpacing: 0.5 }}>Current Items</Text>
                  {modifyItems.map((item, idx) => (
                    <View key={idx} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: item.quantity === 0 ? RED_DIM : SURFACE, borderRadius: 12, padding: 12, borderWidth: 1, borderColor: item.quantity === 0 ? RED + '40' : BORDER }}>
                      <View style={{ flex: 1 }}>
                        <Text style={{ fontSize: 14, fontWeight: '600', color: item.quantity === 0 ? RED : TEXT, textDecorationLine: item.quantity === 0 ? 'line-through' : 'none' }}>
                          {item.name}{item.variantName ? ` · ${item.variantName}` : ''}
                        </Text>
                        <Text style={{ fontSize: 12, color: TEXT_MUTED }}>{fmtCents(item.unitCents ?? 0)} each</Text>
                      </View>
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                        <Pressable
                          onPress={() => setModifyItems((prev) => prev.map((it, i) => (i === idx ? { ...it, quantity: Math.max(0, (it.quantity ?? 1) - 1) } : it)))}
                          style={{ width: 30, height: 30, borderRadius: 15, backgroundColor: BORDER, alignItems: 'center', justifyContent: 'center' }}
                        >
                          <Feather name="minus" size={14} color={item.quantity === 0 ? RED : TEXT} />
                        </Pressable>
                        <Text style={{ fontSize: 15, fontWeight: '700', color: item.quantity === 0 ? RED : TEXT, minWidth: 22, textAlign: 'center' }}>{item.quantity ?? 1}</Text>
                        <Pressable
                          onPress={() => setModifyItems((prev) => prev.map((it, i) => (i === idx ? { ...it, quantity: (it.quantity ?? 1) + 1 } : it)))}
                          style={{ width: 30, height: 30, borderRadius: 15, backgroundColor: BORDER, alignItems: 'center', justifyContent: 'center' }}
                        >
                          <Feather name="plus" size={14} color={TEXT} />
                        </Pressable>
                      </View>
                    </View>
                  ))}

                  <Text style={{ fontSize: 11, fontWeight: '700', color: TEXT_MUTED, textTransform: 'uppercase', letterSpacing: 0.5 }}>Add Items</Text>
                  <TextInput
                    style={{ backgroundColor: SURFACE, borderWidth: 1, borderColor: BORDER, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 10, fontSize: 14, color: TEXT }}
                    placeholder="Search products…"
                    placeholderTextColor={TEXT_MUTED}
                    value={prodPickerQ}
                    onChangeText={setProdPickerQ}
                  />
                  {loadingProds ? (
                    <ActivityIndicator size="small" color={BRAND} />
                  ) : (
                    <View style={{ gap: 6 }}>
                      {(prodPickerQ.trim()
                        ? availProds.filter((p) => p.name.toLowerCase().includes(prodPickerQ.toLowerCase()) || p.variants?.some((v: any) => v.name.toLowerCase().includes(prodPickerQ.toLowerCase())))
                        : availProds.slice(0, 20)
                      ).map((p: any) => (
                        <View key={p.id}>
                          {p.variants.length === 0 && (
                            <Pressable
                              onPress={() =>
                                setModifyItems((prev) => {
                                  const ex = prev.findIndex((it) => it.productId === p.id && !it.variantId);
                                  if (ex >= 0) return prev.map((it, i) => (i === ex ? { ...it, quantity: it.quantity + 1 } : it));
                                  return [...prev, { productId: p.id, variantId: null, name: p.name, variantName: null, quantity: 1, unitCents: p.salePriceCents ?? p.priceCents }];
                                })
                              }
                              style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', backgroundColor: SURFACE, borderRadius: 10, padding: 10, borderWidth: 1, borderColor: BORDER }}
                            >
                              <Text style={{ fontSize: 13, fontWeight: '500', color: TEXT }}>{p.name}</Text>
                              <Text style={{ fontSize: 13, color: BRAND, fontWeight: '700' }}>+ {fmtCents(p.salePriceCents ?? p.priceCents)}</Text>
                            </Pressable>
                          )}
                          {p.variants.map((v: any) => (
                            <Pressable
                              key={v.id}
                              onPress={() =>
                                setModifyItems((prev) => {
                                  const ex = prev.findIndex((it) => it.productId === p.id && it.variantId === v.id);
                                  if (ex >= 0) return prev.map((it, i) => (i === ex ? { ...it, quantity: it.quantity + 1 } : it));
                                  return [...prev, { productId: p.id, variantId: v.id, name: p.name, variantName: v.name, quantity: 1, unitCents: v.priceCents }];
                                })
                              }
                              style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', backgroundColor: SURFACE, borderRadius: 10, padding: 10, marginBottom: 4, borderWidth: 1, borderColor: BORDER }}
                            >
                              <Text style={{ fontSize: 13, color: TEXT }}>{p.name} · <Text style={{ fontWeight: '600' }}>{v.name}</Text></Text>
                              <Text style={{ fontSize: 13, color: BRAND, fontWeight: '700' }}>+ {fmtCents(v.priceCents)}</Text>
                            </Pressable>
                          ))}
                        </View>
                      ))}
                    </View>
                  )}

                  <Text style={{ fontSize: 11, fontWeight: '700', color: TEXT_MUTED, textTransform: 'uppercase', letterSpacing: 0.5 }}>Reason for Change *</Text>
                  <TextInput
                    style={{ backgroundColor: SURFACE, borderWidth: 1, borderColor: modifyReason.trim() ? BORDER : RED + '60', borderRadius: 12, padding: 14, fontSize: 15, color: TEXT, minHeight: 80, textAlignVertical: 'top' }}
                    placeholder="e.g. Item out of stock — replaced with similar product"
                    placeholderTextColor={TEXT_MUTED}
                    value={modifyReason}
                    onChangeText={setModifyReason}
                    multiline
                  />

                  <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', backgroundColor: SURFACE, borderRadius: 12, padding: 12, borderWidth: 1, borderColor: BORDER }}>
                    <Text style={{ fontSize: 14, fontWeight: '600', color: TEXT }}>New Total</Text>
                    <Text style={{ fontSize: 16, fontWeight: '700', color: BRAND }}>
                      {fmtCents(modifyItems.reduce((s, it) => s + (it.unitCents ?? 0) * Math.max(it.quantity ?? 0, 0), 0))}
                    </Text>
                  </View>

                  {(() => {
                    const canSend = modifyReason.trim().length > 0 && modifyItems.some((it) => (it.quantity ?? 0) > 0);
                    return (
                      <Pressable
                        disabled={!canSend || modifyLoading}
                        onPress={async () => {
                          const itemsToSend = modifyItems.filter((it) => (it.quantity ?? 0) > 0);
                          if (!canSend) return;
                          setModifyLoading(true);
                          try {
                            await api.director.modifyOrderItems(order.id, itemsToSend, modifyReason.trim());
                            Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
                            setShowModifySheet(false);
                            onClose();
                          } catch (err: any) {
                            Alert.alert('Error', err?.message ?? 'Failed to send modification.');
                          } finally {
                            setModifyLoading(false);
                          }
                        }}
                        style={{ backgroundColor: canSend && !modifyLoading ? BRAND : TEXT_FAINT, borderRadius: 14, height: 50, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 }}
                      >
                        {modifyLoading ? (
                          <ActivityIndicator color="#fff" size="small" />
                        ) : (
                          <>
                            <Feather name="send" size={16} color="#fff" />
                            <Text style={{ color: '#fff', fontWeight: '700', fontSize: 15 }}>Send for Approval</Text>
                          </>
                        )}
                      </Pressable>
                    );
                  })()}
                </ScrollView>
              </View>
            </View>
          </KeyboardAvoidingView>
        </Modal>

        {/* Cancel / Refund reason modal */}
        <Modal
          visible={showCancelModal}
          transparent
          animationType="slide"
          onRequestClose={() => {
            Keyboard.dismiss();
            setShowCancelModal(false);
            setCancelReasonText('');
          }}
        >
          <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
            <Pressable
              style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.6)', justifyContent: 'center', paddingHorizontal: 20 }}
              onPress={() => {
                Keyboard.dismiss();
                setShowCancelModal(false);
                setCancelReasonText('');
              }}
            >
              <Pressable onPress={() => {}} style={{ backgroundColor: SURFACE_RAISED, borderRadius: 20, padding: 24, gap: 16, borderWidth: 1, borderColor: BORDER }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                  <View style={{ width: 36, height: 36, borderRadius: 18, backgroundColor: RED_DIM, alignItems: 'center', justifyContent: 'center' }}>
                    <Feather name="x-circle" size={18} color={RED} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={{ fontSize: 17, fontWeight: '700', color: TEXT }}>
                      {pendingStatus === 'refunded' ? 'Confirm Refund' : 'Cancel Order'}
                    </Text>
                    <Text style={{ fontSize: 13, color: TEXT_MUTED, marginTop: 2 }}>
                      A reason is required before continuing.
                    </Text>
                  </View>
                </View>
                <View>
                  <Text style={{ fontSize: 12, fontWeight: '600', color: TEXT_MUTED, letterSpacing: 0.6, marginBottom: 8 }}>
                    REASON *
                  </Text>
                  <TextInput
                    style={{ backgroundColor: SURFACE, borderWidth: 1, borderColor: cancelReasonText.trim() ? BORDER : RED + '60', borderRadius: 12, padding: 14, fontSize: 15, color: TEXT, minHeight: 90, textAlignVertical: 'top' }}
                    placeholder="e.g. Customer requested refund, item out of stock, duplicate order…"
                    placeholderTextColor={TEXT_MUTED}
                    value={cancelReasonText}
                    onChangeText={setCancelReasonText}
                    multiline
                    autoFocus
                  />
                </View>
                <View style={{ flexDirection: 'row', gap: 10 }}>
                  <Pressable
                    onPress={() => {
                      setShowCancelModal(false);
                      setCancelReasonText('');
                    }}
                    style={{ flex: 1, height: 46, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: SURFACE, borderWidth: 1, borderColor: BORDER }}
                  >
                    <Text style={{ color: TEXT, fontWeight: '600', fontSize: 14 }}>Go Back</Text>
                  </Pressable>
                  <Pressable
                    onPress={handleConfirmCancel}
                    disabled={!cancelReasonText.trim()}
                    style={{ flex: 2, height: 46, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: cancelReasonText.trim() ? RED : TEXT_FAINT }}
                  >
                    <Text style={{ color: '#fff', fontWeight: '700', fontSize: 14 }}>
                      {pendingStatus === 'refunded' ? 'Confirm Refund' : 'Cancel Order'}
                    </Text>
                  </Pressable>
                </View>
              </Pressable>
            </Pressable>
          </KeyboardAvoidingView>
        </Modal>
      </View>
    </Modal>
  );
}

const d = StyleSheet.create({
  heroOrder: { fontSize: 26, fontWeight: '700', color: TEXT, letterSpacing: -0.5, flex: 1 },
  heroName: { fontSize: 19, fontWeight: '600', color: TEXT },
  heroDate: { fontSize: 13, color: TEXT_MUTED },
  channelBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 10,
  },
  channelBadgeText: { fontSize: 11, fontWeight: '800', letterSpacing: 0.4 },
  statusChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 10,
    borderWidth: 1,
  },
  statusChipLabel: { fontSize: 11, fontWeight: '500', opacity: 0.85 },
  statusChipVal: { fontSize: 12, fontWeight: '700' },
  card: {
    backgroundColor: SURFACE,
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: BORDER,
  },
  cardTitle: { fontSize: 15, fontWeight: '700', color: TEXT },
  timelineDot: {
    width: 22,
    height: 22,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryBtn: {
    backgroundColor: BRAND,
    borderRadius: 14,
    height: 50,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 14,
  },
  primaryBtnText: { color: BRAND_TEXT_ON, fontWeight: '700', fontSize: 16 },
  actionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 13,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: BORDER,
  },
  totalRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  totalLabel: { fontSize: 14, color: TEXT_MUTED },
  totalVal: { fontSize: 14, fontWeight: '500', color: TEXT },
});

export default UnifiedOrderDetailModal;
