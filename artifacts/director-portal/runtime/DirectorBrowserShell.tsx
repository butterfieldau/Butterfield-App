import { Feather } from '@expo/vector-icons';
import { Link as ExpoLink, router, useGlobalSearchParams, useSegments } from 'expo-router';
import React, { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ActivityIndicator, Image, Platform } from 'react-native';
import { useAuth } from '@/context/AuthContext';
import { api } from '@/lib/api';
import { buildCategories } from '@/app/(director)/_moreCategories';
import { directorHref } from '@/lib/directorRouter';
import { RED } from '@/constants/directorColors';
import {
  CORE,
  CORE_GROUPS,
  initials,
  isActive,
  isShellRoute,
  makeNavigationItem,
  type NavigationItem,
} from './DirectorBrowserNavigation';

function Link({ href, children, onClick, ...props }: {
  href: any; children: React.ReactNode; onClick?: () => void; className?: string;
  title?: string; 'aria-label'?: string; 'aria-current'?: 'page';
}) {
  return <ExpoLink href={href} asChild><a {...props} onClick={onClick}>{children}</a></ExpoLink>;
}

/**
 * Browser-only director chrome. The child navigator remains mounted in place;
 * this component only supplies its surrounding browser navigation.
 */
export function DirectorBrowserShell({ children }: { children: React.ReactNode }) {
  const segments = useSegments() as string[];
  const { user } = useAuth();
  if (Platform.OS !== 'web' || !['director', 'master', 'manager'].includes(user?.role ?? '') || !isShellRoute(segments)) {
    return <>{children}</>;
  }
  return <Shell segments={segments}>{children}</Shell>;
}

