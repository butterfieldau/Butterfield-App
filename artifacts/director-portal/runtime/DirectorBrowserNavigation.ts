import { directorHref } from '@/lib/directorRouter';
import {
  DIRECTOR_DEPARTMENTS,
  type DepartmentKey,
} from '@/lib/directorNavigation';

export type CoreItem = {
  key: DepartmentKey;
  label: string;
  href: string;
  icon: string;
  match: string[];
  perm: string | null;
  webPerm?: string | null;
};

/**
 * Top-level sidebar destinations derived directly from the single
 * five-department navigation registry shared with mobile tabs.
 */
export const CORE: CoreItem[] = DIRECTOR_DEPARTMENTS.map((dept) => ({
  key: dept.key,
  label: dept.label,
  href: String(dept.href),
  icon: dept.icon,
  match: dept.match,
  perm: dept.perm,
  webPerm: dept.webPerm,
}));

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
  {
    key: 'departments',
    label: 'Departments',
    entries: DIRECTOR_DEPARTMENTS.map((dept) => dept.label),
  },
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
