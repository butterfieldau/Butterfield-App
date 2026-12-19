import { Feather } from '@expo/vector-icons';
import { useFocusEffect, useLocalSearchParams } from 'expo-router';
import { router } from '@/lib/directorRouter';
import * as Haptics from 'expo-haptics';
import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Linking,
  Modal,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRefreshControl } from '@/hooks/useRefreshControl';
import { DirectorTabScreen } from '@/components/DirectorTabScreen';
import { keepPreviousData, useQuery, useQueryClient } from '@tanstack/react-query';
import { api, getWholesaleInvoiceUrl } from '@/lib/api';
import type { ApiOrder } from '@/lib/api';
import { useAuth } from '@/context/AuthContext';
import { orderToPrintJob, sendReceiptPrint } from '@/lib/printer';
import {
  CHANNEL_CONFIG,
  deriveFulfilmentStatus,
  deriveOrderChannel,
  derivePaymentStatus,
  isOrderExcludedFromRevenue,
  STATUS_COLORS,
  STATUS_LABEL,
} from '@/lib/orderStatus';
import {
  CalendarModal,
  PosTabContent,
  EditWholesaleOrderSheet,
  AdjustWholesaleOrderSheet,
  CreateWholesaleOrderSheet,
  UnifiedOrderRow,
  UnifiedOrderDetailModal,
} from '@/components/director';
import { WholesaleTabContent } from '@/components/director/WholesaleTabContent';
import {
  sydneyDateStr,
  getErrorMessage,
  fmtHourLabel,
  sydDate,
  isSameDay,
  isThisMonth,
  isThisWeek,
  getOrderTimelineDate,
  fmtDateChip,
  fmtCents,
} from '@/components/director/ordersHelpers';
import { styles } from '@/components/director/directorOrdersStyles';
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
  AMBER,
  RED,
} from '@/components/director/commandCenterColors';
import { normalizeOrderItems } from '@/lib/orderItems';
import { getOrdersFilterSnapshot, patchOrdersFilterSnapshot } from '@/lib/directorFilterStore';

type ChannelTabKey = 'all' | 'app' | 'pos' | 'wholesale';

const STATUS_FILTER_TABS = [
  { key: 'all',                       label: 'All Statuses' },
  { key: 'active',                    label: 'Active' },
  { key: 'scheduled_all',             label: 'Scheduled' },
  { key: 'received',                  label: 'Pending' },
  { key: 'being_prepared',            label: 'Preparing' },
  { key: 'ready_for_pickup',          label: 'Ready' },
  { key: 'completed',                 label: 'Completed' },
  { key: 'cancelled',                 label: 'Cancelled / Voided' },
];

const PAYMENT_FILTER_TABS = [
  { key: 'all',           label: 'All Payments' },
  { key: 'paid',          label: 'Paid' },
  { key: 'unpaid',        label: 'Unpaid' },
  { key: 'overdue',       label: 'Overdue' },
  { key: 'pay_at_pickup', label: 'Pay at Pickup' },
  { key: 'refunded',      label: 'Refunded' },
  { key: 'voided',        label: 'Voided' },
];

const LIVE_FILTER_TABS = [
  { key: 'all',              label: 'All' },
  { key: 'received',         label: 'Pending' },
  { key: 'being_prepared',   label: 'Preparing' },
  { key: 'ready_for_pickup', label: 'Ready' },
] as const;
type LiveFilterKey = (typeof LIVE_FILTER_TABS)[number]['key'];

const LIVE_STRIP_STATUSES = ['received', 'being_prepared', 'ready_for_pickup', 'pending_customer_approval'];

// ── Live active order card (pinned in-flight strip for App orders) ───────────
const LiveOrderCard = React.memo(function LiveOrderCard({ order, onPress }: { order: ApiOrder; onPress: () => void }) {
  const col = STATUS_COLORS[order.status] ?? STATUS_COLORS.received;
  const items = normalizeOrderItems(order.items);
  const label = STATUS_LABEL[order.status] ?? order.status;
  const isDineIn = order.source === 'dine_in';
  const tableNumber = order.tableNumber ?? null;
  const elapsed = (() => {
    const mins = Math.floor((Date.now() - new Date(order.createdAt).getTime()) / 60000);
    if (mins < 1) return 'Now';
    if (mins < 60) return `${mins}m`;
    return `${Math.floor(mins / 60)}h${mins % 60 > 0 ? ` ${mins % 60}m` : ''}`;
  })();

  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => ({
        width: 200,
        backgroundColor: SURFACE_RAISED,
        borderRadius: 14,
        padding: 12,
        borderWidth: 1,
        borderColor: isDineIn ? AMBER + '60' : BORDER,
        marginRight: 10,
        borderTopWidth: 3,
        borderTopColor: isDineIn ? AMBER : BRAND,
        opacity: pressed ? 0.9 : 1,
      })}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 6 }}>
        <Text style={{ fontSize: 13, fontWeight: '700', color: TEXT }} numberOfLines={1}>
          #{order.orderNumber ?? order.id.slice(-5).toUpperCase()}
        </Text>
        <View style={{ backgroundColor: col?.bg ?? '#F3F4F6', paddingHorizontal: 6, paddingVertical: 2, borderRadius: 8 }}>
          <Text style={{ fontSize: 9, fontWeight: '700', color: col?.text ?? TEXT_MUTED }}>{label}</Text>
        </View>
      </View>
      {isDineIn && (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 3, marginBottom: 4 }}>
          <View style={{ backgroundColor: '#FEF3C7', paddingHorizontal: 6, paddingVertical: 2, borderRadius: 6 }}>
            <Text style={{ fontSize: 9, fontWeight: '700', color: AMBER }}>
              {tableNumber ? `TABLE ${tableNumber}` : 'DINE-IN'}
            </Text>
          </View>
        </View>
      )}
      {order.customerName ? (
        <Text style={{ fontSize: 11, color: TEXT_MUTED, marginBottom: 4 }} numberOfLines={1}>
          {order.customerName}
        </Text>
      ) : null}
      {items.length > 0 ? (
        <View style={{ marginBottom: 6, gap: 2 }}>
          {items.slice(0, 2).map((it, idx) => (
            <Text key={idx} style={{ fontSize: 11, color: TEXT_MUTED, fontWeight: '500' }} numberOfLines={1}>
              {it.quantity > 1 ? `${it.quantity}× ` : ''}{it.name}{it.variantName ? ` (${it.variantName})` : ''}
            </Text>
          ))}
          {items.length > 2 && (
            <Text style={{ fontSize: 10, color: TEXT_MUTED, fontStyle: 'italic' }}>+{items.length - 2} more</Text>
          )}
        </View>
      ) : null}
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 3 }}>
          <Feather name="clock" size={10} color={TEXT_MUTED} />
          <Text style={{ fontSize: 10, color: TEXT_MUTED }}>{elapsed}</Text>
        </View>
        <Text style={{ fontSize: 12, fontWeight: '700', color: BRAND }}>{fmtCents(order.totalCents ?? 0)}</Text>
      </View>
    </Pressable>
  );
});