function Shell({ children, segments }: { children: React.ReactNode; segments: string[] }) {
  const routeParams = useGlobalSearchParams() as Record<string, unknown>;
  const { user, logout } = useAuth();
  const [loggingOut, setLoggingOut] = useState(false);
  const [logoutError, setLogoutError] = useState<string | null>(null);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const [query, setQuery] = useState('');
  const [openGroups, setOpenGroups] = useState<Record<string, boolean>>({
    overview: true,
    business: true,
    operations: true,
    management: true,
  });
  const previousUserId = useRef(user?.id);
  const navigationSearch = useRef<HTMLInputElement | null>(null);
  const drawer = useRef<HTMLElement | null>(null);
  const closeButton = useRef<HTMLButtonElement | null>(null);
  const menuButton = useRef<HTMLButtonElement | null>(null);
  const isManager = user?.role === 'manager';
  const { data: managerProfileData } = useQuery({
    queryKey: ['manager-profile'],
    queryFn: () => api.manager.profile(),
    enabled: isManager,
    staleTime: 60_000,
  });
  const managerPerms = useMemo(
    () => managerProfileData?.data?.permissions ?? [],
    [managerProfileData],
  );
  const hasPerm = useCallback((p: string) => {
    if (!isManager) return true;
    if (managerPerms.includes(p)) return true;
    if (managerPerms.includes('web_products') && ['products', 'pricing', 'stock', 'users'].includes(p)) return true;
    return false;
  }, [isManager, managerPerms]);
  const categories = useMemo(() => buildCategories(hasPerm, !isManager), [hasPerm, isManager]);
  const qc = useQueryClient();
  const subscribe = useCallback((onChange: () => void) => qc.getQueryCache().subscribe(onChange), [qc]);
  const getErrors = useCallback(() => qc.getQueryCache().getAll()
    .filter(queryItem => queryItem.getObserversCount() > 0 && queryItem.state.status === 'error')
    .map(queryItem => queryItem.state.error instanceof Error ? queryItem.state.error.message : 'Data could not be loaded.')
    .filter((message, index, all) => all.indexOf(message) === index).join('\n'), [qc]);
  const errors = useSyncExternalStore(subscribe, getErrors, () => '');

  const CORE_LABEL_PERM: Record<string, string | 'director_only' | null> = {
    'Dashboard': 'dashboard',
    'Orders': 'orders',
    'People': 'users',
    'Products': 'products',
    'Customers': 'users',
    'Reports': 'reports',
    'Timesheets': 'timesheets',
    'Roster': 'timesheets',
    'Staff Hub': 'director_only',
    'Schedule': 'director_only',
    'Profile': null,
    'Tables & QR': 'settings',
    'Directors': 'director_only',
    'Managers & permissions': 'director_only',
    'Staff accounts': 'director_only',
    'Staff shift confirmations': 'director_only',
    'Vault': 'director_only',
    'Send push': 'announcements',
    'More': 'director_only',
  };

  const coreItems = useMemo(() => CORE
    .filter(item => {
      if (!isManager) return true;
      const req = CORE_LABEL_PERM[item.label];
      if (req === 'director_only') return false;
      if (req === null || req === undefined) return true;
      return hasPerm(req);
    })
    .map(item => makeNavigationItem(item.label, item.icon, item.href, item.match)), [isManager, hasPerm]);
  const moreItems = useMemo(() => {
    const seen = new Set(coreItems.map(item => item.identity));
    return categories.map(category => ({
      key: category.key,
      label: category.label,
      icon: category.icon,
      groups: category.groups.map(group => ({
        label: group.label,
        items: group.items
          .filter(item => !item.soon && item.href)
          .map(item => makeNavigationItem(item.label, item.icon, item.href))
          .filter(item => {
            if (seen.has(item.identity)) return false;
            seen.add(item.identity);
            return true;
          }),
      })).filter(group => group.items.length > 0),
    })).filter(category => category.groups.length > 0);
  }, [categories, coreItems]);

  useEffect(() => {
    if (previousUserId.current !== user?.id) {
      previousUserId.current = user?.id;
      setMobileOpen(false);
      setQuery('');
      setCollapsed(false);
      setOpenGroups({ overview: true, business: true, operations: true, management: true });
    }
  }, [user?.id]);

  useEffect(() => {
    const onShortcut = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        navigationSearch.current?.focus();
      }
    };
    window.addEventListener('keydown', onShortcut);
    return () => window.removeEventListener('keydown', onShortcut);
  }, []);

  useEffect(() => {
    if (!mobileOpen) return;
    const focusableSelector = 'a[href], button:not([disabled]), input:not([disabled])';
    const focusTimer = window.setTimeout(() => closeButton.current?.focus(), 0);
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        setMobileOpen(false);
        menuButton.current?.focus();
      } else if (event.key === 'Tab' && drawer.current) {
        const focusable = Array.from(drawer.current.querySelectorAll<HTMLElement>(focusableSelector))
          .filter(element => element.offsetParent !== null);
        if (!focusable.length) return;
        const first = focusable[0];
        const last = focusable[focusable.length - 1];
        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault();
          last.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first.focus();
        }
      }
    };
    document.addEventListener('keydown', onKeyDown);
    return () => {
      window.clearTimeout(focusTimer);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [mobileOpen]);

  const onLogout = async () => {
    setLoggingOut(true);
    setLogoutError(null);
    try {
      await logout();
      router.replace('/director' as any);
    } catch {
      setLogoutError('Sign out failed. Try again.');
    } finally {
      setLoggingOut(false);
    }
  };

  const closeMobileNavigation = () => {
    setMobileOpen(false);
    if (mobileOpen) menuButton.current?.focus();
  };

  const needle = query.trim().toLocaleLowerCase();
  const matches = (item: NavigationItem) => !needle || item.label.toLocaleLowerCase().includes(needle);
  const visibleCore = coreItems.filter(matches);
  const visibleCategories = moreItems.map(category => ({
    ...category,
    groups: category.groups.map(group => ({ ...group, items: group.items.filter(matches) }))
      .filter(group => group.items.length > 0),
  })).filter(category => category.groups.length > 0);
  const coreByLabel = new Map(visibleCore.map(item => [item.label, item]));
  const toggleGroup = (key: string) => setOpenGroups(current => ({ ...current, [key]: !current[key] }));
  const linkClass = (item: NavigationItem) => `bf-portal-link${isActive(item, segments, routeParams) ? ' is-active' : ''}`;
  const renderLink = (item: NavigationItem) => (
    <Link
      key={item.identity}
      href={item.href}
      className={linkClass(item)}
      title={item.label}
      aria-label={item.label}
      aria-current={isActive(item, segments, routeParams) ? 'page' : undefined}
      onClick={closeMobileNavigation}
    >
      <Feather name={item.icon as any} size={16} aria-hidden />
      <span>{item.label}</span>
    </Link>
  );

  return (
    <div className={`bf-portal-shell${collapsed ? ' is-collapsed' : ''}${mobileOpen ? ' mobile-is-open' : ''}`}>
      <aside
        className="bf-portal-sidebar"
        aria-label="Director portal navigation"
        ref={drawer}
      >
        <div className="bf-portal-brand">
          <Link href={directorHref(isManager ? '/(director)/products' : '/(director)') as any} className="bf-portal-logo-link" aria-label="Butterfield portal home" onClick={closeMobileNavigation}>
            <Image
              source={require('@/assets/images/logo-blue.png')}
              style={{ width: 132, height: 32 }}
              resizeMode="contain"
              accessibilityLabel="Butterfield"
            />
          </Link>
          <span>{user?.role === 'master' ? 'MASTER PORTAL' : isManager ? 'MANAGER PORTAL' : 'DIRECTOR PORTAL'}</span>
          <button
            ref={closeButton}
            type="button"
            className="bf-portal-close"
            onClick={closeMobileNavigation}
            aria-label="Close navigation"
          >
            <Feather name="x" size={18} aria-hidden />
          </button>
        </div>

        <nav className="bf-portal-nav">
          {CORE_GROUPS.map(group => {
            const entries = group.entries.map(label => coreByLabel.get(label)).filter(Boolean) as NavigationItem[];
            if (!entries.length) return null;
            const expanded = needle ? true : openGroups[group.key] !== false;
            return (
              <section className="bf-portal-group" key={group.key}>
                <button
                  type="button"
                  className="bf-portal-group-toggle"
                  aria-expanded={expanded}
                  aria-label={`${expanded ? 'Collapse' : 'Expand'} ${group.label} navigation`}
                  onClick={() => toggleGroup(group.key)}
                >
                  <span>{group.label}</span>
                  <Feather name={expanded ? 'chevron-down' : 'chevron-right'} size={13} aria-hidden />
                </button>
                {expanded && <div className="bf-portal-group-items">{entries.map(renderLink)}</div>}
              </section>
            );
          })}

          {visibleCore.some(item => item.label === 'More') && (
            <section className="bf-portal-group bf-portal-more-route">
              <p className="bf-portal-group-label">More</p>
              {renderLink(coreByLabel.get('More')!)}
            </section>
          )}

          {hasPerm('users') && (
            <section className="bf-portal-group">
              <p className="bf-portal-group-label">Wholesale Onboarding</p>
              <a
                href="/wholesale-signup/"
                target="_blank"
                rel="noopener noreferrer"
                className="bf-portal-link"
                title="Wholesale Signup Form"
                aria-label="Wholesale Signup Form"
                onClick={closeMobileNavigation}
              >
                <Feather name="user-plus" size={16} aria-hidden />
                <span>Wholesale Signup</span>
              </a>
            </section>
          )}

          <section className="bf-portal-group bf-portal-more-categories">
            <p className="bf-portal-group-label">More categories</p>
            {visibleCategories.map(category => {
              const groupKey = `category:${category.key}`;
              const expanded = Boolean(needle) || openGroups[groupKey] === true;
              return (
                <div className="bf-portal-category" key={category.key}>
                  <button
                    type="button"
                    className="bf-portal-category-toggle"
                    aria-expanded={expanded}
                    aria-label={`${expanded ? 'Collapse' : 'Expand'} ${category.label} navigation`}
                    onClick={() => toggleGroup(groupKey)}
                  >
                    <Feather name={category.icon as any} size={15} aria-hidden />
                    <span>{category.label}</span>
                    <Feather name={expanded ? 'chevron-down' : 'chevron-right'} size={13} aria-hidden />
                  </button>
                  {expanded && category.groups.map(group => (
                    <div className="bf-portal-category-subgroup" key={`${category.key}:${group.label}`}>
                      {category.groups.length > 1 && <p>{group.label}</p>}
                      {group.items.map(renderLink)}
                    </div>
                  ))}
                </div>
              );
            })}
            {needle && visibleCategories.length === 0 && visibleCore.length === 0 && (
              <p className="bf-portal-empty-search">No navigation matches “{query}”.</p>
            )}
          </section>
        </nav>

        <div className="bf-portal-account">
          <Link
            href={directorHref('/(director)/profile') as any}
            className="bf-portal-account-link"
            aria-label="Open profile"
            onClick={closeMobileNavigation}
          >
            <span className="bf-portal-avatar">{initials(user?.name, user?.email)}</span>
            <span className="bf-portal-account-copy">
              <strong>{user?.name || user?.email || 'Account'}</strong>
              <small>{user?.role === 'master' ? 'Master' : isManager ? 'Manager' : 'Director'}</small>
            </span>
            <Feather name="user" size={15} aria-hidden />
          </Link>
          {logoutError && <p className="bf-portal-logout-error" role="alert">{logoutError}</p>}
          <button
            type="button"
            aria-label={loggingOut ? 'Signing out' : 'Sign out'}
            onClick={onLogout}
            disabled={loggingOut}
            className="bf-portal-signout"
          >
            {loggingOut
              ? <ActivityIndicator size="small" color={RED} />
              : <Feather name="log-out" size={15} color={RED} aria-hidden />}
            <span>{loggingOut ? 'Signing out' : 'Sign out'}</span>
          </button>
        </div>
      </aside>

      {mobileOpen && (
        <button
          type="button"
          className="bf-portal-backdrop"
          aria-label="Close navigation"
          onClick={closeMobileNavigation}
        />
      )}

      <div className="bf-portal-workspace">
        <header className="bf-portal-topbar">
          <div className="bf-portal-top-left">
            <button
              ref={menuButton}
              type="button"
              className="bf-portal-icon-button bf-portal-menu-button"
              aria-label="Open navigation"
              aria-expanded={mobileOpen}
              onClick={() => setMobileOpen(true)}
            >
              <Feather name="menu" size={19} aria-hidden />
            </button>
            <button
              type="button"
              className="bf-portal-icon-button bf-portal-collapse-button"
              aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
              aria-expanded={!collapsed}
              onClick={() => setCollapsed(value => !value)}
            >
              <Feather name="menu" size={18} aria-hidden />
            </button>
            <div className="bf-portal-breadcrumb" aria-label="Current page">
              <span>Butterfield</span>
              <Feather name="chevron-right" size={14} aria-hidden />
              <strong>{[...coreItems, ...moreItems.flatMap(category => category.groups.flatMap(group => group.items))]
                .find(item => isActive(item, segments, routeParams))?.label ??
                (segments[0] === 'notifications' ? 'Notifications' :
                  segments[0] === 'edit-details' ? 'Edit details' : 'Director Portal')}</strong>
            </div>
          </div>
          <div className="bf-portal-actions">
            <div className="bf-portal-search">
              <Feather name="search" size={16} aria-hidden />
              <button
                type="button"
                className="bf-portal-search-trigger"
                aria-label="Search navigation"
                onClick={() => navigationSearch.current?.focus()}
              >
                <Feather name="search" size={16} aria-hidden />
              </button>
              <input
                ref={navigationSearch}
                type="search"
                value={query}
                onChange={event => setQuery(event.currentTarget.value)}
                placeholder="Search navigation"
                aria-label="Search navigation"
              />
              <kbd aria-hidden="true">⌘ K</kbd>
            </div>
            <Link
              href={directorHref('/notifications') as any}
              className="bf-portal-icon-button"
              aria-label="Open notifications"
            >
              <Feather name="bell" size={18} aria-hidden />
            </Link>
            <Link
              href={directorHref('/(director)/profile') as any}
              className="bf-portal-top-avatar"
              aria-label="Open profile"
            >
              {initials(user?.name, user?.email)}
            </Link>
          </div>
        </header>

        <main className="bf-portal-main">
          {errors ? (
            <div className="bf-portal-query-error" role="alert">
              <strong>Some data could not be loaded. This is not an empty result.</strong>
              <pre>{errors}</pre>
              <button type="button" onClick={() => void qc.refetchQueries({ type: 'active' })}>Retry loading</button>
            </div>
          ) : null}
          {children}
        </main>
      </div>
    </div>
  );
}

export default DirectorBrowserShell;
