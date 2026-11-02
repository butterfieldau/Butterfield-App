import { beforeEach, describe, expect, it, vi } from 'vitest';
vi.mock('expo-router', () => ({ router: {} }));
import { configureDirectorBrowserMode } from '@/lib/directorBrowserMode';
import { buildCategories } from '@/app/(director)/_moreCategories';
import {
  CORE, CORE_GROUPS, hrefIdentity, isActive, isShellRoute, makeNavigationItem,
} from '@/components/director/DirectorBrowserNavigation';

beforeEach(() => { configureDirectorBrowserMode(true); });

describe('themed portal navigation preserves real routes', () => {
  it('keeps every original primary destination reachable in a labelled group', () => {
    const grouped = new Set(CORE_GROUPS.flatMap(group => group.entries));
    for (const item of CORE) {
      expect(grouped.has(item.label) || item.label === 'More').toBe(true);
      expect(hrefIdentity(item.href)).toBeTruthy();
    }
  });
  it('keeps every available More-category item as a genuine target', () => {
    const items = buildCategories(() => true, true).flatMap(category => category.groups.flatMap(group => group.items));
    const available = items.filter(item => !item.soon && item.href);
    expect(available.length).toBeGreaterThan(20);
    for (const item of available) {
      const nav = makeNavigationItem(item.label, String(item.icon), item.href);
      expect(nav.identity).not.toBe('');
      expect(nav.href).not.toBe('#');
    }
  });
  it('matches both native group segments and browser route aliases', () => {
    const orders = CORE.find(item => item.label === 'Orders')!;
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
