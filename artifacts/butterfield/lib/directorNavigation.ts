import { router } from '@/lib/directorRouter';
import { BLUE } from '@/constants/directorColors';
import type { Href } from 'expo-router';

export type DepartmentKey = 'home' | 'orders' | 'people' | 'products' | 'more';
export type MoreWorkspaceKey = 'workforce' | 'finance' | 'marketing' | 'reports' | 'settings';

export type DirectorDepartment = {
  key: DepartmentKey;
  tabName: 'index' | 'orders' | 'users' | 'products' | 'more';
  label: string;
  icon: string;
  ionicon: 'home' | 'bag' | 'people' | 'cube' | 'grid';
  href: Href;
  match: string[];
  /** Permission required for managers (null = always allowed for managers). */
  perm: string | null;
  /** Optional stricter permission required for managers on the web Director Portal. */
  webPerm?: string | null;
};

export type WorkspaceNavItem = {
  icon: string;
  label: string;
  sub: string;
  color: string;
  perm?: string;
  directorOnly?: boolean;
  soon?: boolean;
  href?: Href;
  onPress?: () => void;
};

export type WorkspaceNavGroup = {
  label: string;
  items: WorkspaceNavItem[];
};

export type MoreWorkspace = {
  key: MoreWorkspaceKey;
  label: string;
  icon: string;
  color: string;
  description: string;
  groups: WorkspaceNavGroup[];
};

/**
 * Shared permission evaluator used by mobile tabs, mobile More/sub-workspaces,
 * web Director Portal root guard, and web Director Portal sidebar.
 */
export function hasDirectorPermission(options: {
  role?: string | null;
  permissions?: readonly string[];
  permission?: string | 'director_only' | null;
  isWeb?: boolean;
}): boolean {
  const { role, permissions = [], permission = null, isWeb = false } = options;
  if (role === 'director' || role === 'master') return true;
  if (role !== 'manager') return false;
  if (permission === null || permission === undefined) return true;
  if (permission === 'director_only') return false;
  if (permissions.includes(permission)) return true;
  if (
    isWeb &&
    permissions.includes('web_products') &&
    ['products', 'pricing', 'stock', 'users'].includes(permission)
  ) {
    return true;
  }
  return false;
}

/**
 * Web Director Portal root access policy:
 * - Directors and masters always have access.
 * - Managers have access when granted the `web_products` permission.
 */
export function canAccessDirectorWebPortal(
  role?: string | null,
  managerPermissions: readonly string[] = [],
): boolean {
  if (role === 'director' || role === 'master') return true;
  if (role === 'manager') return managerPermissions.includes('web_products');
  return false;
}

/**
 * Five top-level business departments shared across mobile bottom tabs
 * and the web Director Portal sidebar.
 */
export const DIRECTOR_DEPARTMENTS: readonly DirectorDepartment[] = [
  {
    key: 'home',
    tabName: 'index',
    label: 'Home',
    icon: 'home',
    ionicon: 'home',
    href: '/(director)' as Href,
    match: ['(director)', ''],
    perm: null,
    webPerm: 'dashboard',
  },
  {
    key: 'orders',
    tabName: 'orders',
    label: 'Orders',
    icon: 'shopping-bag',
    ionicon: 'bag',
    href: '/(director)/orders' as Href,
    match: ['(director)', 'orders'],
    perm: 'orders',
  },
  {
    key: 'people',
    tabName: 'users',
    label: 'People',
    icon: 'users',
    ionicon: 'people',
    href: '/(director)/users' as Href,
    match: ['(director)', 'users'],
    perm: 'users',
  },
  {
    key: 'products',
    tabName: 'products',
    label: 'Products',
    icon: 'package',
    ionicon: 'cube',
    href: '/(director)/products' as Href,
    match: ['(director)', 'products'],
    perm: 'products',
  },
  {
    key: 'more',
    tabName: 'more',
    label: 'More',
    icon: 'grid',
    ionicon: 'grid',
    href: '/(director)/more' as Href,
    match: ['(director)', 'more'],
    perm: null,
  },
] as const;

export function getVisibleDepartments(options: {
  role?: string | null;
  permissions?: readonly string[];
  isWeb?: boolean;
}): DirectorDepartment[] {
  const { role, permissions = [], isWeb = false } = options;
  return DIRECTOR_DEPARTMENTS.filter((dept) => {
    const required = isWeb && dept.webPerm !== undefined ? dept.webPerm : dept.perm;
    return hasDirectorPermission({ role, permissions, permission: required, isWeb });
  });
}

/**
 * Route-segment permission map for manager render-time guards inside `(director)/_layout.tsx`.
 */
