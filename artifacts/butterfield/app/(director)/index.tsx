import { Feather } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { router } from '@/lib/directorRouter';
import React, { useRef } from 'react';
import { useScrollToTopCompat as useScrollToTop } from '@/hooks/useScrollToTopCompat';
import {
  ActivityIndicator, Alert, Pressable, RefreshControl,
  ScrollView, StyleSheet, Text, View,
} from 'react-native';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { useAuth } from '@/context/AuthContext';
import { DirectorTabScreen } from '@/components/DirectorTabScreen';
import { api } from '@/lib/api';
import { useRefreshControl } from '@/hooks/useRefreshControl';
import { StaffDashboard } from './_staff-dashboard';
import { fmtAUD, timeAgo } from '@/components/director/dashboardHelpers';
import {
  AdminCard,
  AdminSectionHeading,
  AdminStatusBadge,
  AovCustomerRow,
  HourlyInsightsChart,
} from '@/components/director';
import { isWholesaleOrderPaid } from '@/lib/orderStatus';
import {
  ADMIN_COLORS,
  ADMIN_RADII,
  ADMIN_SPACING,
  ADMIN_TYPOGRAPHY,
  BG,
  BLUE,
  GREEN,
  PURPLE,
  RED,
} from '@/components/director/directorColors';
import { useFocusStatusBar } from '@/hooks/useScrollStatusBar';

