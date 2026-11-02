import { beforeEach, describe, expect, it, vi } from 'vitest';
const platform = vi.hoisted(() => ({ OS: 'web' }));
vi.mock('react-native', () => ({ Platform: platform }));
vi.mock('expo-router', () => ({
  router: { push: vi.fn(), replace: vi.fn(), navigate: vi.fn(), back: vi.fn() },
}));
import { directorHref } from '../directorRouter';
import { configureDirectorBrowserMode } from '../directorBrowserMode';

describe('browser-only Director route aliases', () => {
  beforeEach(() => { platform.OS = 'web'; configureDirectorBrowserMode(true); });
  it('preserves the explicit sign-in route and adapts the native sign-out destination', () => {
    expect(directorHref('/director')).toBe('/director');
    expect(directorHref('/(auth)/login')).toBe('/director');
  });
  it('maps group home and hidden screens without colliding with public pages', () => {
    expect(directorHref('/(director)')).toBe('/director-dashboard');
    expect(directorHref('/(director)/orders')).toBe('/director-orders');
    expect(directorHref('/(director)/feedback')).toBe('/director-feedback');
    expect(directorHref('/api/orders')).toBe('/api/orders');
  });
  it('retains route parameters used by drilldowns and nested channel tabs', () => {
    expect(directorHref({ pathname: '/(director)/orders', params: { tab: 'pos', drillMode: 'today' } } as any))
      .toEqual({ pathname: '/director-orders', params: { tab: 'pos', drillMode: 'today' } });
  });
  it('leaves every installed-native route unchanged', () => {
    platform.OS = 'ios';
    expect(directorHref('/(director)/orders')).toBe('/(director)/orders');
    expect(directorHref('/(auth)/login')).toBe('/(auth)/login');
  });
  it('leaves the original Expo web app routes unchanged unless the separate portal opts in', () => {
    configureDirectorBrowserMode(false);
    expect(directorHref('/(director)/orders')).toBe('/(director)/orders');
    expect(directorHref('/(auth)/login')).toBe('/(auth)/login');
  });
});
