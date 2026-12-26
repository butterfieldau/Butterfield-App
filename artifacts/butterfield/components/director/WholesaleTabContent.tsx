import { Feather } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import React, { useMemo, useState } from 'react';
import {
  ActivityIndicator, Pressable,
  RefreshControl, ScrollView, Text, View,
} from 'react-native';
import type { ApiOrder } from '@/lib/api';
import { STATUS_LABEL } from '@/lib/orderStatus';
import { normalizeOrderItems } from '@/lib/orderItems';
import { isDirectorBrowserMode } from '@/lib/directorBrowserMode';
import { WholesaleStatementModal } from './WholesaleStatementModal';
import { Badge, Button, Card, Chips, Hero, Row, Stats } from './kit';
import * as T from './kit/theme';
const BG = T.BG, BORDER = T.BORDER, SURFACE = T.CARD, TEXT = T.TEXT, TEXT_MUTED = T.MUTED, TEXT_FAINT = T.FAINT, BRAND = T.BLUE;

function fmtCents(cents: number): string {
  return `$${(cents / 100).toLocaleString('en-AU', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

function isWholesalePaid(order: ApiOrder): boolean {
  return !!(
    (order as any).isPaid ||
    String((order as any).stripePaymentStatus ?? '').toLowerCase() === 'paid' ||
    String((order as any).invoiceStatus ?? '').toLowerCase() === 'paid'
  );
}

function isOverdueWholesale(order: ApiOrder): boolean {
  if (isWholesalePaid(order)) return false;
  if (!order.scheduledDate && !(order as any).deliveryDate) return false;
  if (['delivered', 'cancelled', 'completed'].includes(order.status)) return false;
  const dateStr = (order.scheduledDate ?? (order as any).deliveryDate) as string;
  return new Date(dateStr) < new Date();
}

const WS_FILTER_TABS = [
  { key: 'all',        label: 'All Active' },
  { key: 'overdue',    label: 'Overdue' },
  { key: 'processing', label: 'Confirmed' },
  { key: 'dispatched', label: 'Dispatched' },
  { key: 'delivered',  label: 'Invoiced' },
];

function getWeekGroup(order: ApiOrder): string {
  const now   = new Date();
  const d     = new Date(order.createdAt);
  const diffMs = now.getTime() - d.getTime();
  const days   = diffMs / (1000 * 60 * 60 * 24);
  if (days <= 7)  return 'This week';
  if (days <= 14) return 'Last week';
  return 'Older';
}

function WholesaleOrderCard({ order, onPress, canViewFinancials }: { order: ApiOrder; onPress: () => void; canViewFinancials: boolean }) {
  const isOverdue = canViewFinancials && isOverdueWholesale(order);
  const items = normalizeOrderItems(order.items);
  const itemCount = items.reduce((s, i) => s + i.quantity, 0);
  const subtotal = order.totalCents ?? 0;
  const gst      = Math.round(subtotal / 11);
  const exGst    = subtotal - gst;
  const isPaid   = canViewFinancials && isWholesalePaid(order);

  const statusTone = isOverdue ? 'red' : ['dispatched', 'delivered', 'completed'].includes(order.status) ? 'green' : 'blue';

  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => ({ marginBottom: 8, opacity: pressed ? 0.92 : 1 })}
    >
      <Card style={{ overflow: 'hidden', borderLeftWidth: isOverdue ? 4 : 0, borderLeftColor: T.RED }}>
        <Row
          title={`#${order.orderNumber ?? (order as any).poReference ?? order.id.slice(0, 8).toUpperCase()}${order.customerName ? ` · ${order.customerName}` : ''}`}
          subtitle={`${itemCount} item${itemCount !== 1 ? 's' : ''}${(order as any).scheduledDate ? ` · Delivery ${new Date((order as any).scheduledDate).toLocaleDateString([], { day: 'numeric', month: 'short', year: 'numeric' })}` : ''}${canViewFinancials && isPaid ? ' · Paid' : ''}`}
          value={canViewFinancials ? fmtCents(subtotal) : undefined}
          badge={{ label: isOverdue ? 'Overdue' : STATUS_LABEL[order.status] ?? order.status, tone: statusTone }}
          icon="truck"
          tone={statusTone}
          onPress={onPress}
          first
        />
        {canViewFinancials ? (
          <View style={{ paddingHorizontal: 16, paddingBottom: 12, flexDirection: 'row', justifyContent: 'space-between' }}>
            <Text style={{ fontSize: 11, color: T.MUTED }}>ex-GST {fmtCents(exGst)}</Text>
            {isPaid ? <Badge label="Paid" tone="green" /> : null}
          </View>
        ) : null}
      </Card>
    </Pressable>
  );
}