// ── Director / Master Executive Home Overview ─────────────────────────────────
function DirectorDashboardInner({ onScroll }: { onScroll?: (e: any) => void }) {
  const { user } = useAuth();
  const greeting = (() => {
    const h = new Date().getHours();
    return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening';
  })();
  const firstName = user?.name?.split(' ')[0] ?? 'Director';

  const { data, isLoading, refetch } = useQuery({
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
        .filter((o) => {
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
  const pendingApprovals = pendingStaff + pendingWholesale;
  const highIssues = s?.issues.high ?? 0;
  const wastageWeek = s?.wastage.costWeek ?? 0;
  const hasAlerts = pendingApprovals > 0 || highIssues > 0 || wastageWeek > 0;

  const scrollRef = useRef(null);
  useScrollToTop(scrollRef);
  const { refreshing, onRefresh } = useRefreshControl(refetch, refetchActivity, refetchInsights, refetchSparklines);

  return (
    <ScrollView
      ref={scrollRef}
      style={{ flex: 1, backgroundColor: BG }}
      contentContainerStyle={{ paddingBottom: 120 }}
      showsVerticalScrollIndicator={false}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={BLUE} />}
      onScroll={onScroll}
      scrollEventThrottle={16}
    >
      <View style={styles.dashboardContent}>

        {/* ── Greeting bar ─────────────────────────────────────────────── */}
        <View style={styles.greetingBar}>
          <Text style={styles.greetingText}>{greeting}, {firstName}</Text>
          {isLoading ? <ActivityIndicator color={BLUE} size="small" /> : null}
        </View>

        {/* ── Business Overview KPI Grid (4 compact cards) ─────────────── */}
        <View style={styles.kpi4Grid}>
          <OverviewMetricCard
            label="Today's Sales"
            value={fmtAUD(s?.revenue.today ?? 0)}
            icon="dollar-sign"
            accent={BLUE}
            deltaPct={s?.revenue.todayDeltaPct}
            onPress={() => {
              Haptics.selectionAsync();
              router.push({ pathname: '/(director)/orders', params: { drillMode: 'today' } } as any);
            }}
          />
          <OverviewMetricCard
            label="Active Orders"
            value={String(s?.orders.active ?? 0)}
            icon="shopping-bag"
            accent={GREEN}
            badge={(s?.orders.active ?? 0) > 0 ? { label: 'Live', tone: 'brand' } : undefined}
            onPress={() => {
              Haptics.selectionAsync();
              router.push({ pathname: '/(director)/orders', params: { tab: 'app', filterParam: 'active' } } as any);
            }}
          />
          <OverviewMetricCard
            label="Staff Working"
            value={String(s?.staff.clockedIn ?? 0)}
            icon="clock"
            accent={PURPLE}
            badge={(s?.staff.clockedIn ?? 0) > 0 ? { label: 'On shift', tone: 'success' } : undefined}
            onPress={() => {
              Haptics.selectionAsync();
              router.push('/director-staff-hours' as any);
            }}
          />
          <OverviewMetricCard
            label="Pending Approvals"
            value={String(pendingApprovals)}
            icon="user-check"
            accent={pendingApprovals > 0 ? RED : ADMIN_COLORS.inkMuted}
            badge={pendingApprovals > 0 ? { label: 'Action needed', tone: 'danger' } : { label: 'Clear', tone: 'neutral' }}
            onPress={() => {
              Haptics.selectionAsync();
              router.push({
                pathname: '/(director)/users',
                params: { tab: pendingWholesale > 0 && pendingStaff === 0 ? 'Wholesale' : 'Staff' },
              } as any);
            }}
          />
        </View>

        {/* ── Pending Approvals & Important Alerts ─────────────────────── */}
        {hasAlerts && (
          <View>
            <AdminSectionHeading
              title="Alerts & Approvals"
              icon="alert-circle"
              count={pendingApprovals + highIssues}
            />
            <AdminCard padded={false} style={styles.alertCard}>
              {pendingStaff > 0 && (
                <AlertActionRow
                  icon="user-check"
                  tone="danger"
                  title={`${pendingStaff} staff account${pendingStaff !== 1 ? 's' : ''} awaiting approval`}
                  actionLabel="Review"
                  onPress={() => router.push({ pathname: '/(director)/users', params: { tab: 'Staff' } } as any)}
                />
              )}
              {pendingWholesale > 0 && (
                <AlertActionRow
                  icon="briefcase"
                  tone="warning"
                  title={`${pendingWholesale} wholesale application${pendingWholesale !== 1 ? 's' : ''} pending`}
                  actionLabel="Review"
                  onPress={() => router.push({ pathname: '/(director)/users', params: { tab: 'Wholesale' } } as any)}
                  bordered={pendingStaff > 0}
                />
              )}
              {highIssues > 0 && (
                <AlertActionRow
                  icon="alert-triangle"
                  tone="danger"
                  title={`${highIssues} high-priority staff issue${highIssues !== 1 ? 's' : ''} open`}
                  actionLabel="View"
                  bordered={pendingApprovals > 0}
                  onPress={() => Alert.alert(
                    `${highIssues} High-Priority Issue${highIssues !== 1 ? 's' : ''}`,
                    'Staff-submitted issues are managed through Staff Hub.',
                    [
                      { text: 'Open Staff Hub', onPress: () => router.push('/director-staffhub' as any) },
                      { text: 'Dismiss', style: 'cancel' },
                    ],
                  )}
                />
              )}
              {wastageWeek > 0 && (
                <AlertActionRow
                  icon="trash-2"
                  tone="purple"
                  title={`Weekly wastage: ${fmtAUD(wastageWeek)} (${s?.wastage.countWeek ?? 0} item${(s?.wastage.countWeek ?? 0) !== 1 ? 's' : ''})`}
                  actionLabel="Inspect"
                  bordered={pendingApprovals > 0 || highIssues > 0}
                  onPress={() => router.push({ pathname: '/(director)/staffhub', params: { tab: 'wastage' } } as any)}
                />
              )}
            </AdminCard>
          </View>
        )}

        {/* ── Sales Performance ────────────────────────────────────────── */}
        <View style={styles.sectionGroup}>
          <AdminSectionHeading
            title="Sales Performance"
            icon="trending-up"
            actionLabel="Reports"
            onAction={() => {
              Haptics.selectionAsync();
              router.push('/director-reports' as any);
            }}
          />

          {/* Revenue Period Strip */}
          <AdminCard padded={false} style={styles.revCard}>
            {([
              { label: 'Today', value: fmtAUD(s?.revenue.today ?? 0), delta: s?.revenue.todayDeltaPct, drillMode: 'today' },
              { label: 'Week',  value: fmtAUD(s?.revenue.week  ?? 0), delta: s?.revenue.weekDeltaPct,  drillMode: 'week'  },
              { label: 'Month', value: fmtAUD(s?.revenue.month ?? 0), delta: s?.revenue.monthDeltaPct, drillMode: 'month' },
            ] as const).map((r, i) => (
              <React.Fragment key={r.label}>
                {i > 0 && <View style={styles.revDivider} />}
                <Pressable
                  style={({ pressed }) => [styles.revCol, pressed && { opacity: 0.72 }]}
                  onPress={() => {
                    Haptics.selectionAsync();
                    router.push({ pathname: '/(director)/orders', params: { drillMode: r.drillMode } } as any);
                  }}
                >
                  <Text style={styles.revColLabel}>{r.label.toUpperCase()}</Text>
                  <Text style={styles.revColAmt}>{r.value}</Text>
                  {r.delta != null ? (
                    <View style={styles.deltaRow}>
                      <Feather
                        name={r.delta >= 0 ? 'arrow-up-right' : 'arrow-down-right'}
                        size={12}
                        color={r.delta >= 0 ? ADMIN_COLORS.successText : ADMIN_COLORS.dangerText}
                      />
                      <Text style={[styles.revDelta, { color: r.delta >= 0 ? ADMIN_COLORS.successText : ADMIN_COLORS.dangerText }]}>
                        {Math.abs(Math.round(r.delta))}%
                      </Text>
                    </View>
                  ) : null}
                </Pressable>
              </React.Fragment>
            ))}
          </AdminCard>

          {/* Channel Breakdown Strip */}
          {s?.channels && (
            <View style={styles.channelRow}>
              <Pressable
                onPress={() => {
                  Haptics.selectionAsync();
                  router.push({ pathname: '/(director)/orders', params: { tab: 'app', filterParam: 'all' } } as any);
                }}
                style={({ pressed }) => [styles.channelCard, pressed && { opacity: 0.8 }]}
              >
                <View style={styles.channelHeader}>
                  <Feather name="smartphone" size={13} color={BLUE} />
                  <Text style={styles.channelLabel}>APP</Text>
                </View>
                <Text style={styles.channelValue}>{s.channels.appOrders.countToday}</Text>
                <Text style={styles.channelSub}>
                  {fmtAUD(s.channels.appOrders.revenueTodayCents)}
                </Text>
              </Pressable>

              <Pressable
                onPress={() => {
                  Haptics.selectionAsync();
                  router.push({ pathname: '/(director)/orders', params: { tab: 'pos' } } as any);
                }}
                style={({ pressed }) => [styles.channelCard, pressed && { opacity: 0.8 }]}
              >
                <View style={styles.channelHeader}>
                  <Feather name="monitor" size={13} color={PURPLE} />
                  <Text style={styles.channelLabel}>POS</Text>
                </View>
                <Text style={styles.channelValue}>{s.channels.posTransactions.countToday}</Text>
                <Text style={[styles.channelSub, { color: PURPLE }]}>
                  {fmtAUD(s.channels.posTransactions.revenueTodayCents)}
                </Text>
              </Pressable>

              <Pressable
                onPress={() => {
                  Haptics.selectionAsync();
                  router.push({ pathname: '/(director)/orders', params: { tab: 'wholesale' } } as any);
                }}
                style={({ pressed }) => [styles.channelCard, pressed && { opacity: 0.8 }]}
              >
                <View style={styles.channelHeader}>
                  <Feather name="package" size={13} color={GREEN} />
                  <Text style={styles.channelLabel}>WHOLESALE</Text>
                </View>
                <Text style={styles.channelValue}>{s.channels.wholesaleOrders.activeCount}</Text>
                <Text style={[styles.channelSub, { color: ADMIN_COLORS.successText }]}>
                  {s.channels.wholesaleOrders.outstandingCents > 0
                    ? fmtAUD(s.channels.wholesaleOrders.outstandingCents)
                    : 'Active'}
                </Text>
              </Pressable>
            </View>
          )}

          {/* Hourly Revenue Chart */}
          {insights ? (
            <HourlyInsightsChart
              hours={insights.hourly}
              lastWeekHourly={insights.lastWeekHourly ?? []}
              totalRevenueCents={insights.totalRevenueCents}
              lastWeekRevCents={s?.revenue.lastWeekCents ?? 0}
            />
          ) : (
            <AdminCard style={styles.emptyCard}>
              <ActivityIndicator color={BLUE} />
            </AdminCard>
          )}

          {/* AOV & Customer Split */}
          {s && (
            <AovCustomerRow
              aovCents={s.revenue.aovTodayCents ?? 0}
              aovDelta={s.revenue.aovDeltaPct}
              newCust={s.revenue.newCustomersToday ?? 0}
              returningCust={s.revenue.returningCustomersToday ?? 0}
              totalSessions={insights?.totalSessions ?? 0}
              aovSparkline={sparklinesData?.data?.aov}
              sessionsSparkline={sparklinesData?.data?.sessions}
            />
          )}
        </View>

        {/* ── Live Orders Strip ────────────────────────────────────────── */}
        {(liveOrders?.length ?? 0) > 0 && (
          <View>
            <AdminSectionHeading
              title="Live Orders"
              icon="activity"
              count={liveOrders?.length}
              actionLabel="View Orders"
              onAction={() => {
                Haptics.selectionAsync();
                router.navigate('/(director)/orders' as any);
              }}
            />
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.liveOrdersScroll}
            >
              {(liveOrders ?? []).map((order) => {
                const orderRef = `#${order.orderNumber ?? order.id.slice(0, 6).toUpperCase()}`;
                const customerLabel = order.customerName ?? 'Customer';
                return (
                  <Pressable
                    key={order.id}
                    onPress={() => {
                      Haptics.selectionAsync();
                      router.navigate('/(director)/orders' as any);
                    }}
                    style={({ pressed }) => [styles.liveOrderCard, pressed && { opacity: 0.82 }]}
                  >
                    <View style={styles.liveOrderTop}>
                      <Text style={styles.liveOrderId}>{orderRef}</Text>
                      <Text style={styles.liveOrderTime}>{timeAgo(order.createdAt)}</Text>
                    </View>
                    <Text style={styles.liveOrderName} numberOfLines={1}>{customerLabel}</Text>
                    <AdminStatusBadge status={order.status} domain="order" size="sm" showDot />
                  </Pressable>
                );
              })}
            </ScrollView>
          </View>
        )}

        {/* ── Recent Activity ──────────────────────────────────────────── */}
        <View>
          <AdminSectionHeading title="Live Activity" icon="zap" />
          {activity.length === 0 ? (
            <AdminCard style={styles.emptyCard}>
              <Feather name="activity" size={24} color={ADMIN_COLORS.inkFaint} />
              <Text style={styles.emptyText}>No recent activity</Text>
            </AdminCard>
          ) : (
            <AdminCard padded={false}>
              {activity.slice(0, 8).map((ev: any, i: number) => (
                <View key={ev.id + i} style={[styles.activityRow, i > 0 && styles.activityRowBorder]}>
                  <View style={styles.activityCircle}>
                    <Feather name={ev.icon as any} size={15} color={BLUE} />
                  </View>
                  <View style={{ flex: 1, minWidth: 0, gap: 1 }}>
                    <Text style={styles.activityTitle} numberOfLines={1}>{ev.title}</Text>
                    <Text style={styles.activitySub} numberOfLines={1}>{ev.sub}</Text>
                  </View>
                  <Text style={styles.activityTime}>{timeAgo(ev.at)}</Text>
                </View>
              ))}
            </AdminCard>
          )}
        </View>

        {/* ── Quick Workspace Navigation ───────────────────────────────── */}
        <View>
          <AdminSectionHeading title="Workspaces" variant="overline" />
          <View style={styles.quickGrid}>
            {[
              { icon: 'shopping-bag', label: 'Orders',    onPress: () => router.navigate('/(director)/orders' as any) },
              { icon: 'package',      label: 'Products',  onPress: () => router.navigate('/(director)/products' as any) },
              { icon: 'users',        label: 'People',    onPress: () => router.navigate('/(director)/users' as any) },
              { icon: 'clock',        label: 'Workforce', onPress: () => router.push({ pathname: '/director-more-category', params: { category: 'workforce' } } as any) },
              { icon: 'file-text',    label: 'Finance',   onPress: () => router.push({ pathname: '/director-more-category', params: { category: 'finance' } } as any) },
              { icon: 'bar-chart-2',  label: 'Reports',   onPress: () => router.push('/director-reports' as any) },
              { icon: 'bell',         label: 'Marketing', onPress: () => router.push({ pathname: '/director-more-category', params: { category: 'marketing' } } as any) },
              { icon: 'settings',     label: 'Settings',  onPress: () => router.push({ pathname: '/director-more-category', params: { category: 'settings' } } as any) },
            ].map((item) => (
              <Pressable
                key={item.label}
                onPress={() => { Haptics.selectionAsync(); item.onPress(); }}
                style={({ pressed }) => [styles.quickChip, pressed && { opacity: 0.78 }]}
              >
                <Feather name={item.icon as any} size={14} color={BLUE} />
                <Text style={styles.quickChipLabel}>{item.label}</Text>
              </Pressable>
            ))}
          </View>
        </View>

      </View>
    </ScrollView>
  );
}

// ── Sub-components ────────────────────────────────────────────────────────────
function OverviewMetricCard({
  label,
  value,
  icon,
  accent,
  deltaPct,
  badge,
  onPress,
}: {
  label: string;
  value: string;
  icon: React.ComponentProps<typeof Feather>['name'];
  accent: string;
  deltaPct?: number | null;
  badge?: { label: string; tone: 'neutral' | 'brand' | 'info' | 'success' | 'warning' | 'danger' | 'purple' };
  onPress?: () => void;
}) {
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [styles.kpiCard, pressed && { opacity: 0.85 }]}
    >
      <View style={styles.kpiTop}>
        <View style={[styles.kpiIconWrap, { backgroundColor: `${accent}14` }]}>
          <Feather name={icon} size={14} color={accent} />
        </View>
        {badge ? (
          <AdminStatusBadge label={badge.label} tone={badge.tone} size="sm" />
        ) : deltaPct != null ? (
          <View style={styles.deltaRow}>
            <Feather
              name={deltaPct >= 0 ? 'arrow-up-right' : 'arrow-down-right'}
              size={12}
              color={deltaPct >= 0 ? ADMIN_COLORS.successText : ADMIN_COLORS.dangerText}
            />
            <Text style={[styles.revDelta, { color: deltaPct >= 0 ? ADMIN_COLORS.successText : ADMIN_COLORS.dangerText }]}>
              {Math.abs(Math.round(deltaPct))}%
            </Text>
          </View>
        ) : null}
      </View>
      <Text style={styles.kpiValue} numberOfLines={1}>{value}</Text>
      <Text style={styles.kpiLabel} numberOfLines={1}>{label}</Text>
    </Pressable>
  );
}

