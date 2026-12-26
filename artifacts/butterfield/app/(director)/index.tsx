import { Feather } from '@expo/vector-icons';
import { router } from '@/lib/directorRouter';
import React, { useRef } from 'react';
import { useScrollToTopCompat as useScrollToTop } from '@/hooks/useScrollToTopCompat';
import {
  ActivityIndicator, RefreshControl, ScrollView, StyleSheet, Text, useWindowDimensions, View,
} from 'react-native';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { useAuth } from '@/context/AuthContext';
import { DirectorTabScreen } from '@/components/DirectorTabScreen';
import { api } from '@/lib/api';
import { useRefreshControl } from '@/hooks/useRefreshControl';
import { StaffDashboard } from './_staff-dashboard';
import { fmtAUD, timeAgo } from '@/components/director/dashboardHelpers';
import Sparkline from '@/components/director/Sparkline';
import {
  Delta, Heading, HourlyChart, IconTile, RevenueTrend, Surface, Touch, portalData, tones, type IconName,
} from '@/components/director/DashboardParts';
import { STATUS_COLORS, STATUS_LABEL, isWholesaleOrderPaid } from '@/lib/orderStatus';
import { BG, BLUE, BORDER, CARD, MUTED, NAVY, RED, TEXT } from '@/components/director/workforceTheme';
import { isDirectorBrowserMode } from '@/lib/directorBrowserMode';
import { useFocusStatusBar } from '@/hooks/useScrollStatusBar';

// Pages opened from the dashboard slide in over the tabs, so back and swipe return here.
// The browser portal already has page history, so it uses its normal routes.
function open(pathname: string, params?: Record<string, string>) {
  router.push((params ? { pathname, params } : pathname) as any);
}
const openOrders = (params?: Record<string, string>) =>
  open(isDirectorBrowserMode() ? '/(director)/orders' : '/drill-orders', params);
const openPeople = (params?: Record<string, string>) =>
  open(isDirectorBrowserMode() ? '/(director)/users' : '/drill-people', params);
const openProducts = () => open(isDirectorBrowserMode() ? '/(director)/products' : '/drill-products');
const openTimesheets = (tab: 'roster' | 'timesheets') => open('/director-timesheets', { tab });
const openStaffHub = (tab: string, manage = false) => open('/director-staffhub', manage ? { tab, manage: '1' } : { tab });
const openCategory = (category: string) => open('/director-more-category', { category });

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;

