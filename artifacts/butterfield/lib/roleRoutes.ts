import type { Href } from 'expo-router';
import type { UserRole } from '@/types';
import { isDirectorBrowserMode } from './directorBrowserMode';

export function getHomeRouteForRole(role?: UserRole | null): Href {
  if (isDirectorBrowserMode() && (role === 'director' || role === 'master')) return '/director-dashboard' as Href;
  if (role === 'customer') return '/(customer)';
  if (role === 'wholesale') return '/(wholesale)';
  if (role === 'shop_display') return '/(shop-display)/pos';
  if (role === 'staff' || role === 'manager' || role === 'director' || role === 'master') {
    return '/(director)';
  }
  return '/(customer)';
}

export function isInternalRole(role?: UserRole | null): boolean {
  return role === 'staff' || role === 'manager' || role === 'director' || role === 'master' || role === 'shop_display';
}