function AlertActionRow({
  icon,
  tone,
  title,
  actionLabel,
  bordered = false,
  onPress,
}: {
  icon: React.ComponentProps<typeof Feather>['name'];
  tone: 'danger' | 'warning' | 'purple';
  title: string;
  actionLabel: string;
  bordered?: boolean;
  onPress: () => void;
}) {
  const iconColor =
    tone === 'danger' ? ADMIN_COLORS.dangerText
      : tone === 'warning' ? ADMIN_COLORS.warningText
        : ADMIN_COLORS.purpleText;
  const iconBg =
    tone === 'danger' ? ADMIN_COLORS.dangerBg
      : tone === 'warning' ? ADMIN_COLORS.warningBg
        : ADMIN_COLORS.purpleBg;

  return (
    <Pressable
      onPress={() => { Haptics.selectionAsync(); onPress(); }}
      style={({ pressed }) => [
        styles.alertRow,
        bordered && styles.alertRowBorder,
        pressed && { backgroundColor: ADMIN_COLORS.surfaceSubtle },
      ]}
    >
      <View style={[styles.alertIcon, { backgroundColor: iconBg }]}>
        <Feather name={icon} size={14} color={iconColor} />
      </View>
      <Text style={styles.alertRowText} numberOfLines={2}>{title}</Text>
      <View style={styles.alertAction}>
        <Text style={styles.alertActionText}>{actionLabel}</Text>
        <Feather name="chevron-right" size={14} color={BLUE} />
      </View>
    </Pressable>
  );
}