// ── Director/Master dashboard ─────────────────────────────────────────────────
function DirectorDashboardInner() {
  const { user } = useAuth();
  const canViewWholesaleFinancials = user?.role === 'director' || user?.role === 'master';
  const { width } = useWindowDimensions();
  const wide = width >= 1100;
  const greeting = (() => { const h = new Date().getHours(); return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening'; })();
  const firstName = user?.name?.split(' ')[0] ?? 'Director';
  const dateLabel = new Date().toLocaleDateString('en-AU', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'Australia/Sydney' });

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ['director-stats'],
    queryFn: () => api.director.stats(),
    refetchInterval: 30000,
    placeholderData: keepPreviousData,
  });

  const { data: activityData, refetch: refetchActivity } = useQuery({
    queryKey: ['director-activity'],
    queryFn: () => api.director.activity(),
    refetchInterval: 60000,
    placeholderData: keepPreviousData,
  });

  const { data: insightsData, refetch: refetchInsights } = useQuery({
    queryKey: ['director-insights'],
    queryFn: () => api.director.insights(),
    refetchInterval: 30000,
    placeholderData: keepPreviousData,
  });

  const { data: sparklinesData, refetch: refetchSparklines } = useQuery({
    queryKey: ['director-sparklines'],
    queryFn: () => api.director.sparklines(),
    refetchInterval: 60000,
    placeholderData: keepPreviousData,
    staleTime: 5 * 60 * 1000,
  });

  const { data: liveOrders } = useQuery({
    queryKey: ['director-live-orders'],
    queryFn: () => api.director.orders(),
    refetchInterval: 15000,
    staleTime: 10_000,
    select: (d) =>
      (d?.data ?? [])
        .filter(o => {
          if (['completed', 'delivered', 'cancelled', 'refunded'].includes(o.status)) return false;
          const isWholesale = (o as any).orderSource === 'wholesale' || o.type === 'wholesale';
          if (isWholesale) {
            if (['dispatched', 'delivered', 'paid'].includes(o.status)) return false;
            if (isWholesaleOrderPaid(o)) return false;
          }
          return true;
        })
        .slice(0, 6),
  });

  const s = data?.data;
  const activity: any[] = activityData?.data ?? [];
  const insights = insightsData?.data;
  const pendingStaff = s?.users.pendingStaff ?? 0;
  const pendingWholesale = s?.users.pendingWholesale ?? 0;
  const highIssues = s?.issues.high ?? 0;
  const pendingApprovals = pendingStaff + pendingWholesale;
  const show = (n: number | undefined) => (s ? String(n ?? 0) : '–');
  const money = (cents: number | undefined) => (s ? fmtAUD(cents ?? 0) : '–');

  const scrollRef = useRef(null);
  useScrollToTop(scrollRef);
  const { onRefresh } = useRefreshControl(refetch, refetchActivity, refetchInsights, refetchSparklines);

  const alerts: Array<{ key: string; icon: IconName; title: string; detail: string; onPress: () => void }> = [];
  if (pendingStaff > 0) alerts.push({ key: 'staff', icon: 'user-check', title: `${plural(pendingStaff, 'staff account')} awaiting approval`, detail: 'Review in People', onPress: () => openPeople({ tab: 'Staff' }) });
  if (pendingWholesale > 0) alerts.push({ key: 'wholesale', icon: 'briefcase', title: `${plural(pendingWholesale, 'wholesale application')} pending`, detail: 'Review in People', onPress: () => openPeople({ tab: 'Wholesale' }) });
  if (highIssues > 0) alerts.push({ key: 'issues', icon: 'alert-triangle', title: `${plural(highIssues, 'high-priority issue')} open`, detail: 'Open in Staff Hub', onPress: () => openStaffHub('issues', true) });

  const hero = (
    <View style={styles.hero}>
      <Touch label="Today's revenue" onPress={() => openOrders({ drillMode: 'today' })}>
        <Text style={styles.heroOverline}>TODAY’S REVENUE</Text>
        <View style={styles.heroRow}>
          <View style={{ flexShrink: 1 }}>
            <Text style={styles.heroFigure} numberOfLines={1} adjustsFontSizeToFit>{money(s?.revenue.today)}</Text>
            {s?.revenue.todayDeltaPct != null && (
              <View style={styles.heroDelta}>
                <Delta pct={s.revenue.todayDeltaPct} onDark />
                <Text style={styles.heroNote}>vs same time last week</Text>
              </View>
            )}
          </View>
          {insights && <RevenueTrend hours={insights.hourly} />}
        </View>
      </Touch>
      <View style={styles.heroSplit}>
        {([
          { label: 'THIS WEEK', value: s?.revenue.week, delta: s?.revenue.weekDeltaPct, mode: 'week' },
          { label: 'THIS MONTH', value: s?.revenue.month, delta: s?.revenue.monthDeltaPct, mode: 'month' },
        ] as const).map((r, i) => (
          <Touch key={r.label} label={r.label} onPress={() => openOrders({ drillMode: r.mode })}
            style={[styles.heroCol, i > 0 && styles.heroColDivider]}>
            <Text style={styles.heroOverline}>{r.label}</Text>
            <View style={styles.heroColRow}>
              <Text style={styles.heroColFigure}>{money(r.value)}</Text>
              <Delta pct={r.delta} onDark />
            </View>
          </Touch>
        ))}
      </View>
    </View>
  );

  const glance = (
    <View>
      <Heading title="At a glance" />
      <Surface style={{ overflow: 'hidden' }}>
        <View style={{ flexDirection: 'row' }}>
          {([
            { label: 'Active orders', value: s?.orders.active, icon: 'shopping-bag', tone: 'blue', note: 'right now', onPress: () => openOrders({ tab: 'app', filterParam: 'active' }) },
            { label: 'Staff on shift', value: s?.staff.clockedIn, icon: 'clock', tone: 'green', note: (s?.staff.longShifts ?? 0) > 0 ? `${s?.staff.longShifts} over 10h` : 'clocked in', onPress: () => openTimesheets('timesheets') },
          ] as const).map((k, i) => (
            <Touch key={k.label} label={k.label} onPress={k.onPress} style={[styles.kpi, i > 0 && styles.leftDivider]}>
              <View style={styles.between}>
                <Text style={styles.kpiLabel}>{k.label}</Text>
                <IconTile icon={k.icon} color={tones[k.tone][0]} background={tones[k.tone][1]} size={30} />
              </View>
              <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 6 }}>
                <Text style={styles.kpiValue}>{show(k.value)}</Text>
                <Text style={styles.small}>{k.note}</Text>
              </View>
            </Touch>
          ))}
        </View>
        <View style={styles.kpiFooter}>
          {([
            { label: 'new customers', value: s?.revenue.newCustomersToday, icon: 'users', tone: 'green', onPress: () => openPeople() },
            { label: 'approvals', value: pendingApprovals, icon: 'check-square', tone: pendingApprovals > 0 ? 'red' : 'amber', onPress: () => openPeople({ tab: pendingStaff === 0 && pendingWholesale > 0 ? 'Wholesale' : 'Staff' }) },
          ] as const).map((k, i) => (
            <Touch key={k.label} label={k.label} onPress={k.onPress} style={[styles.kpiSmall, i > 0 && styles.leftDivider]}>
              <IconTile icon={k.icon} color={tones[k.tone][0]} background={tones[k.tone][1]} size={28} />
              <Text style={styles.kpiSmallValue}>{show(k.value)}</Text>
              <Text style={[styles.small, { flexShrink: 1 }]} numberOfLines={1}>{k.label}</Text>
            </Touch>
          ))}
        </View>
      </Surface>
    </View>
  );

  const attention = alerts.length > 0 && (
    <View>
      <Heading title="Needs your attention" />
      <Surface style={{ overflow: 'hidden' }}>
        {alerts.map((a, i) => (
          <Touch key={a.key} onPress={a.onPress} style={[styles.row, i > 0 && styles.rowDivider]}>
            <IconTile icon={a.icon} color={RED} background={tones.red[1]} />
            <View style={{ flex: 1 }}>
              <Text style={styles.rowTitle}>{a.title}</Text>
              <Text style={styles.small}>{a.detail}</Text>
            </View>
            <Feather name="chevron-right" size={16} color={MUTED} />
          </Touch>
        ))}
      </Surface>
    </View>
  );

  const orders = (liveOrders?.length ?? 0) > 0 && (
    <View>
      <Heading title="Live orders" action="See all" onPress={() => openOrders()} />
      <Surface style={{ overflow: 'hidden' }}>
        {(liveOrders ?? []).map((order, i) => {
          const col = STATUS_COLORS[order.status] ?? STATUS_COLORS.received;
          return (
            <Touch key={order.id} onPress={() => openOrders()} style={[styles.row, i > 0 && styles.rowDivider]}>
              <IconTile icon="shopping-bag" color={BLUE} background={tones.blue[1]} />
              <View style={{ flex: 1 }}>
                <Text style={styles.rowTitle} numberOfLines={1}>{order.customerName ?? 'Customer'}</Text>
                <Text style={styles.small}>#{order.orderNumber ?? order.id.slice(0, 6).toUpperCase()} · {timeAgo(order.createdAt)}</Text>
              </View>
              <View style={[styles.chip, { backgroundColor: col.bg }]}>
                <Text style={[styles.chipText, { color: col.text }]}>{STATUS_LABEL[order.status] ?? order.status}</Text>
              </View>
            </Touch>
          );
        })}
      </Surface>
    </View>
  );

  const hourly = (
    <View>
      <Heading title="Today, hour by hour" />
      {insights ? (
        <HourlyChart
          hours={insights.hourly}
          lastWeek={insights.lastWeekHourly ?? []}
          totalCents={insights.totalRevenueCents}
          lastWeekCents={s?.revenue.lastWeekCents ?? 0}
          onOpenHour={hour => openOrders({ drillMode: 'hour', drillValue: String(hour) })}
        />
      ) : (
        <Surface style={styles.empty}><ActivityIndicator color={BLUE} /></Surface>
      )}
    </View>
  );

  const channels = s?.channels && (
    <View>
      <Heading title="Sales channels" />
      <View style={{ flexDirection: 'row', gap: 10 }}>
        {([
          { label: 'App', icon: 'smartphone', tone: 'blue', count: s.channels.appOrders.countToday, unit: 'orders', cents: s.channels.appOrders.revenueTodayCents, params: { tab: 'app', filterParam: 'all' } as Record<string, string> },
          { label: 'POS', icon: 'monitor', tone: 'green', count: s.channels.posTransactions.countToday, unit: 'transactions', cents: s.channels.posTransactions.revenueTodayCents, params: { tab: 'pos' } as Record<string, string> },
          { label: 'Wholesale', icon: 'package', tone: 'amber', count: s.channels.wholesaleOrders.activeCount, unit: 'active orders', cents: canViewWholesaleFinancials ? s.channels.wholesaleOrders.outstandingCents || undefined : undefined, params: { tab: 'wholesale' } as Record<string, string> },
        ] as const).map(c => (
          <Touch key={c.label} label={`${c.label} channel`} onPress={() => openOrders(c.params)} style={{ flex: 1 }}>
            <Surface style={{ padding: 12, flexGrow: 1 }}>
              <IconTile icon={c.icon} color={tones[c.tone][0]} background={tones[c.tone][1]} size={32} />
              <Text style={[styles.kpiLabel, { marginTop: 10 }]}>{c.label}</Text>
              <Text style={styles.channelCount}>{c.count}</Text>
              <Text style={styles.small} numberOfLines={1}>{c.unit}</Text>
              {c.cents != null && (
                <Text style={[styles.channelMoney, { color: tones[c.tone][0] }]} numberOfLines={1} adjustsFontSizeToFit>{fmtAUD(c.cents)}</Text>
              )}
            </Surface>
          </Touch>
        ))}
      </View>
    </View>
  );

  const customers = s && (
    <View>
      <Heading title="Customers today" />
      <Surface style={{ padding: 16 }}>
        <View style={[styles.between, styles.customerTop]}>
          <View>
            <Text style={styles.kpiLabel}>Average order value</Text>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <Text style={styles.aov}>{fmtAUD(s.revenue.aovTodayCents ?? 0)}</Text>
              <Delta pct={s.revenue.aovDeltaPct} />
            </View>
          </View>
          <Sparkline data={sparklinesData?.data?.aov ?? []} color={BLUE} width={84} height={32} />
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'flex-end', paddingTop: 14 }}>
          {[
            { label: 'New', value: s.revenue.newCustomersToday ?? 0 },
            { label: 'Returning', value: s.revenue.returningCustomersToday ?? 0 },
            { label: 'Sessions', value: insights?.totalSessions ?? 0 },
          ].map(c => (
            <View key={c.label} style={{ flex: 1 }}>
              <Text style={styles.kpiSmallValue}>{c.value}</Text>
              <Text style={styles.small}>{c.label}</Text>
            </View>
          ))}
          <Sparkline data={sparklinesData?.data?.sessions ?? []} color={NAVY} width={64} height={28} />
        </View>
      </Surface>
    </View>
  );

  const recent = (
    <View>
      <Heading title="Recent activity" />
      <Surface style={{ overflow: 'hidden' }}>
        {activity.length === 0 ? (
          <View style={styles.empty}><Text style={styles.small}>No recent activity</Text></View>
        ) : activity.slice(0, 8).map((ev: any, i: number) => (
          <View key={ev.id + i} style={[styles.row, i > 0 && styles.rowDivider]}>
            <IconTile icon={ev.icon as IconName} color={BLUE} background={tones.blue[1]} />
            <View style={{ flex: 1 }}>
              <Text style={styles.rowTitle} numberOfLines={1}>{ev.title}</Text>
              <Text style={styles.small} numberOfLines={1}>{ev.sub}</Text>
            </View>
            <Text style={styles.small}>{timeAgo(ev.at)}</Text>
          </View>
        ))}
      </Surface>
    </View>
  );

  const actions = (
    <View>
      <Heading title="Quick actions" />
      <Surface style={styles.actions}>
        {([
          { icon: 'shopping-bag', label: 'Orders', tone: 'green', onPress: () => openOrders() },
          { icon: 'box', label: 'Products', tone: 'blue', onPress: openProducts },
          { icon: 'bar-chart-2', label: 'Reports', tone: 'blue', onPress: () => open('/director-reports') },
          { icon: 'users', label: 'Staff', tone: 'amber', onPress: () => openPeople({ tab: 'Staff' }) },
          { icon: 'bell', label: 'Notify', tone: 'blue', onPress: () => open('/director-settings-notify') },
          { icon: 'briefcase', label: 'Wholesale', tone: 'amber', onPress: () => openCategory('wholesale') },
          { icon: 'clipboard', label: 'Tasks', tone: 'navy', onPress: () => openStaffHub('tasks') },
          { icon: 'settings', label: 'Settings', tone: 'navy', onPress: () => openCategory('system') },
        ] as const).map(a => (
          <Touch key={a.label} label={a.label} onPress={a.onPress} style={styles.action}>
            <IconTile icon={a.icon} color={tones[a.tone][0]} background={tones[a.tone][1]} size={46} />
            <Text style={styles.actionLabel}>{a.label}</Text>
          </Touch>
        ))}
      </Surface>
    </View>
  );

  const wastage = ((s?.wastage.costToday ?? 0) > 0 || (s?.wastage.costWeek ?? 0) > 0) && (
    <Touch label="This week's wastage" onPress={() => openStaffHub('wastage', true)} style={{ marginTop: 16 }}>
      <Surface style={styles.row}>
        <IconTile icon="trash-2" color={NAVY} background={tones.navy[1]} />
        <View style={{ flex: 1 }}>
          <Text style={styles.rowTitle}>This week’s wastage</Text>
          <Text style={styles.small}>{plural(s?.wastage.countWeek ?? 0, 'item')} logged · estimated cost</Text>
        </View>
        <Text style={styles.rowTitle}>{fmtAUD(s?.wastage.costWeek ?? 0)}</Text>
        <Feather name="chevron-right" size={16} color={MUTED} />
      </Surface>
    </Touch>
  );

  return (
    <ScrollView
      ref={scrollRef}
      style={{ flex: 1, backgroundColor: BG }}
      contentContainerStyle={{ paddingBottom: 40 }}
      showsVerticalScrollIndicator={false}
      refreshControl={<RefreshControl refreshing={false} onRefresh={onRefresh} tintColor={BLUE} />}
    >
      <View {...portalData({ portalDashboardContent: 'true' })} style={[styles.page, wide && { maxWidth: 1200 }]}>
        <View style={styles.header}>
          <View style={{ flex: 1 }}>
            <Text style={styles.date}>{dateLabel}</Text>
            <Text accessibilityRole="header" style={styles.greeting}>{greeting},{'\n'}{firstName}.</Text>
          </View>
          {isLoading && <ActivityIndicator color={BLUE} size="small" />}
          <Touch label="Open roster" onPress={() => openTimesheets('roster')} style={styles.roundButton}>
            <Feather name="calendar" size={19} color={BLUE} />
          </Touch>
          <Touch label="More options" onPress={() => router.navigate('/(director)/more' as any)} style={styles.roundButton}>
            <Feather name="more-horizontal" size={20} color={NAVY} />
          </Touch>
        </View>

        {isError && !s && (
          <Touch onPress={() => { refetch(); }} style={{ marginBottom: 14 }}>
            <Surface style={styles.row}>
              <IconTile icon="wifi-off" color={RED} background={tones.red[1]} />
              <Text style={[styles.rowTitle, { flex: 1 }]}>Couldn’t load today’s figures. Tap to retry.</Text>
            </Surface>
          </Touch>
        )}

        {wide ? (
          <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 24 }}>
            <View style={{ flex: 3, minWidth: 0 }}>{hero}{glance}{attention}{hourly}{recent}</View>
            <View style={{ flex: 2, minWidth: 0 }}>{orders}{channels}{customers}{actions}{wastage}</View>
          </View>
        ) : (
          <View>{hero}{glance}{attention}{orders}{hourly}{channels}{customers}{recent}{actions}{wastage}</View>
        )}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  page: { width: '100%', maxWidth: 720, alignSelf: 'center', paddingHorizontal: 16, paddingTop: 14 },
  header: { flexDirection: 'row', alignItems: 'flex-end', gap: 10, marginBottom: 18 },
  date: { fontSize: 13, fontWeight: '500', color: MUTED, marginBottom: 4 },
  greeting: { fontSize: 30, lineHeight: 34, fontWeight: '800', letterSpacing: -1.1, color: NAVY },
  roundButton: { width: 44, height: 44, borderRadius: 16, backgroundColor: CARD, alignItems: 'center', justifyContent: 'center' },

  hero: { backgroundColor: NAVY, borderRadius: 26, padding: 20, shadowColor: NAVY, shadowOpacity: 0.2, shadowRadius: 18, shadowOffset: { width: 0, height: 10 }, elevation: 5 },
  heroOverline: { fontSize: 10, fontWeight: '700', letterSpacing: 1.1, color: '#B9C9D9' },
  heroRow: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', gap: 12, marginTop: 8 },
  heroFigure: { fontSize: 36, fontWeight: '700', letterSpacing: -1.6, color: '#FFFFFF' },
  heroDelta: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 6 },
  heroNote: { fontSize: 11, color: '#C1D2E3' },
  heroSplit: { flexDirection: 'row', marginTop: 18, paddingTop: 14, borderTopWidth: 1, borderTopColor: 'rgba(255,255,255,0.15)' },
  heroCol: { flex: 1, minWidth: 0 },
  heroColDivider: { borderLeftWidth: 1, borderLeftColor: 'rgba(255,255,255,0.15)', paddingLeft: 14 },
  heroColRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: 8, marginTop: 4 },
  heroColFigure: { fontSize: 17, fontWeight: '600', letterSpacing: -0.5, color: '#FFFFFF' },

  between: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  leftDivider: { borderLeftWidth: 1, borderLeftColor: BORDER },
  kpi: { flex: 1, padding: 16, gap: 8 },
  kpiLabel: { fontSize: 12, fontWeight: '600', color: MUTED },
  kpiValue: { fontSize: 32, fontWeight: '700', letterSpacing: -1.4, color: NAVY },
  kpiFooter: { flexDirection: 'row', borderTopWidth: 1, borderTopColor: BORDER, backgroundColor: '#FBFCFD' },
  kpiSmall: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 14, paddingVertical: 12 },
  kpiSmallValue: { fontSize: 18, fontWeight: '700', letterSpacing: -0.4, color: NAVY },
  small: { fontSize: 12, color: MUTED },

  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 14, paddingVertical: 13 },
  rowDivider: { borderTopWidth: 1, borderTopColor: BORDER },
  rowTitle: { fontSize: 14, fontWeight: '600', color: TEXT },
  chip: { borderRadius: 99, paddingHorizontal: 9, paddingVertical: 4 },
  chipText: { fontSize: 11, fontWeight: '700' },
  channelCount: { fontSize: 24, fontWeight: '700', letterSpacing: -0.8, color: TEXT, marginTop: 2 },
  channelMoney: { fontSize: 13, fontWeight: '700', marginTop: 8 },
  customerTop: { paddingBottom: 14, borderBottomWidth: 1, borderBottomColor: BORDER },
  aov: { fontSize: 26, fontWeight: '700', letterSpacing: -1, color: NAVY, marginTop: 4 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', paddingVertical: 10 },
  action: { width: '25%', alignItems: 'center', gap: 7, paddingVertical: 8 },
  actionLabel: { fontSize: 11, fontWeight: '600', color: TEXT },
  empty: { alignItems: 'center', paddingVertical: 28 },
});

// ── Role-aware wrapper ─────────────────────────────────────────────────────────
function DirectorHomeInner() {
  return (
    <DirectorTabScreen title="Dashboard" hideHeader>
      <DirectorDashboardInner />
    </DirectorTabScreen>
  );
}

export default function DirectorHome() {
  const { user } = useAuth();
  const role = user?.role;
  useFocusStatusBar('dark-content');
  if (role === 'staff' || role === 'manager') {
    return <StaffDashboard />;
  }
  return <DirectorHomeInner />;
}
