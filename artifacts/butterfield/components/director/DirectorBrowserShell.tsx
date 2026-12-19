import { Feather } from '@expo/vector-icons';
import { Link, router, useSegments } from 'expo-router';
import React, { useMemo, useState, useSyncExternalStore, useCallback } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { ActivityIndicator, Platform, Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { useAuth } from '@/context/AuthContext';
import { buildCategories } from '@/app/(director)/_moreCategories';
import { directorHref } from '@/lib/directorRouter';
import { resetDirectorFilterStore } from '@/lib/directorFilterStore';
import { BG, BLUE, BORDER, CARD, MUTED, NAVY, RED, TEXT } from '@/constants/directorColors';

type CoreItem = { label: string; href: string; icon: keyof typeof Feather.glyphMap; match: string[] };

const CORE: CoreItem[] = [
  { label: 'Dashboard',   href: '/(director)',             icon: 'home',        match: ['(director)', ''] },
  { label: 'Orders',      href: '/(director)/orders',      icon: 'shopping-bag', match: ['(director)', 'orders'] },
  { label: 'People',      href: '/(director)/users',       icon: 'users',       match: ['(director)', 'users'] },
  { label: 'Products',    href: '/(director)/products',    icon: 'package',     match: ['(director)', 'products'] },
  { label: 'Reports',     href: '/director-reports',       icon: 'bar-chart-2', match: ['director-reports'] },
  { label: 'Timesheets',  href: '/(director)/timesheets',  icon: 'clock',       match: ['(director)', 'timesheets'] },
  { label: 'Roster',      href: '/director-roster',        icon: 'calendar',    match: ['director-roster'] },
  { label: 'Staff Hub',   href: '/director-staffhub',      icon: 'briefcase',   match: ['director-staffhub'] },
  { label: 'Schedule',    href: '/(director)/schedule',    icon: 'list',        match: ['(director)', 'schedule'] },
  { label: 'Profile',     href: '/(director)/profile',     icon: 'user',        match: ['(director)', 'profile'] },
  { label: 'Tables & QR', href: '/director-store-locations', icon: 'grid',     match: ['director-store-locations'] },
  { label: 'Directors',   href: '/(director)/settings-directors', icon: 'award', match: ['(director)', 'settings-directors'] },
  { label: 'Managers & permissions', href: '/director-settings-managers', icon: 'shield', match: ['director-settings-managers'] },
  { label: 'Staff shift confirmations', href: '/director-staff-roster', icon: 'check-square', match: ['director-staff-roster'] },
  { label: 'Vault',       href: '/director-vault',         icon: 'lock',        match: ['director-vault'] },
  { label: 'More',        href: '/(director)/more',        icon: 'more-horizontal', match: ['(director)', 'more'] },
];

function isShellRoute(segments: string[]): boolean {
  const first = segments[0] ?? '';
  return first === '(director)' || first.startsWith('director-') || ['notification-prefs', 'notifications', 'edit-details'].includes(first);
}

function isActive(item: CoreItem, segments: string[]): boolean {
  if (segments[0] === directorHref(item.href).split('?')[0].slice(1)) return true;
  if (item.match.length === 1) return segments[0] === item.match[0] || (segments[0] ?? '').startsWith(item.match[0] + '-recipe');
  return segments[0] === item.match[0] && (segments[1] ?? '') === item.match[1];
}

/**
 * Web-only laptop chrome for director / master accounts. On native (or for any
 * other role / route) it renders children untouched.
 */
export function DirectorBrowserShell({ children }: { children: React.ReactNode }) {
  const segments = useSegments() as string[];
  const { user } = useAuth();
  const isWeb = Platform.OS === 'web';
  const isDirector = user?.role === 'director' || user?.role === 'master';
  if (!isWeb || !isDirector || !isShellRoute(segments)) return <>{children}</>;
  return <Shell segments={segments}>{children}</Shell>;
}

function Shell({ children, segments }: { children: React.ReactNode; segments: string[] }) {
  const { user, logout } = useAuth();
  const { width } = useWindowDimensions();
  const isCompactViewport = width > 0 && width < 900;
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  const [logoutError, setLogoutError] = useState<string | null>(null);
  const categories = useMemo(() => buildCategories(() => true, true), []);
  const qc = useQueryClient();
  const subscribe = useCallback((onChange: () => void) => qc.getQueryCache().subscribe(onChange), [qc]);
  const getErrors = useCallback(() => qc.getQueryCache().getAll()
    .filter(q => q.getObserversCount() > 0 && q.state.status === 'error')
    .map(q => q.state.error instanceof Error ? q.state.error.message : 'Data could not be loaded.')
    .filter((message, index, all) => all.indexOf(message) === index).join('\n'), [qc]);
  const errors = useSyncExternalStore(subscribe, getErrors, () => '');

  const onLogout = async () => {
    setLoggingOut(true);
    setLogoutError(null);
    try {
      resetDirectorFilterStore();
      await logout();
      router.replace('/director' as any);
    } catch {
      setLogoutError('Sign out failed. Try again.');
    } finally {
      setLoggingOut(false);
    }
  };

  const renderSidebarContent = () => (
    <View style={[s.side, isCompactViewport && s.sideDrawer]} accessibilityRole={'navigation' as any} aria-label="Director navigation">
      <View style={s.brand}>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          <View>
            <Text style={s.brandName}>Butterfield</Text>
            <Text style={s.brandSub}>{user?.role === 'master' ? 'MASTER PORTAL' : 'DIRECTOR PORTAL'}</Text>
          </View>
          {isCompactViewport ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Close navigation"
              onPress={() => setDrawerOpen(false)}
              style={s.iconBtn}
            >
              <Feather name="x" size={20} color={NAVY} />
            </Pressable>
          ) : null}
        </View>
      </View>
      <ScrollView style={{ flex: 1 }} contentContainerStyle={{ paddingBottom: 16 }}>
        <Text style={s.groupLabel}>Main</Text>
        {CORE.map(item => {
          const active = isActive(item, segments);
          return (
            <Link
              key={item.href}
              href={directorHref(item.href) as any}
              onPress={isCompactViewport ? () => setDrawerOpen(false) : undefined}
              style={[s.row, isCompactViewport && s.rowTouch, active && s.rowActive]}
              aria-current={active ? 'page' : undefined}
            >
              <Feather name={item.icon} size={15} color={active ? BLUE : MUTED} />
              <Text style={[s.rowText, active && s.rowTextActive]}>  {item.label}</Text>
            </Link>
          );
        })}
        {categories.map(cat => (
          <View key={cat.key}>
            <Text style={s.groupLabel}>{cat.label}</Text>
            {cat.groups.flatMap(g => g.items).filter(i => !i.soon && i.href).map(item => (
              <Link
                key={cat.key + item.label}
                href={item.href!}
                onPress={isCompactViewport ? () => setDrawerOpen(false) : undefined}
                accessibilityRole="link"
                accessibilityLabel={item.label}
                style={[s.row, isCompactViewport && s.rowTouch]}
              >
                <Feather name={item.icon as any} size={15} color={MUTED} />
                <Text style={s.rowText} numberOfLines={1}>  {item.label}</Text>
              </Link>
            ))}
          </View>
        ))}
      </ScrollView>
      <View style={s.foot}>
        <Text style={s.userName} numberOfLines={1}>{user?.name}</Text>
        <Text style={s.userEmail} numberOfLines={1}>{user?.email}</Text>
        {logoutError ? <Text style={s.err}>{logoutError}</Text> : null}
        <Pressable accessibilityRole="button" onPress={onLogout} disabled={loggingOut} style={s.logout}>
          {loggingOut ? <ActivityIndicator size="small" color={RED} /> : <Feather name="log-out" size={14} color={RED} />}
          <Text style={s.logoutText}>{loggingOut ? 'Signing out' : 'Sign out'}</Text>
        </Pressable>
      </View>
    </View>
  );

  return (
    <View style={[s.root, isCompactViewport && s.rootCompact]}>
      {!isCompactViewport ? renderSidebarContent() : null}
      {isCompactViewport ? (
        <View style={s.compactHeader}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Open navigation"
            onPress={() => setDrawerOpen(true)}
            style={s.iconBtn}
          >
            <Feather name="menu" size={20} color={NAVY} />
          </Pressable>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={s.compactTitle} numberOfLines={1}>Butterfield</Text>
            <Text style={s.compactSub} numberOfLines={1}>{user?.role === 'master' ? 'MASTER PORTAL' : 'DIRECTOR PORTAL'}</Text>
          </View>
        </View>
      ) : null}
      {isCompactViewport && drawerOpen ? (
        <View style={s.drawerBackdrop}>
          {renderSidebarContent()}
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Dismiss navigation"
            onPress={() => setDrawerOpen(false)}
            style={s.drawerScrim}
          />
        </View>
      ) : null}
      <View style={s.main} accessibilityRole={'main' as any}>
        {errors ? <View style={{ padding: 12, backgroundColor: '#FEF2F2', borderBottomWidth: 1, borderColor: '#FECACA' }} accessibilityRole="alert">
          <Text style={{ color: RED }}>Some data could not be loaded. This is not an empty result.</Text>
          <Text style={{ color: TEXT, fontSize: 12 }}>{errors}</Text>
          <Pressable accessibilityRole="button" onPress={() => void qc.refetchQueries({ type: 'active' })}><Text style={{ color: BLUE }}>Retry loading</Text></Pressable>
        </View> : null}
        {children}
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  root: { flex: 1, flexDirection: 'row', backgroundColor: BG, height: '100%' as any, minHeight: 0 },
  rootCompact: { flexDirection: 'column' },
  side: { width: 248, backgroundColor: CARD, borderRightWidth: 1, borderRightColor: BORDER, height: '100%' as any },
  sideDrawer: { width: 280, maxWidth: '82%' as any, shadowColor: '#000', shadowOpacity: 0.18, shadowRadius: 16, elevation: 12 },
  compactHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 12,
    paddingVertical: 8,
    minHeight: 54,
    backgroundColor: CARD,
    borderBottomWidth: 1,
    borderBottomColor: BORDER,
  },
  compactTitle: { fontSize: 16, fontWeight: '800', color: NAVY, letterSpacing: -0.3 },
  compactSub: { fontSize: 9, fontWeight: '700', color: BLUE, letterSpacing: 1.2 },
  iconBtn: { width: 44, height: 44, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  drawerBackdrop: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    flexDirection: 'row',
    zIndex: 100,
  },
  drawerScrim: { flex: 1, backgroundColor: 'rgba(15, 23, 42, 0.42)' },
  brand: { paddingHorizontal: 20, paddingTop: 22, paddingBottom: 16, borderBottomWidth: 1, borderBottomColor: BORDER },
  brandName: { fontSize: 20, fontWeight: '800', color: NAVY, letterSpacing: -0.4 },
  brandSub: { fontSize: 10, fontWeight: '700', color: BLUE, letterSpacing: 1.4, marginTop: 2 },
  groupLabel: { fontSize: 10, fontWeight: '700', color: MUTED, letterSpacing: 1.1, textTransform: 'uppercase', paddingHorizontal: 20, marginTop: 16, marginBottom: 4 },
  row: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 12, paddingVertical: 8, minHeight: 38, marginHorizontal: 8, borderRadius: 8 },
  rowTouch: { minHeight: 44, paddingVertical: 10 },
  rowHover: { backgroundColor: BG },
  rowActive: { backgroundColor: '#E8F2FF' },
  rowText: { fontSize: 13.5, color: TEXT, fontWeight: '500', flexShrink: 1 },
  rowTextActive: { color: BLUE, fontWeight: '700' },
  foot: { borderTopWidth: 1, borderTopColor: BORDER, padding: 16 },
  userName: { fontSize: 13, fontWeight: '700', color: TEXT },
  userEmail: { fontSize: 11, color: MUTED, marginBottom: 10 },
  err: { fontSize: 11, color: RED, marginBottom: 6 },
  logout: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 10, paddingHorizontal: 12, minHeight: 44, borderRadius: 8, borderWidth: 1, borderColor: BORDER },
  logoutText: { fontSize: 13, color: RED, fontWeight: '600' },
  main: { flex: 1, minWidth: 0, minHeight: 0, height: '100%' as any, overflow: 'hidden' },
});

export default DirectorBrowserShell;