// ── Styles ────────────────────────────────────────────────────────────────────
const styles = StyleSheet.create({
  dashboardContent: {
    paddingHorizontal: ADMIN_SPACING.lg,
    paddingTop: ADMIN_SPACING.md,
    gap: ADMIN_SPACING.xl,
  },
  greetingBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: ADMIN_SPACING.sm,
  },
  greetingText: {
    ...ADMIN_TYPOGRAPHY.sectionTitle,
    fontSize: 18,
    color: ADMIN_COLORS.navy,
  },
  sectionGroup: {
    gap: ADMIN_SPACING.md,
  },

  // Compact 4-tile KPI grid
  kpi4Grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: ADMIN_SPACING.sm + 2,
  },
  kpiCard: {
    width: '48%',
    flexGrow: 1,
    backgroundColor: ADMIN_COLORS.surface,
    borderRadius: ADMIN_RADII.lg,
    padding: ADMIN_SPACING.md + 2,
    borderWidth: 1,
    borderColor: ADMIN_COLORS.border,
    gap: 6,
  },
  kpiTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: ADMIN_SPACING.xs,
    marginBottom: 2,
  },
  kpiIconWrap: {
    width: 28,
    height: 28,
    borderRadius: ADMIN_RADII.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  kpiValue: {
    fontSize: 22,
    lineHeight: 26,
    fontWeight: '700',
    letterSpacing: -0.4,
    color: ADMIN_COLORS.ink,
  },
  kpiLabel: {
    ...ADMIN_TYPOGRAPHY.kpiLabel,
  },

  // Alerts & Approvals card
  alertCard: {
    borderColor: ADMIN_COLORS.border,
  },
  alertRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: ADMIN_SPACING.md,
    paddingHorizontal: ADMIN_SPACING.lg,
    paddingVertical: 12,
  },
  alertRowBorder: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: ADMIN_COLORS.borderSubtle,
  },
  alertIcon: {
    width: 30,
    height: 30,
    borderRadius: ADMIN_RADII.sm,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  alertRowText: {
    flex: 1,
    fontSize: 13,
    fontWeight: '500',
    color: ADMIN_COLORS.ink,
    lineHeight: 18,
  },
  alertAction: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
  },
  alertActionText: {
    fontSize: 13,
    fontWeight: '600',
    color: BLUE,
  },

  // Revenue strip
  revCard: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 14,
  },
  revCol: {
    flex: 1,
    alignItems: 'center',
    paddingHorizontal: 4,
    gap: 2,
  },
  revColLabel: {
    fontSize: 10,
    fontWeight: '700',
    color: ADMIN_COLORS.inkMuted,
    letterSpacing: 0.9,
  },
  revColAmt: {
    fontSize: 18,
    fontWeight: '700',
    color: ADMIN_COLORS.ink,
    letterSpacing: -0.3,
  },
  deltaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
  },
  revDelta: {
    fontSize: 11,
    fontWeight: '700',
  },
  revDivider: {
    width: StyleSheet.hairlineWidth,
    height: 40,
    backgroundColor: ADMIN_COLORS.border,
  },

  // Channel cards
  channelRow: {
    flexDirection: 'row',
    gap: ADMIN_SPACING.sm + 2,
  },
  channelCard: {
    flex: 1,
    backgroundColor: ADMIN_COLORS.surface,
    borderRadius: ADMIN_RADII.md,
    borderWidth: 1,
    borderColor: ADMIN_COLORS.border,
    padding: ADMIN_SPACING.md,
    gap: 4,
  },
  channelHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  channelLabel: {
    fontSize: 10,
    fontWeight: '700',
    color: ADMIN_COLORS.inkMuted,
    letterSpacing: 0.6,
  },
  channelValue: {
    fontSize: 19,
    fontWeight: '700',
    color: ADMIN_COLORS.ink,
  },
  channelSub: {
    fontSize: 12,
    fontWeight: '600',
    color: BLUE,
  },

  // Live Orders strip
  liveOrdersScroll: {
    gap: ADMIN_SPACING.sm + 2,
    paddingRight: ADMIN_SPACING.lg,
  },
  liveOrderCard: {
    backgroundColor: ADMIN_COLORS.surface,
    borderRadius: ADMIN_RADII.md,
    padding: ADMIN_SPACING.md,
    borderWidth: 1,
    borderColor: ADMIN_COLORS.border,
    minWidth: 152,
    gap: 6,
  },
  liveOrderTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
  },
  liveOrderId:   { fontSize: 13, fontWeight: '700', color: ADMIN_COLORS.ink },
  liveOrderTime: { fontSize: 11, color: ADMIN_COLORS.inkMuted, fontWeight: '500' },
  liveOrderName: { fontSize: 14, fontWeight: '500', color: ADMIN_COLORS.ink },

  // Activity feed
  activityRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: ADMIN_SPACING.md,
    paddingHorizontal: ADMIN_SPACING.lg,
    paddingVertical: 12,
  },
  activityRowBorder: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: ADMIN_COLORS.borderSubtle,
  },
  activityCircle: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: ADMIN_COLORS.brandSoft,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  activityTitle: { fontSize: 14, fontWeight: '600', color: ADMIN_COLORS.ink },
  activitySub:   { fontSize: 12, color: ADMIN_COLORS.inkMuted },
  activityTime:  { fontSize: 12, color: ADMIN_COLORS.inkMuted, flexShrink: 0 },

  // Quick workspace chips
  quickGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: ADMIN_SPACING.sm,
  },
  quickChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderRadius: ADMIN_RADII.md,
    backgroundColor: ADMIN_COLORS.surface,
    borderWidth: 1,
    borderColor: ADMIN_COLORS.border,
  },
  quickChipLabel: {
    fontSize: 13,
    fontWeight: '600',
    color: ADMIN_COLORS.ink,
  },

  emptyCard: {
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 24,
  },
  emptyText: {
    fontSize: 13,
    color: ADMIN_COLORS.inkMuted,
  },
});

// ── Role-aware wrapper ─────────────────────────────────────────────────────────
function DirectorHomeInner() {
  const dateLabel = new Date().toLocaleDateString([], {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  });
  return (
    <DirectorTabScreen title="Home" subtitle={dateLabel}>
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