export const MANAGER_SEGMENT_PERMS: Record<string, string | null> = {
  '':                  null,
  'orders':            'orders',
  'products':          'products',
  'users':             'users',
  'customers':         'users',
  'reports':           'reports',
  'finance':           'reports',
  'timesheets':        'timesheets',
  'stock':             'stock',
  'pricing':           'pricing',
  'discounts':         'pricing',
  'stores':            'settings',
  'settings':          'settings',
  'feedback':          'announcements',
  'customer-segments': 'announcements',
  'build-a-box':       'products',
  'app-specials':      'products',
  'profile':           null,
  'staffhub':          null,
  'more':              null,
  'more-category':     null,
};

/**
 * Backwards-compatible aliases from legacy More category keys to the
 * five department sub-workspaces.
 */
export const LEGACY_WORKSPACE_ALIASES: Record<string, MoreWorkspaceKey> = {
  operations: 'settings',
  wholesale: 'finance',
  sales: 'marketing',
  system: 'settings',
  workforce: 'workforce',
  finance: 'finance',
  marketing: 'marketing',
  reports: 'reports',
  settings: 'settings',
};

export function resolveMoreWorkspaceKey(raw?: string | null): MoreWorkspaceKey | null {
  if (!raw) return null;
  return LEGACY_WORKSPACE_ALIASES[raw.toLowerCase()] ?? null;
}