// ── Unified Revenue Summary Strip (strictly excludes cancelled/refunded/voided) ──
function UnifiedSummaryStrip({
  orders,
  showChannelBreakdown,
}: {
  orders: ApiOrder[];
  showChannelBreakdown: boolean;
}) {
  const stats = useMemo(() => {
    let revenueCents = 0;
    let counted = 0;
    let excluded = 0;
    const byChannel = {
      app: { count: 0, revenueCents: 0 },
      pos: { count: 0, revenueCents: 0 },
      wholesale: { count: 0, revenueCents: 0 },
    };

    for (const o of orders) {
      const ch = deriveOrderChannel(o);
      const isExcluded = o.countsTowardRevenue === false || isOrderExcludedFromRevenue(o.status);
      if (isExcluded) {
        excluded += 1;
        continue;
      }
      const amt = Number(o.totalCents ?? 0);
      counted += 1;
      revenueCents += amt;
      byChannel[ch].count += 1;
      byChannel[ch].revenueCents += amt;
    }

    const avgCents = counted > 0 ? Math.round(revenueCents / counted) : 0;
    return { revenueCents, counted, excluded, avgCents, byChannel };
  }, [orders]);

  return (
    <View style={{ paddingHorizontal: 14, paddingTop: 10, paddingBottom: 6, gap: 8 }}>
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <View style={sumStyles.tile}>
          <Text style={sumStyles.label}>NET REVENUE</Text>
          <Text style={sumStyles.value}>{fmtCents(stats.revenueCents)}</Text>
          {stats.excluded > 0 ? (
            <Text style={sumStyles.sub}>{stats.excluded} excluded</Text>
          ) : null}
        </View>
        <View style={sumStyles.tile}>
          <Text style={sumStyles.label}>ORDERS</Text>
          <Text style={sumStyles.value}>{stats.counted}</Text>
          <Text style={sumStyles.sub}>of {orders.length} shown</Text>
        </View>
        <View style={sumStyles.tile}>
          <Text style={sumStyles.label}>AVG TICKET</Text>
          <Text style={sumStyles.value}>{fmtCents(stats.avgCents)}</Text>
          <Text style={sumStyles.sub}>net avg</Text>
        </View>
      </View>

      {showChannelBreakdown && (
        <View style={{ flexDirection: 'row', gap: 8 }}>
          {(['app', 'pos', 'wholesale'] as const).map((ch) => {
            const cfg = CHANNEL_CONFIG[ch];
            const bucket = stats.byChannel[ch];
            return (
              <View key={ch} style={[sumStyles.channelTile, { borderColor: cfg.text + '25' }]}>
                <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                  <Text style={[sumStyles.channelLabel, { color: cfg.text }]}>{cfg.shortLabel}</Text>
                  <Text style={sumStyles.channelCount}>{bucket.count}</Text>
                </View>
                <Text style={sumStyles.channelAmount}>{fmtCents(bucket.revenueCents)}</Text>
              </View>
            );
          })}
        </View>
      )}
    </View>
  );
}