export function WholesaleTabContent({
  allOrders,
  isLoading,
  refreshing,
  onRefresh,
  filter,
  onFilterChange,
  onOrderPress,
  onCreateNew,
  canViewFinancials = true,
}: {
  allOrders: ApiOrder[];
  isLoading: boolean;
  refreshing: boolean;
  onRefresh: () => Promise<void>;
  filter: string;
  onFilterChange: (f: string) => void;
  onOrderPress: (order: ApiOrder) => void;
  onCreateNew: () => void;
  canViewFinancials?: boolean;
}) {
  const browserMode = isDirectorBrowserMode();
  const [statementOpen, setStatementOpen] = useState(false);

  const wholesaleOrders = useMemo(
    () => allOrders.filter((o) => o.orderSource === 'wholesale'),
    [allOrders],
  );

  const filteredOrders = useMemo(() => {
    if (filter === 'all')        return wholesaleOrders;
    if (filter === 'overdue')    return canViewFinancials ? wholesaleOrders.filter(isOverdueWholesale) : wholesaleOrders;
    return wholesaleOrders.filter((o) => o.status === filter);
  }, [wholesaleOrders, filter, canViewFinancials]);

  const sections = useMemo(() => {
    const groups: Record<string, ApiOrder[]> = {};
    for (const o of filteredOrders) {
      const g = getWeekGroup(o);
      (groups[g] ??= []).push(o);
    }
    return (['This week', 'Last week', 'Older'] as const)
      .filter((g) => groups[g]?.length)
      .map((g) => ({ label: g, items: groups[g] }));
  }, [filteredOrders]);

  const kpi = useMemo(() => {
    const outstanding = canViewFinancials ? wholesaleOrders.filter((o) => !isWholesalePaid(o) && !['cancelled', 'refunded', 'completed'].includes(o.status)) : [];
    const outstandingCents = outstanding.reduce((s, o) => s + (o.totalCents ?? 0), 0);
    const overdueOrders = canViewFinancials ? wholesaleOrders.filter(isOverdueWholesale) : [];
    const overdueCount     = overdueOrders.length;
    const overdueAmountCents = overdueOrders.reduce((s, o) => s + (o.totalCents ?? 0), 0);
    const overdueAccountsCount = new Set(overdueOrders.map(o => (o as any).customerId ?? o.customerName)).size;
    const avgOrderCents    = canViewFinancials && wholesaleOrders.length > 0
      ? Math.round(wholesaleOrders.reduce((s, o) => s + (o.totalCents ?? 0), 0) / wholesaleOrders.length)
      : 0;

    const thisWeekOrders = wholesaleOrders.filter(o => getWeekGroup(o) === 'This week').length;

    return { outstandingCents, overdueCount, overdueAmountCents, overdueAccountsCount, avgOrderCents, thisWeekOrders };
  }, [wholesaleOrders, canViewFinancials]);

  const filterTabs = canViewFinancials
    ? WS_FILTER_TABS
    : WS_FILTER_TABS.filter((tab) => tab.key !== 'overdue').map((tab) => tab.key === 'delivered' ? { ...tab, label: 'Delivered' } : tab);

  return (
    <View style={{ flex: 1, backgroundColor: BG }}>
      <ScrollView
        contentContainerStyle={{ paddingBottom: 120 }}
        showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={BRAND} />}
      >
        {/* Hero Stat */}
        {canViewFinancials && wholesaleOrders.length > 0 && (
          <View style={{ paddingHorizontal: 18, paddingTop: 14 }}>
            <Hero label="Outstanding balance" value={fmtCents(kpi.outstandingCents)} note={kpi.overdueAccountsCount > 0 ? `${kpi.overdueAccountsCount} accounts overdue · ${fmtCents(kpi.overdueAmountCents)}` : undefined}
              pairs={[{ label: 'Overdue', value: fmtCents(kpi.overdueAmountCents) }, { label: 'This week', value: String(kpi.thisWeekOrders) }]} />
          </View>
        )}

        {/* Sub KPIs */}
        {wholesaleOrders.length > 0 && (
          <View style={{ paddingHorizontal: 18, paddingTop: 14, marginBottom: 8 }}>
            <Stats items={[
              ...(canViewFinancials ? [{ label: 'Avg order', value: fmtCents(kpi.avgOrderCents) }] : []),
              { label: 'This week', value: kpi.thisWeekOrders },
              { label: 'Overdue', value: kpi.overdueCount },
            ]} />
          </View>
        )}

        {browserMode && canViewFinancials && (
          <View style={{ paddingHorizontal: 20, paddingTop: 12, flexDirection: 'row', justifyContent: 'flex-end' }}>
            <Pressable
              onPress={() => setStatementOpen(true)}
              accessibilityRole="button"
              accessibilityLabel="Account statement"
              testID="button-open-account-statement"
              style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 14, paddingVertical: 8, borderRadius: 8, borderWidth: 1, borderColor: BORDER, backgroundColor: SURFACE, opacity: pressed ? 0.85 : 1 })}
            >
              <Feather name="file-text" size={14} color={TEXT} />
              <Text style={{ fontSize: 13, fontWeight: '700', color: TEXT }}>Account statement</Text>
            </Pressable>
          </View>
        )}

        {/* Filter chips */}
        <View>
          <View style={{ paddingHorizontal: 18, paddingVertical: 10 }}>
            <Chips items={filterTabs.map((tab) => ({ key: tab.key, label: tab.label }))} value={filter}
              onChange={(value) => { onFilterChange(value); Haptics.selectionAsync(); }} />
          </View>
        </View>

        {isLoading && !refreshing ? (
          <View style={{ paddingVertical: 40, alignItems: 'center', justifyContent: 'center' }}>
            <ActivityIndicator color={BRAND} size="large" />
          </View>
        ) : (
          <View style={{ paddingHorizontal: 20 }}>
            {filteredOrders.length === 0 ? (
              <View style={{ alignItems: 'center', paddingVertical: 16, gap: 8 }}>
                <Feather name="package" size={48} color={BORDER} />
                <Text style={{ color: TEXT_FAINT, fontWeight: '600', fontSize: 12 }}>
                  {filter === 'all' ? 'No wholesale orders yet' : `No ${WS_FILTER_TABS.find(t => t.key === filter)?.label ?? filter} orders`}
                </Text>
              </View>
            ) : sections.length > 0 ? (
              sections.map((section) => (
                <View key={section.label} style={{ marginBottom: 8 }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 12 }}>
                    <Text style={{ fontSize: 11, fontWeight: '800', color: TEXT_MUTED, letterSpacing: 1, textTransform: 'uppercase' }}>
                      {section.label}
                    </Text>
                    <View style={{ height: 1, flex: 1, backgroundColor: BORDER, opacity: 0.3 }} />
                  </View>
                  {section.items.map((order) => (
                    <WholesaleOrderCard key={order.id} order={order} canViewFinancials={canViewFinancials} onPress={() => onOrderPress(order)} />
                  ))}
                </View>
              ))
            ) : (
              filteredOrders.map((order) => (
                <WholesaleOrderCard key={order.id} order={order} canViewFinancials={canViewFinancials} onPress={() => onOrderPress(order)} />
              ))
            )}
          </View>
        )}
      </ScrollView>

      {browserMode && <WholesaleStatementModal visible={statementOpen} onClose={() => setStatementOpen(false)} />}

      {/* FAB */}
      <View style={{ position: 'absolute', bottom: 24, left: 20, right: 20, flexDirection: 'row', justifyContent: 'flex-end' }}>
        <Button
          title="New Wholesale Order"
          icon="plus"
          onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium); onCreateNew(); }}
          style={{ borderRadius: 999, paddingHorizontal: 24 }}
        />
      </View>
    </View>
  );
}

export default WholesaleTabContent;