const ALL_MORE_WORKSPACES: MoreWorkspace[] = [
  // ── WORKFORCE ──────────────────────────────────────────────────────────────
  {
    key: 'workforce',
    label: 'Workforce',
    icon: 'users',
    color: BLUE,
    description: 'Rosters, timesheets, staff hub & access roles',
    groups: [
      {
        label: 'Operations',
        items: [
          {
            icon: 'briefcase',
            label: 'Staff Hub',
            sub: 'Tasks, wastage logs, handovers & daily staff tools',
            color: BLUE,
            href: '/director-staffhub' as Href,
            onPress: () => router.push('/director-staffhub' as any),
          },
          {
            icon: 'clock',
            label: 'Workforce & Payroll',
            sub: 'Roster, timesheets, discrepancy review & payroll runs',
            color: BLUE,
            perm: 'timesheets',
            href: '/director-staff-hours' as Href,
            onPress: () => router.push('/director-staff-hours' as any),
          },
          {
            icon: 'calendar',
            label: 'Weekly Roster',
            sub: 'Build and publish store shift schedules',
            color: BLUE,
            perm: 'timesheets',
            href: { pathname: '/(director)/timesheets', params: { tab: 'roster' } } as unknown as Href,
            onPress: () => router.push({ pathname: '/(director)/timesheets', params: { tab: 'roster' } } as any),
          },
          {
            icon: 'check-square',
            label: 'Shift Confirmations',
            sub: 'Track staff shift acknowledgements & coverage',
            color: BLUE,
            directorOnly: true,
            href: '/director-staff-roster' as Href,
            onPress: () => router.push('/director-staff-roster' as any),
          },
        ],
      },
      {
        label: 'Team & Access',
        items: [
          {
            icon: 'user-check',
            label: 'Staff Accounts',
            sub: 'Manage employee profiles, invites & approvals',
            color: BLUE,
            directorOnly: true,
            href: '/director-staff-accounts' as Href,
            onPress: () => router.push('/director-staff-accounts' as any),
          },
          {
            icon: 'shield',
            label: 'Managers & Permissions',
            sub: 'Configure manager access and portal permissions',
            color: BLUE,
            directorOnly: true,
            href: '/director-settings-managers' as Href,
            onPress: () => router.push('/director-settings-managers' as any),
          },
          {
            icon: 'award',
            label: 'Directors',
            sub: 'Manage director and master administrator accounts',
            color: BLUE,
            directorOnly: true,
            href: '/(director)/settings-directors' as Href,
            onPress: () => router.push('/(director)/settings-directors' as any),
          },
        ],
      },
    ],
  },

  // ── FINANCE ────────────────────────────────────────────────────────────────
  {
    key: 'finance',
    label: 'Finance',
    icon: 'file-text',
    color: BLUE,
    description: 'Reconciled sales, payments, refunds, receivables, payroll & exports',
    groups: [
      {
        label: 'Financial Workspace',
        items: [
          {
            icon: 'dollar-sign',
            label: 'Finance & Reporting Workspace',
            sub: 'Sales, tenders, refunds, receivables, payroll costs, wastage & exports',
            color: BLUE,
            perm: 'reports',
            href: '/director-finance' as Href,
            onPress: () => router.push('/director-finance' as any),
          },
        ],
      },
      {
        label: 'Wholesale Billing',
        items: [
          {
            icon: 'briefcase',
            label: 'Wholesale Accounts',
            sub: 'B2B customers, account status & credit setup',
            color: BLUE,
            perm: 'users',
            href: '/director-wholesale-accounts' as Href,
            onPress: () => router.push('/director-wholesale-accounts' as any),
          },
          {
            icon: 'file-text',
            label: 'Invoice Management',
            sub: 'View unpaid & overdue invoices, mark as paid',
            color: BLUE,
            perm: 'users',
            href: '/director-wholesale-invoices' as Href,
            onPress: () => router.push('/director-wholesale-invoices' as any),
          },
          {
            icon: 'tag',
            label: 'Pricing Tiers',
            sub: 'Tier names, discounts, qty breaks & customer assignments',
            color: BLUE,
            perm: 'pricing',
            href: '/director-pricing' as Href,
            onPress: () => router.push('/director-pricing' as any),
          },
          {
            icon: 'truck',
            label: 'Wholesale Delivery',
            sub: 'Cutoff times, delivery windows & order reminders',
            color: BLUE,
            directorOnly: true,
            href: '/director-wholesale-delivery' as Href,
            onPress: () => router.push('/director-wholesale-delivery' as any),
          },
          {
            icon: 'shield',
            label: 'Wholesale Security Logs',
            sub: 'Pricing views, screenshots & terms acceptances',
            color: BLUE,
            perm: 'users',
            href: '/director-wholesale-security' as Href,
            onPress: () => router.push('/director-wholesale-security' as any),
          },
        ],
      },
      {
        label: 'Point of Sale',
        items: [
          {
            icon: 'shopping-bag',
            label: 'POS Transactions',
            sub: 'Read-only terminal sales history & receipts',
            color: BLUE,
            directorOnly: true,
            href: '/director-pos-orders' as Href,
            onPress: () => router.push('/director-pos-orders' as any),
          },
          {
            icon: 'lock',
            label: 'POS Thresholds',
            sub: 'Require manager PIN for refunds & large discounts',
            color: BLUE,
            directorOnly: true,
            href: '/director-pos-thresholds' as Href,
            onPress: () => router.push('/director-pos-thresholds' as any),
          },
        ],
      },
      {
        label: 'Recipe & Costing',
        items: [
          {
            icon: 'lock',
            label: 'Director Vault',
            sub: 'PIN-protected recipe & cost repository',
            color: BLUE,
            directorOnly: true,
            href: '/director-vault' as Href,
            onPress: () => router.push('/director-vault' as any),
          },
        ],
      },
    ],
  },

  // ── MARKETING ──────────────────────────────────────────────────────────────
  {
    key: 'marketing',
    label: 'Marketing',
    icon: 'trending-up',
    color: BLUE,
    description: 'Promotions, loyalty, notifications & customer feedback',
    groups: [
      {
        label: 'Promotions',
        items: [
          {
            icon: 'percent',
            label: 'Discount Codes',
            sub: 'Coupons, promotions & campaigns',
            color: BLUE,
            perm: 'pricing',
            href: '/director-discounts' as Href,
            onPress: () => router.push('/director-discounts' as any),
          },
          {
            icon: 'zap',
            label: 'App Specials',
            sub: 'Customer-app markdowns & Cookie + Soft Serve combos',
            color: BLUE,
            directorOnly: true,
            href: '/director-app-specials' as Href,
            onPress: () => router.push('/director-app-specials' as any),
          },
          {
            icon: 'image',
            label: 'Banners',
            sub: 'Homepage banners & hero images',
            color: BLUE,
            perm: 'banners',
            href: '/director-settings-banner' as Href,
            onPress: () => router.push('/director-settings-banner' as any),
          },
        ],
      },
      {
        label: 'Rewards & Loyalty',
        items: [
          {
            icon: 'gift',
            label: 'Loyalty Tiers',
            sub: 'Blue, Silver, Gold & Black tiers',
            color: BLUE,
            perm: 'rewards',
            href: '/director-settings-loyalty-tiers' as Href,
            onPress: () => router.push('/director-settings-loyalty-tiers' as any),
          },
          {
            icon: 'star',
            label: 'Reward Catalogue',
            sub: 'Points redemption rewards & vouchers',
            color: BLUE,
            perm: 'rewards',
            href: '/director-settings-rewards' as Href,
            onPress: () => router.push('/director-settings-rewards' as any),
          },
        ],
      },
      {
        label: 'Announcements & Feedback',
        items: [
          {
            icon: 'bell',
            label: 'Push Notifications',
            sub: 'Send to all or segmented customers',
            color: BLUE,
            perm: 'announcements',
            href: '/director-settings-notify' as Href,
            onPress: () => router.push('/director-settings-notify' as any),
          },
          {
            icon: 'clock',
            label: 'Scheduled Notifications',
            sub: 'Queue messages for later delivery',
            color: BLUE,
            perm: 'announcements',
            href: '/director-settings-scheduled-notifications' as Href,
            onPress: () => router.push('/director-settings-scheduled-notifications' as any),
          },
          {
            icon: 'users',
            label: 'Customer Segments',
            sub: 'Target by tier, location or behaviour',
            color: BLUE,
            perm: 'announcements',
            href: '/director-customer-segments' as Href,
            onPress: () => router.push('/director-customer-segments' as any),
          },
          {
            icon: 'message-square',
            label: 'Feedback Inbox',
            sub: 'Star ratings, comments & order reviews',
            color: BLUE,
            perm: 'announcements',
            href: '/director-feedback' as Href,
            onPress: () => router.push('/director-feedback' as any),
          },
        ],
      },
    ],
  },

  // ── REPORTS ────────────────────────────────────────────────────────────────
  {
    key: 'reports',
    label: 'Reports',
    icon: 'bar-chart-2',
    color: BLUE,
    description: 'Unified financial reports, sales analytics, register summaries & exports',
    groups: [
      {
        label: 'Analytics & Exports',
        items: [
          {
            icon: 'dollar-sign',
            label: 'Finance & Reporting Workspace',
            sub: 'Reconciled P&L, tenders, receivables, payroll costs & CSV/XLSX exports',
            color: BLUE,
            perm: 'reports',
            href: '/director-finance' as Href,
            onPress: () => router.push('/director-finance' as any),
          },
          {
            icon: 'bar-chart-2',
            label: 'Sales & Analytics',
            sub: 'Revenue trends, register reports & exports',
            color: BLUE,
            perm: 'reports',
            href: '/director-reports' as Href,
            onPress: () => router.push('/director-reports' as any),
          },
          {
            icon: 'archive',
            label: 'Inventory & Stock',
            sub: 'View & adjust stock on hand and low-stock alerts',
            color: BLUE,
            perm: 'stock',
            href: '/director-inventory' as Href,
            onPress: () => router.push('/director-inventory' as any),
          },
        ],
      },
    ],
  },

  // ── SETTINGS ───────────────────────────────────────────────────────────────
  {
    key: 'settings',
    label: 'Settings',
    icon: 'settings',
    color: BLUE,
    description: 'Stores, delivery, build-a-box, devices & security',
    groups: [
      {
        label: 'Store & Menu Setup',
        items: [
          {
            icon: 'map-pin',
            label: 'Store Locations & QR',
            sub: 'Open status, hours, printers, pickup, geofence & tables',
            color: BLUE,
            perm: 'settings',
            href: '/director-store-locations' as Href,
            onPress: () => router.push('/director-store-locations' as any),
          },
          {
            icon: 'truck',
            label: 'Delivery Settings',
            sub: 'Slots, fee, blackout dates & category eligibility',
            color: BLUE,
            perm: 'settings',
            href: '/director-settings-delivery' as Href,
            onPress: () => router.push('/director-settings-delivery' as any),
          },
          {
            icon: 'package',
            label: 'Build a Box',
            sub: 'Box sizes, prices, exclusions & premium add-ons',
            color: BLUE,
            perm: 'products',
            href: '/director-build-a-box' as Href,
            onPress: () => router.push('/director-build-a-box' as any),
          },
        ],
      },
      {
        label: 'System & Hardware',
        items: [
          {
            icon: 'settings',
            label: 'General Settings',
            sub: 'Store open toggle, daily special, geo-fence & demo accounts',
            color: BLUE,
            href: '/director-settings' as Href,
            onPress: () => router.push('/director-settings' as any),
          },
          {
            icon: 'monitor',
            label: 'POS Devices',
            sub: 'Counter iPad logins, store assignments & permissions',
            color: BLUE,
            directorOnly: true,
            href: { pathname: '/(director)/users', params: { mode: 'pos' } } as unknown as Href,
            onPress: () => router.push({ pathname: '/(director)/users', params: { mode: 'pos' } } as any),
          },
          {
            icon: 'bell',
            label: 'My Notifications',
            sub: 'Control what you get notified about',
            color: BLUE,
            href: '/notification-prefs' as Href,
            onPress: () => router.push('/notification-prefs' as any),
          },
          {
            icon: 'shield',
            label: 'Security Log',
            sub: 'Audit events, login attempts, POS actions & director changes',
            color: BLUE,
            directorOnly: true,
            href: '/director-security-log' as Href,
            onPress: () => router.push('/director-security-log' as any),
          },
        ],
      },
    ],
  },
];

export function buildMoreWorkspaces(
  canSee: (perm: string) => boolean,
  isDirector: boolean,
): MoreWorkspace[] {
  return ALL_MORE_WORKSPACES.map((workspace) => ({
    ...workspace,
    groups: workspace.groups
      .map((group) => ({
        ...group,
        items: group.items.filter((item) => {
          if (item.directorOnly && !isDirector) return false;
          if (item.perm && !canSee(item.perm)) return false;
          return true;
        }),
      }))
      .filter((group) => group.items.length > 0),
  })).filter((workspace) => workspace.groups.length > 0);
}
