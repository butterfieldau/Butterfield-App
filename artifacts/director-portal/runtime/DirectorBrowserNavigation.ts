import { directorHref } from '@/lib/directorRouter';

export type CoreItem = {
  label: string;
  href: string;
  icon: string;
  match: string[];
};

export const CORE: CoreItem[] = [
  { label: 'Dashboard', href: '/(director)', icon: 'home', match: ['(director)', ''] },
  { label: 'Orders', href: '/(director)/orders', icon: 'shopping-bag', match: ['(director)', 'orders'] },
  { label: 'People', href: '/(director)/users', icon: 'users', match: ['(director)', 'users'] },
  { label: 'Products', href: '/(director)/products', icon: 'package', match: ['(director)', 'products'] },
  { label: 'Customers', href: '/(director)/customers', icon: 'user-check', match: ['(director)', 'customers'] },
  { label: 'Reports', href: '/director-reports', icon: 'bar-chart-2', match: ['director-reports'] },
  { label: 'Timesheets', href: '/(director)/timesheets', icon: 'clock', match: ['(director)', 'timesheets'] },
  { label: 'Staff Hub', href: '/director-staffhub', icon: 'briefcase', match: ['director-staffhub'] },
  { label: 'Schedule', href: '/(director)/schedule', icon: 'list', match: ['(director)', 'schedule'] },
  { label: 'Profile', href: '/(director)/profile', icon: 'user', match: ['(director)', 'profile'] },
  { label: 'Tables & QR', href: '/director-store-locations', icon: 'grid', match: ['director-store-locations'] },
  { label: 'Directors', href: '/(director)/settings-directors', icon: 'award', match: ['(director)', 'settings-directors'] },
  { label: 'Managers & permissions', href: '/director-settings-managers', icon: 'shield', match: ['director-settings-managers'] },
  { label: 'Staff accounts', href: '/director-staff-accounts', icon: 'users', match: ['director-staff-accounts'] },
  { label: 'Staff shift confirmations', href: '/director-staff-roster', icon: 'check-square', match: ['director-staff-roster'] },
  { label: 'Vault', href: '/director-vault', icon: 'lock', match: ['director-vault'] },
  { label: 'Send push', href: '/director-settings-notify', icon: 'bell', match: ['director-settings-notify'] },
  { label: 'More', href: '/(director)/more', icon: 'more-horizontal', match: ['(director)', 'more'] },
];

export type NavigationItem = {
  label: string;
  icon: string;
  href: any;
  identity: string;
  routePaths: string[];
  queryParams?: Record<string, unknown>;
  match?: string[];
};

export const CORE_GROUPS = [
  { key: 'overview', label: 'Overview', entries: ['Dashboard'] },
  { key: 'business', label: 'Business', entries: ['Orders', 'People', 'Products', 'Customers', 'Reports'] },
  { key: 'operations', label: 'Operations', entries: ['Timesheets', 'Staff Hub', 'Schedule', 'Tables & QR', 'Vault'] },
  { key: 'management', label: 'Management', entries: ['Directors', 'Managers & permissions', 'Staff accounts', 'Staff shift confirmations', 'Profile', 'Send push'] },
];

function rawPathFromHref(href: any): string {
  const pathname = typeof href === 'string' ? href : href.pathname;
  return String(pathname ?? '').split(/[?#]/, 1)[0].replace(/^\/+|\/+$/g, '');
}

export function pathFromHref(href: any): string {
  const transformed = directorHref(href) as any;
  const pathname = typeof transformed === 'string' ? transformed : transformed.pathname;
  return String(pathname ?? '').split(/[?#]/, 1)[0].replace(/^\/+|\/+$/g, '');
}

export function hrefIdentity(href: any): string {
  const transformed = directorHref(href) as any;
  if (typeof transformed === 'string') return transformed;
  const params = Object.entries(transformed.params ?? {})
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([key, value]) => `${key}=${String(value)}`)
    .join('&');
  return `${transformed.pathname}${params ? `?${params}` : ''}`;
}

export function isShellRoute(segments: string[]): boolean {
  const first = segments[0] ?? '';
  return first === '(director)' || first.startsWith('director-') ||
    ['notification-prefs', 'notifications', 'edit-details'].includes(first);
}

export function isActive(item: NavigationItem, segments: string[], currentParams: Record<string, unknown> = {}): boolean {
  const currentMode = currentParams.mode;
  const itemMode = item.queryParams?.mode;
  if (String(currentMode ?? '') !== String(itemMode ?? '')) return false;
  const currentPath = segments.filter(segment => !segment.startsWith('(')).join('/');
  const candidates = item.routePaths.filter(Boolean);
  if (candidates.some(path => currentPath === path || currentPath.startsWith(`${path}/`))) return true;

  if (!item.match) return false;
  // A person's week is part of Timesheets.
  if (item.match[1] === 'timesheets' && segments[0] === 'director-staff-week') return true;
  if (item.match.length === 1) {
    return segments[0] === item.match[0] ||
      (segments[0] ?? '').startsWith(`${item.match[0]}-recipe`);
  }
  return segments[0] === item.match[0] && (segments[1] ?? '') === item.match[1];
}

export function makeNavigationItem(label: string, icon: string, href: any, match?: string[]): NavigationItem {
  const rawPath = rawPathFromHref(href).split('/').filter(segment => !segment.startsWith('(')).join('/');
  const paths = [pathFromHref(href), rawPath];
  const rawParams = typeof href === 'string' ? undefined : href.params;
  return {
    label,
    icon,
    href: directorHref(href),
    identity: hrefIdentity(href),
    routePaths: paths,
    queryParams: rawParams,
    match,
  };
}

export function initials(name?: string, email?: string): string {
  const source = name?.trim() || email?.trim() || '';
  if (!source) return '?';
  const parts = source.includes('@') ? [source.split('@')[0]] : source.split(/\s+/);
  return parts.slice(0, 2).map(part => part.charAt(0)).join('').toUpperCase();
}
