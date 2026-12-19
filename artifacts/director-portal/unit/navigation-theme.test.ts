import { readFileSync } from 'node:fs';
import path from 'node:path';
import { beforeEach, describe, expect, it, vi } from 'vitest';
vi.mock('expo-router', () => ({ router: {} }));
import { configureDirectorBrowserMode } from '@/lib/directorBrowserMode';
import { buildCategories } from '@/app/(director)/_moreCategories';
import {
  DIRECTOR_DEPARTMENTS,
  canAccessDirectorWebPortal,
  getVisibleDepartments,
  hasDirectorPermission,
  resolveMoreWorkspaceKey,
} from '@/lib/directorNavigation';
import {
  CORE, CORE_GROUPS, hrefIdentity, isActive, isShellRoute, makeNavigationItem,
} from '@/components/director/DirectorBrowserNavigation';

const workspace = path.resolve(import.meta.dirname, '../../..');
const runtime = path.join(workspace, 'generated-artifacts/director-runtime');

beforeEach(() => { configureDirectorBrowserMode(true); });

describe('unified department navigation registry & role guards', () => {
  it('exposes the same five top-level departments across mobile tabs and web sidebar', () => {
    expect(DIRECTOR_DEPARTMENTS.map((d) => d.label)).toEqual([
      'Home', 'Orders', 'People', 'Products', 'More',
    ]);
    expect(CORE.map((item) => item.label)).toEqual([
      'Home', 'Orders', 'People', 'Products', 'More',
    ]);
    const grouped = new Set(CORE_GROUPS.flatMap((group) => group.entries));
    for (const item of CORE) {
      expect(grouped.has(item.label)).toBe(true);
      expect(hrefIdentity(item.href)).toBeTruthy();
    }
  });

  it('organises More into the five sub-workspaces and resolves legacy category aliases', () => {
    const categories = buildCategories(() => true, true);
    expect(categories.map((c) => c.key)).toEqual([
      'workforce', 'finance', 'marketing', 'reports', 'settings',
    ]);
    const items = categories.flatMap((category) => category.groups.flatMap((group) => group.items));
    const available = items.filter((item) => !item.soon && item.href);
    expect(available.length).toBeGreaterThan(20);
    for (const item of available) {
      const nav = makeNavigationItem(item.label, String(item.icon), item.href);
      expect(nav.identity).not.toBe('');
      expect(nav.href).not.toBe('#');
    }

    expect(resolveMoreWorkspaceKey('operations')).toBe('settings');
    expect(resolveMoreWorkspaceKey('wholesale')).toBe('finance');
    expect(resolveMoreWorkspaceKey('sales')).toBe('marketing');
    expect(resolveMoreWorkspaceKey('system')).toBe('settings');
    expect(resolveMoreWorkspaceKey('workforce')).toBe('workforce');
  });

  it('enforces shared permission rules and aligns the web root guard for managers', () => {
    expect(canAccessDirectorWebPortal('director', [])).toBe(true);
    expect(canAccessDirectorWebPortal('master', [])).toBe(true);
    expect(canAccessDirectorWebPortal('manager', ['web_products'])).toBe(true);
    expect(canAccessDirectorWebPortal('manager', ['orders'])).toBe(false);
    expect(canAccessDirectorWebPortal('staff', ['web_products'])).toBe(false);

    expect(hasDirectorPermission({ role: 'manager', permissions: ['web_products'], permission: 'products', isWeb: true })).toBe(true);
    expect(hasDirectorPermission({ role: 'manager', permissions: ['web_products'], permission: 'pricing', isWeb: true })).toBe(true);
    expect(hasDirectorPermission({ role: 'manager', permissions: ['web_products'], permission: 'stock', isWeb: true })).toBe(true);
    expect(hasDirectorPermission({ role: 'manager', permissions: ['web_products'], permission: 'users', isWeb: true })).toBe(true);
    expect(hasDirectorPermission({ role: 'manager', permissions: ['web_products'], permission: 'orders', isWeb: true })).toBe(false);
    expect(hasDirectorPermission({ role: 'manager', permissions: ['web_products'], permission: 'director_only', isWeb: true })).toBe(false);

    // Mobile manager with orders + products sees Home, Orders, Products, More
    const mobileMgrDepts = getVisibleDepartments({ role: 'manager', permissions: ['orders', 'products'], isWeb: false });
    expect(mobileMgrDepts.map((d) => d.label)).toEqual(['Home', 'Orders', 'Products', 'More']);

    // Web manager with web_products sees People, Products, More (no Home without dashboard perm)
    const webMgrDepts = getVisibleDepartments({ role: 'manager', permissions: ['web_products'], isWeb: true });
    expect(webMgrDepts.map((d) => d.label)).toEqual(['People', 'Products', 'More']);

    // Staged web root layout uses the shared web-portal guard helper
    const portalRoot = readFileSync(path.join(runtime, 'app/_layout.tsx'), 'utf8');
    expect(portalRoot).toContain('canAccessDirectorWebPortal(user?.role, managerPerms)');
  });

  it('matches both native group segments and browser route aliases', () => {
    const orders = CORE.find((item) => item.label === 'Orders')!;
    const nav = makeNavigationItem(orders.label, orders.icon, orders.href, orders.match);
    expect(isActive(nav, ['director-orders'])).toBe(true);
    expect(isActive(nav, ['(director)', 'orders'])).toBe(true);
    expect(isActive(nav, ['director-products'])).toBe(false);
    expect(nav.href).toBe('/director-orders');
  });

  it('distinguishes query-based account views without changing their targets', () => {
    const wholesale = makeNavigationItem('Wholesale', 'package', { pathname: '/(director)/users', params: { mode: 'wholesale' } });
    const people = makeNavigationItem('People', 'users', '/(director)/users');
    expect(isActive(wholesale, ['director-users'], { mode: 'wholesale' })).toBe(true);
    expect(isActive(people, ['director-users'], { mode: 'wholesale' })).toBe(false);
    expect(isActive(wholesale, ['director-users'], {})).toBe(false);
    expect(wholesale.href).toEqual({ pathname: '/director-users', params: { mode: 'wholesale' } });
  });

  it('never wraps unrelated customer/shop-display or sign-in routes', () => {
    expect(isShellRoute(['director'])).toBe(false);
    expect(isShellRoute(['(customer)'])).toBe(false);
    expect(isShellRoute(['(shop-display)', 'pos'])).toBe(false);
    expect(isShellRoute(['director-vault'])).toBe(true);
    expect(isShellRoute(['notifications'])).toBe(true);
  });
});