// ── Main screen ───────────────────────────────────────────────────────────────
export default function DirectorOrdersScreen() {
  const qc = useQueryClient();
  const { user } = useAuth();
  const canCancelRefund = user?.role === 'director' || user?.role === 'master';
  const params = useLocalSearchParams<{ drillMode?: string; drillValue?: string; tab?: string; filterParam?: string }>();

  const isStaff = user?.role === 'staff';
  const savedOrders = getOrdersFilterSnapshot();
  const [channelTab, setChannelTab] = useState<ChannelTabKey>(isStaff ? 'app' : savedOrders.channelTab);
  const [posDayStr, setPosDayStr] = useState<string>(sydneyDateStr());
  const [filter, setFilter] = useState(savedOrders.filter);
  const [paymentFilter, setPaymentFilter] = useState(savedOrders.paymentFilter);
  const [viewMode, setViewMode] = useState<'today' | 'week' | 'month' | 'date' | 'all'>(isStaff ? 'week' : savedOrders.viewMode);
  const [selectedDate, setSelectedDate] = useState<Date>(new Date());
  const [selectedOrder, setSelectedOrder] = useState<ApiOrder | null>(null);
  const [showCalendar, setShowCalendar] = useState(false);
  const [printingOrderId, setPrintingOrderId] = useState<string | null>(null);
  const [editWholesaleOrder, setEditWholesaleOrder] = useState<ApiOrder | null>(null);
  const [adjustWholesaleOrder, setAdjustWholesaleOrder] = useState<ApiOrder | null>(null);
  const [showCreateWholesale, setShowCreateWholesale] = useState(false);
  const [sendingRevisedInvoice, setSendingRevisedInvoice] = useState(false);
  const [markPaidOrder, setMarkPaidOrder] = useState<ApiOrder | null>(null);
  const [markingPaid, setMarkingPaid] = useState(false);
  const [drillHour, setDrillHour] = useState<number | null>(null);
  const [productFilter, setProductFilter] = useState<string | null>(null);
  const [wsFilterParam, setWsFilterParam] = useState<string>(savedOrders.wsFilterParam);
  const [liveFilter, setLiveFilter] = useState<LiveFilterKey>(savedOrders.liveFilter);
  const [searchQuery, setSearchQuery] = useState(savedOrders.searchQuery);
  const drillModeRef = useRef<string | null>(null);
  const tabParamAppliedRef = useRef<string | null>(null);

  useEffect(() => {
    if (isStaff) return;
    patchOrdersFilterSnapshot({
      channelTab,
      viewMode,
      filter,
      paymentFilter,
      searchQuery,
      wsFilterParam,
      liveFilter,
    });
  }, [isStaff, channelTab, viewMode, filter, paymentFilter, searchQuery, wsFilterParam, liveFilter]);

  const { data: staffProfileData, isLoading: staffProfileLoading } = useQuery({
    queryKey: ['staff-profile'],
    queryFn: () => api.staff.profile(),
    enabled: isStaff,
    staleTime: 60_000,
  });
  const canViewOrders = isStaff ? (staffProfileData?.data as any)?.canViewOrders === true : true;

  const { data, isLoading, refetch } = useQuery({
    queryKey: isStaff ? ['staff-orders'] : ['director-orders'],
    queryFn: () => (isStaff ? api.staff.allOrders() : api.director.unifiedOrders({ channel: 'all', limit: 350 })),
    staleTime: 15_000,
    refetchInterval: 20000,
    placeholderData: keepPreviousData,
    enabled: !isStaff || canViewOrders,
  });

  useFocusEffect(
    React.useCallback(() => {
      const dm = params.drillMode;
      const dv = params.drillValue;
      const compositeKey = dm ? `${dm}:${dv ?? ''}` : null;
      if (dm && compositeKey !== drillModeRef.current) {
        drillModeRef.current = compositeKey;
        tabParamAppliedRef.current = null;
        setFilter('all');
        setPaymentFilter('all');
        setDrillHour(null);
        setProductFilter(null);
        if (dm === 'today') setViewMode('today');
        else if (dm === 'week') setViewMode('week');
        else if (dm === 'month') setViewMode('month');
        else if (dm === 'hour' && dv != null) {
          setViewMode('today');
          setDrillHour(parseInt(dv, 10));
        } else if (dm === 'product' && dv) {
          setViewMode('today');
          setProductFilter(dv);
        }
        setChannelTab(isStaff ? 'app' : 'all');
      } else if (!dm) {
        drillModeRef.current = null;
        setDrillHour(null);
        setProductFilter(null);
        setSelectedDate(new Date());

        const tabParamKey = params.tab || params.filterParam
          ? `${params.tab ?? ''}:${params.filterParam ?? ''}`
          : null;

        if (tabParamKey && tabParamKey !== tabParamAppliedRef.current) {
          tabParamAppliedRef.current = tabParamKey;
          if (params.tab === 'pos' && !isStaff) {
            setChannelTab('pos');
          } else if (params.tab === 'wholesale' && !isStaff) {
            setChannelTab('wholesale');
            setWsFilterParam(params.filterParam ?? 'all');
          } else if (params.tab === 'app') {
            setChannelTab('app');
          } else if (params.tab === 'all' && !isStaff) {
            setChannelTab('all');
          }
          if (params.filterParam && params.tab !== 'wholesale') {
            setFilter(params.filterParam);
          }
        } else if (!tabParamKey) {
          tabParamAppliedRef.current = null;
        }
      }
    }, [isStaff, params.drillMode, params.drillValue, params.tab, params.filterParam]),
  );

  const { refreshing, onRefresh } = useRefreshControl(refetch);

  const { data: settingsData } = useQuery({
    queryKey: ['director-settings'],
    queryFn: () => api.director.settings(),
    staleTime: 60_000,
    retry: 1,
    enabled: !isStaff,
  });
  const { data: storesData } = useQuery({
    queryKey: isStaff ? ['staff-stores'] : ['director-stores'],
    queryFn: () => (isStaff ? api.staff.stores() : api.director.storesList()),
    staleTime: 60000,
  });

  const allOrders: ApiOrder[] = data?.data ?? [];
  const stores = storesData?.data ?? [];
  const printerIp = (settingsData?.data?.printer_ip ?? '').trim();
  const printerPort = parseInt(settingsData?.data?.printer_port ?? '9100', 10);

  const storeMap = useMemo(() => {
    const map: Record<string, string> = {};
    for (const s of stores) map[s.id] = s.name;
    return map;
  }, [stores]);

  // Orders scoped to the active unified list tab ('all' or 'app')
  const channelScopedOrders = useMemo(() => {
    if (channelTab === 'app' || isStaff) {
      return allOrders.filter((o) => deriveOrderChannel(o) === 'app');
    }
    return allOrders;
  }, [allOrders, channelTab, isStaff]);

  const appOrdersOnly = useMemo(
    () => allOrders.filter((o) => deriveOrderChannel(o) === 'app'),
    [allOrders],
  );

  const todayDate = useMemo(() => new Date(), []);

  const ordersByDate = useMemo(() => {
    const map: Record<string, number> = {};
    for (const o of channelScopedOrders) {
      const key = sydDate(getOrderTimelineDate(o));
      map[key] = (map[key] ?? 0) + 1;
    }
    return map;
  }, [channelScopedOrders]);

  const totalToday = useMemo(
    () => channelScopedOrders.filter((o) => isSameDay(getOrderTimelineDate(o), todayDate)).length,
    [channelScopedOrders, todayDate],
  );

  // Date-scoped orders
  const dateScopedOrders = useMemo(() => {
    let list = channelScopedOrders;
    if (viewMode === 'today') {
      list = list.filter((o) => isSameDay(getOrderTimelineDate(o), todayDate));
    } else if (viewMode === 'week') {
      list = list.filter((o) => isThisWeek(getOrderTimelineDate(o)));
    } else if (viewMode === 'month') {
      list = list.filter((o) => isThisMonth(getOrderTimelineDate(o)));
    } else if (viewMode === 'date') {
      list = list.filter((o) => isSameDay(getOrderTimelineDate(o), selectedDate));
    }
    return list;
  }, [channelScopedOrders, viewMode, todayDate, selectedDate]);

  // Apply fulfilment status, payment status, search, and drill-down filters
  const filteredOrders = useMemo(() => {
    let list = dateScopedOrders;

    if (filter === 'active') {
      list = list.filter((o) =>
        ['received', 'being_prepared', 'ready_for_pickup', 'out_for_delivery', 'pending', 'processing', 'dispatched', 'scheduled', 'accepted', 'pending_customer_approval'].includes(
          deriveFulfilmentStatus(o),
        ),
      );
    } else if (filter === 'scheduled_all') {
      list = list.filter((o) => ['scheduled', 'accepted'].includes(o.status));
    } else if (filter === 'received') {
      list = list.filter((o) => ['received', 'pending'].includes(deriveFulfilmentStatus(o)));
    } else if (filter === 'being_prepared') {
      list = list.filter((o) => ['being_prepared', 'processing'].includes(deriveFulfilmentStatus(o)));
    } else if (filter === 'ready_for_pickup') {
      list = list.filter((o) => ['ready_for_pickup', 'out_for_delivery', 'dispatched'].includes(deriveFulfilmentStatus(o)));
    } else if (filter === 'completed') {
      list = list.filter((o) => ['completed', 'delivered'].includes(deriveFulfilmentStatus(o)));
    } else if (filter === 'cancelled') {
      list = list.filter((o) => ['cancelled', 'refunded', 'voided'].includes(o.status));
    }

    if (paymentFilter !== 'all') {
      list = list.filter((o) => {
        const ps = derivePaymentStatus(o);
        if (paymentFilter === 'refunded') return ps === 'refunded' || ps === 'partially_refunded';
        return ps === paymentFilter;
      });
    }

    if (drillHour !== null) {
      list = list.filter((o) => {
        const h = parseInt(
          new Intl.DateTimeFormat('en-AU', { timeZone: 'Australia/Sydney', hour: 'numeric', hour12: false }).format(
            new Date(o.createdAt),
          ),
          10,
        ) % 24;
        return h === drillHour;
      });
    }

    if (productFilter !== null) {
      const needle = productFilter.toLowerCase();
      list = list.filter((o) =>
        normalizeOrderItems(o.items).some((it) => it.name.toLowerCase().includes(needle)),
      );
    }

    const q = searchQuery.trim().toLowerCase();
    if (q) {
      list = list.filter((o) => {
        const hay = [
          o.orderNumber,
          o.invoiceNumber,
          o.poReference,
          o.customerName,
          o.customerEmail,
          o.operatorName,
          o.id,
          ...normalizeOrderItems(o.items).map((it) => it.name),
        ]
          .filter(Boolean)
          .join(' ')
          .toLowerCase();
        return hay.includes(q);
      });
    }

    return list;
  }, [dateScopedOrders, filter, paymentFilter, drillHour, productFilter, searchQuery]);

  // Day-grouped sections for the unified list
  const dayGroupedOrders = useMemo(() => {
    const todayKey = sydDate(todayDate);
    const yest = new Date(todayDate);
    yest.setDate(yest.getDate() - 1);
    const yestKey = sydDate(yest);

    const groups: { key: string; label: string; orders: ApiOrder[] }[] = [];
    const byKey: Record<string, ApiOrder[]> = {};

    for (const o of filteredOrders) {
      const k = sydDate(getOrderTimelineDate(o));
      if (!byKey[k]) byKey[k] = [];
      byKey[k].push(o);
    }

    for (const key of Object.keys(byKey).sort((a, b) => b.localeCompare(a))) {
      let label: string;
      if (key === todayKey) label = 'Today';
      else if (key === yestKey) label = 'Yesterday';
      else {
        const [y, m, d] = key.split('-').map(Number);
        label = new Date(y, m - 1, d).toLocaleDateString('en-AU', {
          weekday: 'short',
          day: 'numeric',
          month: 'short',
        });
      }
      groups.push({ key, label, orders: byKey[key] });
    }
    return groups;
  }, [filteredOrders, todayDate]);

  // In-flight App orders for the pinned strip on the App tab
  const liveOrders = useMemo(
    () => appOrdersOnly.filter((o) => LIVE_STRIP_STATUSES.includes(o.status)),
    [appOrdersOnly],
  );
  const filteredLiveOrders = useMemo(
    () => (liveFilter === 'all' ? liveOrders : liveOrders.filter((o) => o.status === liveFilter)),
    [liveOrders, liveFilter],
  );

  // ── Channel actions ────────────────────────────────────────────────────────
  const invalidateOrderQueries = useCallback(async () => {
    await Promise.all([
      qc.invalidateQueries({ queryKey: isStaff ? ['staff-orders'] : ['director-orders'] }),
      qc.invalidateQueries({ queryKey: ['director-pos-transactions'] }),
      qc.invalidateQueries({ queryKey: ['director-pos-summary'] }),
      qc.invalidateQueries({ queryKey: ['director-stats'] }),
    ]);
  }, [qc, isStaff]);

  const handleStatusChange = async (orderId: string, status: string, cancelReason?: string) => {
    try {
      if (isStaff) {
        await api.staff.updateOrderStatus(orderId, status);
      } else {
        await api.director.updateOrderStatus(orderId, status, cancelReason);
      }
      await invalidateOrderQueries();
      setSelectedOrder((prev) =>
        prev
          ? {
              ...prev,
              status,
              fulfilmentStatus: status === 'refunded' ? (deriveOrderChannel(prev) === 'pos' ? 'completed' : 'cancelled') : status,
              ...(cancelReason ? { cancelReason } : {}),
            }
          : null,
      );
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    } catch (error) {
      Alert.alert('Error', getErrorMessage(error));
    }
  };

  const handlePosVoid = async (order: ApiOrder) => {
    try {
      await api.director.voidPosTransaction(order.id);
      await invalidateOrderQueries();
      setSelectedOrder((prev) =>
        prev && prev.id === order.id
          ? { ...prev, status: 'voided', fulfilmentStatus: 'voided', paymentStatus: 'voided', countsTowardRevenue: false }
          : prev,
      );
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    } catch (err: any) {
      Alert.alert('Void Failed', err?.message ?? 'Could not void transaction.');
    }
  };

  const handlePosRestore = async (order: ApiOrder) => {
    try {
      await api.director.unvoidPosTransaction(order.id);
      await invalidateOrderQueries();
      setSelectedOrder((prev) =>
        prev && prev.id === order.id
          ? { ...prev, status: 'completed', fulfilmentStatus: 'completed', paymentStatus: 'paid', countsTowardRevenue: true }
          : prev,
      );
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    } catch (err: any) {
      Alert.alert('Restore Failed', err?.message ?? 'Could not restore transaction.');
    }
  };

  const handlePosRefund = async (order: ApiOrder, reason?: string) => {
    try {
      await api.director.refundPosTransaction(order.id, reason);
      await invalidateOrderQueries();
      setSelectedOrder((prev) =>
        prev && prev.id === order.id
          ? { ...prev, status: 'refunded', fulfilmentStatus: 'completed', paymentStatus: 'refunded', countsTowardRevenue: false }
          : prev,
      );
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    } catch (err: any) {
      Alert.alert('Refund Failed', err?.message ?? 'Could not refund transaction.');
    }
  };

  const printOrder = async (order: ApiOrder) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    if (printerIp) {
      setPrintingOrderId(order.id);
      try {
        const job = orderToPrintJob(order);
        await sendReceiptPrint(job, printerIp, printerPort);
        setPrintingOrderId(null);
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
        Alert.alert('Sent to Printer', `Order #${order.orderNumber ?? order.id.slice(0, 6).toUpperCase()} printed.`);
        return;
      } catch (err: any) {
        setPrintingOrderId(null);
        Alert.alert('Printer Unreachable', `${err?.message ?? 'Could not reach printer.'}\n\nFalling back to AirPrint / PDF share.`);
      }
    }

    const items = normalizeOrderItems(order.items);
    const html = `<html><body style="font-family:sans-serif;padding:24px;"><h2>Butterfield Cookies</h2><p>Order #${order.orderNumber ?? order.id.slice(0, 8).toUpperCase()}</p><ul>${items
      .map((it) => `<li>${it.quantity}x ${it.name} — ${fmtCents(it.lineTotalCents)}</li>`)
      .join('')}</ul><h3>Total: ${fmtCents(order.totalCents ?? 0)}</h3></body></html>`;
    try {
      const { uri } = await Print.printToFileAsync({ html });
      if (await Sharing.isAvailableAsync()) {
        await Sharing.shareAsync(uri, { mimeType: 'application/pdf' });
      }
    } catch {
      Alert.alert('Print Error', 'Could not generate receipt PDF.');
    }
  };

  const handleViewInvoice = async (order: ApiOrder) => {
    const url = order.invoicePdfUrl || order.invoiceUrl || getWholesaleInvoiceUrl(order.id);
    if (!url) {
      Alert.alert('Invoice Unavailable', 'No invoice link found for this order.');
      return;
    }
    try {
      await Linking.openURL(url);
    } catch {
      Alert.alert('Error', 'Could not open invoice.');
    }
  };

  const isDrillActive = !!(params.drillMode || drillHour !== null || productFilter !== null);
  const drillLabel = useMemo(() => {
    if (drillHour !== null) return `Today · ${fmtHourLabel(drillHour)} – ${fmtHourLabel(drillHour + 1)}`;
    if (productFilter) return `Today · Containing "${productFilter}"`;
    if (params.drillMode === 'today') return "Today's orders";
    if (params.drillMode === 'week') return "This week's orders";
    if (params.drillMode === 'month') return "This month's orders";
    return null;
  }, [drillHour, productFilter, params.drillMode]);

  const hasActiveFilters = filter !== 'all' || paymentFilter !== 'all' || searchQuery.trim().length > 0;

  if (isStaff && staffProfileLoading) {
    return (
      <DirectorTabScreen title="Orders" backgroundColor={BG} headerBackgroundColor={SURFACE} titleColor={TEXT} subtitleColor={TEXT_MUTED} statusBarStyle="dark-content">
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
          <ActivityIndicator color={BRAND} />
        </View>
      </DirectorTabScreen>
    );
  }

  if (isStaff && !canViewOrders) {
    return (
      <DirectorTabScreen title="Orders" backgroundColor={BG} headerBackgroundColor={SURFACE} titleColor={TEXT} subtitleColor={TEXT_MUTED} statusBarStyle="dark-content">
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: 32, gap: 10 }}>
          <Feather name="lock" size={32} color={TEXT_MUTED} />
          <Text style={{ fontSize: 16, fontWeight: '700', color: TEXT }}>Orders access not enabled</Text>
          <Text style={{ fontSize: 13, color: TEXT_MUTED, textAlign: 'center' }}>
            Ask a director or manager to enable order access on your staff profile.
          </Text>
        </View>
      </DirectorTabScreen>
    );
  }

  return (
    <DirectorTabScreen
      title="Orders"
      backgroundColor={BG}
      headerBackgroundColor={SURFACE}
      titleColor={TEXT}
      subtitleColor={TEXT_MUTED}
      statusBarStyle="dark-content"
    >
      {/* ── Channel tab bar (director/manager): All | App | POS | Wholesale ── */}
      {!isStaff && (
        <View style={{ backgroundColor: SURFACE, borderBottomWidth: 1, borderBottomColor: BORDER, paddingHorizontal: 14, paddingTop: 10, paddingBottom: 10 }}>
          <View style={{ flexDirection: 'row', backgroundColor: BG, borderRadius: 12, padding: 3, borderWidth: 1, borderColor: BORDER }}>
            {([
              { key: 'all'       as const, label: 'All' },
              { key: 'app'       as const, label: 'App' },
              { key: 'pos'       as const, label: 'POS' },
              { key: 'wholesale' as const, label: 'Wholesale' },
            ] as const).map((t) => {
              const active = channelTab === t.key;
              return (
                <Pressable
                  key={t.key}
                  onPress={() => {
                    setChannelTab(t.key);
                    Haptics.selectionAsync();
                  }}
                  style={[
                    { flex: 1, paddingVertical: 8, borderRadius: 9, alignItems: 'center' },
                    active && { backgroundColor: '#111827' },
                  ]}
                >
                  <Text style={{ fontSize: 12, fontWeight: active ? '700' : '500', color: active ? '#fff' : TEXT_MUTED }}>
                    {t.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </View>
      )}

      {/* ── POS dedicated view ── */}
      {channelTab === 'pos' && !isStaff ? (
        <PosTabContent
          dayStr={posDayStr}
          onSetDay={setPosDayStr}
          onSelectOrder={(order) => {
            setSelectedOrder(order);
            Haptics.selectionAsync();
          }}
        />
      ) : channelTab === 'wholesale' && !isStaff ? (
        /* ── Wholesale dedicated view ── */
        <WholesaleTabContent
          allOrders={allOrders}
          isLoading={isLoading}
          refreshing={refreshing}
          onRefresh={onRefresh}
          filter={wsFilterParam}
          onFilterChange={setWsFilterParam}
          onOrderPress={(order) => {
            setSelectedOrder(order);
            Haptics.selectionAsync();
          }}
          onCreateNew={() => setShowCreateWholesale(true)}
        />
      ) : (
        /* ── Unified All Orders / App Orders view ── */
        <>
          {/* Drill-down banner */}
          {isDrillActive && drillLabel && (
            <View style={{ backgroundColor: SURFACE, borderBottomWidth: 1, borderBottomColor: BORDER, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, paddingVertical: 10, gap: 10 }}>
              <View style={{ backgroundColor: BRAND + '20', borderRadius: 8, width: 28, height: 28, alignItems: 'center', justifyContent: 'center' }}>
                <Feather name="filter" size={13} color={BRAND} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={{ fontSize: 11, fontWeight: '700', color: BRAND, letterSpacing: 0.5 }}>DRILL-DOWN ACTIVE</Text>
                <Text style={{ fontSize: 12, color: TEXT, fontWeight: '500', marginTop: 1 }}>{drillLabel}</Text>
              </View>
              <Pressable onPress={() => { drillModeRef.current = null; router.replace('/(director)/orders' as any); }} style={{ padding: 4 }}>
                <Feather name="x" size={16} color={BRAND} />
              </Pressable>
            </View>
          )}

          {/* Shared Search bar */}
          <View style={{ backgroundColor: SURFACE, paddingHorizontal: 14, paddingTop: 10, paddingBottom: 8, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: BORDER }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', backgroundColor: BG, borderRadius: 11, paddingHorizontal: 12, height: 40, borderWidth: 1, borderColor: BORDER, gap: 8 }}>
              <Feather name="search" size={15} color={TEXT_MUTED} />
              <TextInput
                style={{ flex: 1, fontSize: 14, color: TEXT }}
                placeholder="Search order #, customer, invoice, PO, or item…"
                placeholderTextColor={TEXT_MUTED}
                value={searchQuery}
                onChangeText={setSearchQuery}
                returnKeyType="search"
                autoCapitalize="none"
              />
              {searchQuery.length > 0 && (
                <Pressable onPress={() => setSearchQuery('')} hitSlop={8}>
                  <Feather name="x-circle" size={15} color={TEXT_MUTED} />
                </Pressable>
              )}
            </View>
          </View>

          {/* Date range bar */}
          <View style={[styles.dateBar, { backgroundColor: SURFACE, borderBottomColor: BORDER }]}>
            {([
              { key: 'all',   label: 'All' },
              { key: 'today', label: `Today (${totalToday})` },
              { key: 'week',  label: 'This Week' },
              { key: 'month', label: 'Month' },
              { key: 'date',  label: 'Pick Date' },
            ] as const).map((m) => {
              const active = viewMode === m.key;
              return (
                <Pressable
                  key={m.key}
                  onPress={() => {
                    setViewMode(m.key);
                    if (m.key === 'date') setShowCalendar(true);
                    Haptics.selectionAsync();
                  }}
                  style={[styles.dateTab, { borderBottomWidth: 2, borderBottomColor: active ? BRAND : 'transparent' }]}
                >
                  <Text style={{ fontWeight: active ? '700' : '400', fontSize: 12, color: active ? BRAND : TEXT_MUTED }}>
                    {m.key === 'date' && viewMode === 'date' ? fmtDateChip(selectedDate) : m.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          {/* Fulfilment status filter chips */}
          <View style={{ backgroundColor: BG, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: BORDER }}>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={{ paddingHorizontal: 14, paddingVertical: 8, gap: 6 }}
            >
              {STATUS_FILTER_TABS.map((t) => {
                const active = filter === t.key;
                return (
                  <Pressable
                    key={t.key}
                    onPress={() => {
                      setFilter(t.key);
                      Haptics.selectionAsync();
                    }}
                    style={[
                      chipStyles.chip,
                      active && { backgroundColor: '#111827', borderColor: '#111827' },
                    ]}
                  >
                    <Text style={[chipStyles.chipText, active && { color: '#fff' }]}>{t.label}</Text>
                  </Pressable>
                );
              })}
            </ScrollView>
          </View>

          {/* Payment status filter chips */}
          <View style={{ backgroundColor: BG, borderBottomWidth: 1, borderBottomColor: BORDER }}>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={{ paddingHorizontal: 14, paddingVertical: 7, gap: 6 }}
            >
              {PAYMENT_FILTER_TABS.map((t) => {
                const active = paymentFilter === t.key;
                return (
                  <Pressable
                    key={t.key}
                    onPress={() => {
                      setPaymentFilter(t.key);
                      Haptics.selectionAsync();
                    }}
                    style={[
                      chipStyles.payChip,
                      active && { backgroundColor: BRAND, borderColor: BRAND },
                    ]}
                  >
                    <Text style={[chipStyles.payChipText, active && { color: BRAND_TEXT_ON }]}>{t.label}</Text>
                  </Pressable>
                );
              })}
            </ScrollView>
          </View>

          {/* Selected date bar */}
          {viewMode === 'date' && (
            <Pressable
              onPress={() => setShowCalendar(true)}
              style={{ backgroundColor: SURFACE, borderBottomWidth: 1, borderBottomColor: BORDER, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, paddingVertical: 11 }}
            >
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <Feather name="calendar" size={15} color={BRAND} />
                <Text style={{ fontSize: 13, fontWeight: '600', color: BRAND }}>
                  {selectedDate.toLocaleDateString('en-AU', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}
                </Text>
              </View>
              <Feather name="chevron-right" size={16} color={TEXT_MUTED} />
            </Pressable>
          )}

          <ScrollView
            style={{ flex: 1, backgroundColor: BG }}
            contentContainerStyle={{ paddingBottom: 40 }}
            refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={BRAND} />}
            showsVerticalScrollIndicator={false}
          >
            {/* Cross-channel net revenue summary strip */}
            <UnifiedSummaryStrip
              orders={filteredOrders}
              showChannelBreakdown={channelTab === 'all' && !isStaff}
            />

            {/* Pinned in-flight App queue strip (App tab only) */}
            {channelTab === 'app' && liveOrders.length > 0 && (
              <View style={{ paddingHorizontal: 14, paddingTop: 10, paddingBottom: 6 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 }}>
                  <Text style={ios.sectionLabel}>IN-FLIGHT QUEUE ({liveOrders.length})</Text>
                  <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
                    {LIVE_FILTER_TABS.map((lt) => {
                      const active = liveFilter === lt.key;
                      return (
                        <Pressable
                          key={lt.key}
                          onPress={() => setLiveFilter(lt.key)}
                          style={{
                            paddingHorizontal: 9,
                            paddingVertical: 4,
                            borderRadius: 10,
                            backgroundColor: active ? BRAND : SURFACE,
                            borderWidth: 1,
                            borderColor: active ? BRAND : BORDER,
                          }}
                        >
                          <Text style={{ fontSize: 11, fontWeight: '600', color: active ? BRAND_TEXT_ON : TEXT_MUTED }}>
                            {lt.label}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </ScrollView>
                </View>
                <ScrollView horizontal showsHorizontalScrollIndicator={false}>
                  {filteredLiveOrders.map((o) => (
                    <LiveOrderCard
                      key={o.id}
                      order={o}
                      onPress={() => {
                        setSelectedOrder(o);
                        Haptics.selectionAsync();
                      }}
                    />
                  ))}
                </ScrollView>
              </View>
            )}

            {/* Day-grouped unified orders list */}
            {isLoading && filteredOrders.length === 0 ? (
              <View style={{ paddingVertical: 64, alignItems: 'center' }}>
                <ActivityIndicator color={BRAND} />
              </View>
            ) : dayGroupedOrders.length === 0 ? (
              <View style={{ alignItems: 'center', justifyContent: 'center', paddingVertical: 56, paddingHorizontal: 24, gap: 8 }}>
                <Feather name="inbox" size={34} color={TEXT_FAINT} />
                <Text style={{ fontSize: 16, fontWeight: '700', color: TEXT }}>No matching orders</Text>
                <Text style={{ fontSize: 13, color: TEXT_MUTED, textAlign: 'center' }}>
                  Adjust the date range, channel tab, status, payment filter, or search query.
                </Text>
                {hasActiveFilters && (
                  <Pressable
                    onPress={() => {
                      setFilter('all');
                      setPaymentFilter('all');
                      setSearchQuery('');
                    }}
                    style={{ marginTop: 8, paddingHorizontal: 16, paddingVertical: 8, backgroundColor: BRAND, borderRadius: 20 }}
                  >
                    <Text style={{ fontSize: 13, fontWeight: '600', color: BRAND_TEXT_ON }}>Reset filters</Text>
                  </Pressable>
                )}
              </View>
            ) : (
              <View style={{ paddingHorizontal: 14, paddingTop: 10 }}>
                {dayGroupedOrders.map((group) => (
                  <View key={group.key} style={ios.section}>
                    <View style={ios.sectionRow}>
                      <Text style={ios.sectionLabel}>{group.label}</Text>
                      <Text style={{ fontSize: 12, fontWeight: '600', color: TEXT_MUTED }}>
                        {group.orders.length} order{group.orders.length !== 1 ? 's' : ''}
                      </Text>
                    </View>
                    <View style={ios.listCard}>
                      {group.orders.map((order, idx) => (
                        <UnifiedOrderRow
                          key={`${deriveOrderChannel(order)}-${order.id}`}
                          order={order}
                          variant="row"
                          isLast={idx === group.orders.length - 1}
                          showChannelBadge={channelTab === 'all' && !isStaff}
                          onPress={() => {
                            setSelectedOrder(order);
                            Haptics.selectionAsync();
                          }}
                        />
                      ))}
                    </View>
                  </View>
                ))}
              </View>
            )}
          </ScrollView>
        </>
      )}

      {/* ── Unified Order Detail Modal (App, POS, and Wholesale) ── */}
      <UnifiedOrderDetailModal
        order={selectedOrder}
        visible={!!selectedOrder}
        onClose={() => setSelectedOrder(null)}
        onStatusChange={handleStatusChange}
        onAcceptOrder={async (orderId) => {
          try {
            await api.director.acceptOrder(orderId);
            await invalidateOrderQueries();
            setSelectedOrder((prev) => (prev ? { ...prev, status: 'accepted', fulfilmentStatus: 'accepted' } : null));
            Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
          } catch (error) {
            Alert.alert('Error', getErrorMessage(error));
          }
        }}
        onPrintReceipt={() => (selectedOrder ? printOrder(selectedOrder) : Promise.resolve())}
        onViewInvoice={() => (selectedOrder ? handleViewInvoice(selectedOrder) : Promise.resolve())}
        printing={printingOrderId === selectedOrder?.id}
        canCancelRefund={canCancelRefund}
        onPosVoid={handlePosVoid}
        onPosRestore={handlePosRestore}
        onPosRefund={handlePosRefund}
        onEditWholesale={(order) => {
          setSelectedOrder(null);
          setTimeout(() => setEditWholesaleOrder(order), 300);
        }}
        onAdjustWholesale={(order) => {
          setSelectedOrder(null);
          setTimeout(() => setAdjustWholesaleOrder(order), 300);
        }}
        onMarkPaid={(order) => {
          setSelectedOrder(null);
          setTimeout(() => setMarkPaidOrder(order), 300);
        }}
        onSendRevisedInvoice={async (order) => {
          if (sendingRevisedInvoice) return;
          setSendingRevisedInvoice(true);
          try {
            const result = await api.director.sendRevisedWholesaleInvoice(order.id);
            Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
            Alert.alert('Invoice Sent', `Revised invoice emailed to ${result.sentTo}.`);
          } catch (err: any) {
            Alert.alert('Error', err?.message ?? 'Could not send invoice email.');
          } finally {
            setSendingRevisedInvoice(false);
          }
        }}
      />

      <MarkPaidModal
        order={markPaidOrder}
        onClose={() => setMarkPaidOrder(null)}
        marking={markingPaid}
        onConfirm={async (orderId, paymentReference) => {
          setMarkingPaid(true);
          try {
            await api.director.markWholesaleInvoicePaid(orderId, paymentReference);
            await invalidateOrderQueries();
            Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
            setMarkPaidOrder(null);
          } catch (err: any) {
            Alert.alert('Error', err?.message ?? 'Could not mark invoice as paid.');
          } finally {
            setMarkingPaid(false);
          }
        }}
      />

      <EditWholesaleOrderSheet
        order={editWholesaleOrder}
        visible={!!editWholesaleOrder}
        onClose={() => setEditWholesaleOrder(null)}
        onSaved={() => {
          invalidateOrderQueries();
        }}
      />
      <AdjustWholesaleOrderSheet
        order={adjustWholesaleOrder}
        visible={!!adjustWholesaleOrder}
        onClose={() => setAdjustWholesaleOrder(null)}
        onSaved={() => {
          invalidateOrderQueries();
        }}
      />
      <CreateWholesaleOrderSheet
        visible={showCreateWholesale}
        onClose={() => setShowCreateWholesale(false)}
        onCreated={(order: any) => {
          invalidateOrderQueries();
          setShowCreateWholesale(false);
          if (order) setSelectedOrder(order as any);
        }}
      />

      <CalendarModal
        visible={showCalendar}
        onClose={() => setShowCalendar(false)}
        selectedDate={selectedDate}
        onSelectDate={(d) => setSelectedDate(d)}
        ordersByDate={ordersByDate}
      />
    </DirectorTabScreen>
  );
}

const sumStyles = StyleSheet.create({
  tile: {
    flex: 1,
    backgroundColor: SURFACE,
    borderRadius: 12,
    padding: 10,
    borderWidth: 1,
    borderColor: BORDER,
    gap: 2,
  },
  label: {
    fontSize: 9,
    fontWeight: '700',
    color: TEXT_MUTED,
    letterSpacing: 0.6,
  },
  value: {
    fontSize: 15,
    fontWeight: '800',
    color: TEXT,
  },
  sub: {
    fontSize: 10,
    color: TEXT_MUTED,
  },
  channelTile: {
    flex: 1,
    backgroundColor: SURFACE,
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderWidth: 1,
    gap: 2,
  },
  channelLabel: {
    fontSize: 9,
    fontWeight: '800',
    letterSpacing: 0.5,
  },
  channelCount: {
    fontSize: 10,
    fontWeight: '600',
    color: TEXT_MUTED,
  },
  channelAmount: {
    fontSize: 13,
    fontWeight: '700',
    color: TEXT,
  },
});

const chipStyles = StyleSheet.create({
  chip: {
    paddingHorizontal: 13,
    paddingVertical: 7,
    borderRadius: 18,
    backgroundColor: SURFACE,
    borderWidth: 1,
    borderColor: BORDER,
  },
  chipText: {
    fontSize: 13,
    fontWeight: '600',
    color: TEXT,
  },
  payChip: {
    paddingHorizontal: 11,
    paddingVertical: 5,
    borderRadius: 14,
    backgroundColor: SURFACE,
    borderWidth: 1,
    borderColor: BORDER,
  },
  payChipText: {
    fontSize: 12,
    fontWeight: '600',
    color: TEXT_MUTED,
  },
});

const ios = StyleSheet.create({
  section: { marginBottom: 18 },
  sectionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 8,
    paddingHorizontal: 2,
  },
  sectionLabel: {
    fontSize: 12,
    fontWeight: '700',
    color: TEXT_MUTED,
    textTransform: 'uppercase',
    letterSpacing: 0.9,
  },
  listCard: {
    backgroundColor: SURFACE,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: BORDER,
    overflow: 'hidden',
  },
});

function MarkPaidModal({
  order,
  onClose,
  onConfirm,
  marking,
}: {
  order: ApiOrder | null;
  onClose: () => void;
  onConfirm: (orderId: string, paymentReference?: string) => void;
  marking: boolean;
}) {
  const insets = useSafeAreaInsets();
  const [ref, setRef] = useState('');
  useEffect(() => {
    setRef('');
  }, [order?.id]);
  if (!order) return null;
  return (
    <Modal visible animationType="fade" transparent onRequestClose={onClose}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.45)', justifyContent: 'flex-end' }}
      >
        <View
          style={{
            backgroundColor: SURFACE,
            borderTopLeftRadius: 20,
            borderTopRightRadius: 20,
            padding: 20,
            paddingBottom: insets.bottom + 16,
            gap: 12,
            borderWidth: 1,
            borderColor: BORDER,
            borderBottomWidth: 0,
          }}
        >
          <View style={{ width: 40, height: 4, borderRadius: 2, backgroundColor: BORDER, alignSelf: 'center', marginBottom: 4 }} />
          <Text style={{ fontSize: 17, fontWeight: '700', color: TEXT }}>Mark as Paid</Text>
          <Text style={{ fontSize: 13, color: TEXT_MUTED }}>
            #{order.orderNumber ?? order.poReference ?? order.id.slice(0, 8).toUpperCase()} · {order.customerName ?? ''}
          </Text>
          <Text style={{ fontSize: 24, fontWeight: '800', color: TEXT }}>{fmtCents(order.totalCents ?? 0)}</Text>

          <Text style={{ fontSize: 12, fontWeight: '600', color: TEXT_MUTED, marginTop: 4 }}>
            Payment Reference (optional)
          </Text>
          <TextInput
            style={{
              backgroundColor: SURFACE_RAISED,
              borderWidth: 1,
              borderColor: BORDER,
              borderRadius: 10,
              paddingHorizontal: 12,
              paddingVertical: 10,
              color: TEXT,
              fontSize: 14,
            }}
            placeholder="e.g. EFT receipt 20240610, BSB transfer"
            placeholderTextColor={TEXT_MUTED}
            value={ref}
            onChangeText={setRef}
            returnKeyType="done"
            autoCapitalize="none"
          />

          <View style={{ flexDirection: 'row', gap: 10, marginTop: 6 }}>
            <Pressable
              onPress={onClose}
              style={({ pressed }) => ({
                flex: 1,
                height: 46,
                borderRadius: 12,
                alignItems: 'center',
                justifyContent: 'center',
                backgroundColor: SURFACE_RAISED,
                borderWidth: 1,
                borderColor: BORDER,
                opacity: pressed ? 0.7 : 1,
              })}
            >
              <Text style={{ color: TEXT, fontWeight: '600', fontSize: 14 }}>Cancel</Text>
            </Pressable>
            <Pressable
              onPress={() => onConfirm(order.id, ref.trim() || undefined)}
              disabled={marking}
              style={({ pressed }) => ({
                flex: 2,
                height: 46,
                borderRadius: 12,
                flexDirection: 'row',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 6,
                backgroundColor: GREEN,
                opacity: pressed || marking ? 0.7 : 1,
              })}
            >
              {marking ? <ActivityIndicator size="small" color="#fff" /> : <Feather name="check-circle" size={16} color="#fff" />}
              <Text style={{ color: '#fff', fontWeight: '700', fontSize: 14 }}>{marking ? 'Marking…' : 'Mark as Paid'}</Text>
            </Pressable>
          </View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}
