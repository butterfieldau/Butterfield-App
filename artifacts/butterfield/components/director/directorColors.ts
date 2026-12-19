// ── Canonical Administrative Design Tokens ───────────────────────────────────
// Single source of truth for all administrative/management surfaces across
// mobile (Director/Manager screens) and web (Butterfield Director Portal).
// Customer-facing screens use their own theme and do not import this module.

// ── Core Flat Token Exports (backwards-compatible) ───────────────────────────
export const BG           = '#F2F2F7';
export const CARD         = '#FFFFFF';
export const BLUE         = '#007AFF';
export const NAVY         = '#1A2B4A';
export const TEXT         = '#1C1C1E';
export const MUTED        = '#8E8E93';
export const BORDER       = '#E5E7EB';
export const BORD         = '#E5E7EB';
export const GREEN        = '#34C759';
export const AMBER        = '#F59E0B';
export const RED          = '#FF3B30';
export const PURPLE       = '#8B5CF6';
export const PINK         = '#EC4899';
export const TEAL         = '#06B6D4';
export const ROSE         = '#F43F5E';
export const GOLD         = '#C9A84C';

export const GLASS_BG     = CARD;
export const GLASS_BORDER = BORDER;
export const GLASS_SHADOW = {
  shadowColor: '#000',
  shadowOffset: { width: 0, height: 1 },
  shadowOpacity: 0.04,
  shadowRadius: 8,
  elevation: 1,
} as const;

export const RADIUS_SM    = 12;
export const RADIUS_MD    = 16;
export const RADIUS_LG    = 20;

export const CHIP_ACTIVE = {
  height: 34,
  borderRadius: 17,
  backgroundColor: '#000',
  paddingHorizontal: 14,
  alignItems: 'center' as const,
  justifyContent: 'center' as const,
};

export const CHIP_INACTIVE = {
  height: 34,
  borderRadius: 17,
  backgroundColor: '#F1F5F9',
  paddingHorizontal: 14,
  alignItems: 'center' as const,
  justifyContent: 'center' as const,
};

export const CHIP_LABEL_ACTIVE   = { fontSize: 13, fontWeight: '600' as const, color: '#FFFFFF' };
export const CHIP_LABEL_INACTIVE = { fontSize: 13, fontWeight: '600' as const, color: TEXT };

// ── Brand & Neutral Palette ──────────────────────────────────────────────────
export const BRAND_BLUE        = '#1493FF';
export const BRAND_BLUE_HOVER  = '#047EEA';
export const BRAND_BLUE_DARK   = '#0056CC';
export const BRAND_BLUE_SOFT   = '#EAF4FF';
export const BRAND_BLUE_TINT   = '#F1F6FB';
export const BRAND_BLUE_BORDER = '#BFDBFE';
export const BRAND_BLUE_RING   = 'rgba(20, 147, 255, 0.25)';

export const ADMIN_COLORS = {
  // Brand accents (Butterfield Blue + Navy)
  brand:         BRAND_BLUE,
  brandHover:    BRAND_BLUE_HOVER,
  brandDark:     BRAND_BLUE_DARK,
  brandSoft:     BRAND_BLUE_SOFT,
  brandTint:     BRAND_BLUE_TINT,
  brandBorder:   BRAND_BLUE_BORDER,
  brandRing:     BRAND_BLUE_RING,
  brandKicker:   '#5589BD',
  navy:          NAVY,
  navySoft:      '#34465E',

  // Neutral canvases & surfaces
  canvas:        BG,
  webCanvas:     '#F5F8FD',
  surface:       CARD,
  surfaceSubtle: '#F8FAFC',
  surfaceMuted:  '#F1F5F9',
  surfaceInput:  '#F9FBFD',
  surfaceSidebar:'#FBFDFF',
  surfaceOverlay:'rgba(19, 39, 68, 0.35)',

  // Borders & hairlines
  borderSubtle:  '#EDF1F6',
  border:        BORDER,
  webBorder:     '#E6EBF2',
  borderStrong:  '#D1D5DB',
  borderFocus:   '#80C0F5',

  // Typography / ink hierarchy
  ink:           TEXT,
  inkNavy:       NAVY,
  inkSecondary:  '#536276',
  inkMuted:      '#6B7280',
  inkSubtle:     MUTED,
  inkFaint:      '#9CA3AF',
  inkOnBrand:    '#FFFFFF',

  // Semantic accents
  success:       GREEN,
  successText:   '#15803D',
  successBg:     '#ECFDF5',
  successBorder: '#BBF7D0',

  warning:       AMBER,
  warningText:   '#B45309',
  warningBg:     '#FFFBEB',
  warningBorder: '#FDE68A',

  danger:        RED,
  dangerText:    '#B91C1C',
  dangerBg:      '#FEF2F2',
  dangerBorder:  '#FECACA',

  info:          BRAND_BLUE,
  infoText:      '#0369A1',
  infoBg:        BRAND_BLUE_SOFT,
  infoBorder:    '#BFDBFE',

  purple:        PURPLE,
  purpleText:    '#6D28D9',
  purpleBg:      '#F5F3FF',
  purpleBorder:  '#DDD6FE',

  neutralText:   '#4B5563',
  neutralBg:     '#F3F4F6',
  neutralBorder: '#E5E7EB',
} as const;

// ── Typography Scale & Weights ───────────────────────────────────────────────
export const ADMIN_FONT_WEIGHTS = {
  regular:   '400' as const,
  medium:    '500' as const,
  semibold:  '600' as const,
  bold:      '700' as const,
  extrabold: '800' as const,
};

export const ADMIN_FONT_FAMILY = {
  sans:    '-apple-system, BlinkMacSystemFont, "SF Pro Text", "Segoe UI", sans-serif',
  display: '-apple-system, BlinkMacSystemFont, "SF Pro Display", "Segoe UI", sans-serif',
  mono:    'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace',
} as const;

export const ADMIN_TYPOGRAPHY = {
  display: {
    fontSize: 32,
    lineHeight: 38,
    fontWeight: ADMIN_FONT_WEIGHTS.bold,
    letterSpacing: -0.6,
    color: TEXT,
  },
  pageTitle: {
    fontSize: 24,
    lineHeight: 30,
    fontWeight: ADMIN_FONT_WEIGHTS.bold,
    letterSpacing: -0.5,
    color: NAVY,
  },
  sectionTitle: {
    fontSize: 16,
    lineHeight: 22,
    fontWeight: ADMIN_FONT_WEIGHTS.semibold,
    letterSpacing: -0.2,
    color: TEXT,
  },
  cardTitle: {
    fontSize: 15,
    lineHeight: 20,
    fontWeight: ADMIN_FONT_WEIGHTS.semibold,
    color: TEXT,
  },
  body: {
    fontSize: 14,
    lineHeight: 20,
    fontWeight: ADMIN_FONT_WEIGHTS.regular,
    color: TEXT,
  },
  bodyStrong: {
    fontSize: 14,
    lineHeight: 20,
    fontWeight: ADMIN_FONT_WEIGHTS.semibold,
    color: TEXT,
  },
  label: {
    fontSize: 12,
    lineHeight: 16,
    fontWeight: ADMIN_FONT_WEIGHTS.semibold,
    color: ADMIN_COLORS.inkSecondary,
  },
  caption: {
    fontSize: 12,
    lineHeight: 16,
    fontWeight: ADMIN_FONT_WEIGHTS.regular,
    color: ADMIN_COLORS.inkMuted,
  },
  overline: {
    fontSize: 11,
    lineHeight: 14,
    fontWeight: ADMIN_FONT_WEIGHTS.bold,
    letterSpacing: 1.1,
    textTransform: 'uppercase' as const,
    color: ADMIN_COLORS.inkMuted,
  },
  kpiValue: {
    fontSize: 28,
    lineHeight: 34,
    fontWeight: ADMIN_FONT_WEIGHTS.bold,
    letterSpacing: -0.5,
    color: TEXT,
  },
  kpiLabel: {
    fontSize: 12,
    lineHeight: 16,
    fontWeight: ADMIN_FONT_WEIGHTS.medium,
    color: ADMIN_COLORS.inkMuted,
  },
  badge: {
    fontSize: 11,
    lineHeight: 14,
    fontWeight: ADMIN_FONT_WEIGHTS.bold,
    letterSpacing: 0.2,
  },
} as const;

// ── Spacing Scale (4px base grid) ────────────────────────────────────────────
export const ADMIN_SPACING = {
  xxs:   2,
  xs:    4,
  sm:    8,
  md:    12,
  lg:    16,
  xl:    20,
  xxl:   24,
  xxxl:  32,
  pageX: 28,
  pageY: 24,
} as const;

// ── Border Radii ─────────────────────────────────────────────────────────────
export const ADMIN_RADII = {
  xs:   6,
  sm:   8,
  md:   12,
  lg:   16,
  xl:   20,
  pill: 999,
} as const;

// ── Elevation & Shadows ──────────────────────────────────────────────────────
export const ADMIN_SHADOWS = {
  none: {
    shadowColor: 'transparent',
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0,
    shadowRadius: 0,
    elevation: 0,
  },
  sm: {
    shadowColor: NAVY,
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.04,
    shadowRadius: 6,
    elevation: 1,
  },
  md: {
    shadowColor: NAVY,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.06,
    shadowRadius: 10,
    elevation: 2,
  },
  lg: {
    shadowColor: NAVY,
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.1,
    shadowRadius: 24,
    elevation: 6,
  },
} as const;

// ── Semantic Status Badge Palettes ───────────────────────────────────────────
export type StatusBadgeTone =
  | 'neutral'
  | 'brand'
  | 'info'
  | 'success'
  | 'warning'
  | 'danger'
  | 'purple';

export interface StatusBadgeStyle {
  bg: string;
  border: string;
  text: string;
  dot: string;
}

export const STATUS_BADGE_TONES: Record<StatusBadgeTone, StatusBadgeStyle> = {
  neutral: {
    bg:     ADMIN_COLORS.neutralBg,
    border: ADMIN_COLORS.neutralBorder,
    text:   ADMIN_COLORS.neutralText,
    dot:    '#6B7280',
  },
  brand: {
    bg:     ADMIN_COLORS.brandSoft,
    border: ADMIN_COLORS.brandBorder,
    text:   ADMIN_COLORS.brandDark,
    dot:    BRAND_BLUE,
  },
  info: {
    bg:     ADMIN_COLORS.infoBg,
    border: ADMIN_COLORS.infoBorder,
    text:   ADMIN_COLORS.infoText,
    dot:    BRAND_BLUE,
  },
  success: {
    bg:     ADMIN_COLORS.successBg,
    border: ADMIN_COLORS.successBorder,
    text:   ADMIN_COLORS.successText,
    dot:    GREEN,
  },
  warning: {
    bg:     ADMIN_COLORS.warningBg,
    border: ADMIN_COLORS.warningBorder,
    text:   ADMIN_COLORS.warningText,
    dot:    AMBER,
  },
  danger: {
    bg:     ADMIN_COLORS.dangerBg,
    border: ADMIN_COLORS.dangerBorder,
    text:   ADMIN_COLORS.dangerText,
    dot:    RED,
  },
  purple: {
    bg:     ADMIN_COLORS.purpleBg,
    border: ADMIN_COLORS.purpleBorder,
    text:   ADMIN_COLORS.purpleText,
    dot:    PURPLE,
  },
};

export type StatusBadgeDomain = 'order' | 'payment' | 'shift' | 'account';

interface DomainStatusMeta {
  tone: StatusBadgeTone;
  label: string;
}

export const ORDER_STATUS_BADGES: Record<string, DomainStatusMeta> = {
  pending:          { tone: 'warning', label: 'Pending' },
  received:         { tone: 'warning', label: 'Received' },
  preparing:        { tone: 'info',    label: 'Preparing' },
  being_prepared:   { tone: 'info',    label: 'Preparing' },
  processing:       { tone: 'info',    label: 'Processing' },
  ready:            { tone: 'success', label: 'Ready' },
  ready_for_pickup: { tone: 'success', label: 'Ready' },
  dispatched:       { tone: 'brand',   label: 'Dispatched' },
  delivered:        { tone: 'success', label: 'Delivered' },
  completed:        { tone: 'purple',  label: 'Completed' },
  accepted:         { tone: 'info',    label: 'Accepted' },
  scheduled:        { tone: 'purple',  label: 'Scheduled' },
  cancelled:        { tone: 'danger',  label: 'Cancelled' },
  refunded:         { tone: 'danger',  label: 'Refunded' },
};

export const PAYMENT_STATUS_BADGES: Record<string, DomainStatusMeta> = {
  paid:      { tone: 'success', label: 'Paid' },
  unpaid:    { tone: 'warning', label: 'Unpaid' },
  pending:   { tone: 'warning', label: 'Pending' },
  overdue:   { tone: 'danger',  label: 'Overdue' },
  partial:   { tone: 'info',    label: 'Partial' },
  refunded:  { tone: 'purple',  label: 'Refunded' },
  failed:    { tone: 'danger',  label: 'Failed' },
  void:      { tone: 'neutral', label: 'Void' },
};

export const SHIFT_STATUS_BADGES: Record<string, DomainStatusMeta> = {
  confirmed:   { tone: 'success', label: 'Confirmed' },
  pending:     { tone: 'warning', label: 'Pending' },
  unconfirmed: { tone: 'warning', label: 'Unconfirmed' },
  clocked_in:  { tone: 'brand',   label: 'Clocked In' },
  completed:   { tone: 'info',    label: 'Completed' },
  approved:    { tone: 'success', label: 'Approved' },
  rejected:    { tone: 'danger',  label: 'Rejected' },
  missed:      { tone: 'danger',  label: 'Missed' },
  cancelled:   { tone: 'neutral', label: 'Cancelled' },
};

export const ACCOUNT_STATUS_BADGES: Record<string, DomainStatusMeta> = {
  active:    { tone: 'success', label: 'Active' },
  approved:  { tone: 'success', label: 'Approved' },
  pending:   { tone: 'warning', label: 'Pending' },
  suspended: { tone: 'danger',  label: 'Suspended' },
  inactive:  { tone: 'neutral', label: 'Inactive' },
  rejected:  { tone: 'danger',  label: 'Rejected' },
  director:  { tone: 'brand',   label: 'Director' },
  master:    { tone: 'purple',  label: 'Master' },
  manager:   { tone: 'info',    label: 'Manager' },
  staff:     { tone: 'neutral', label: 'Staff' },
  wholesale: { tone: 'info',    label: 'Wholesale' },
};

const DOMAIN_MAPS: Record<StatusBadgeDomain, Record<string, DomainStatusMeta>> = {
  order:   ORDER_STATUS_BADGES,
  payment: PAYMENT_STATUS_BADGES,
  shift:   SHIFT_STATUS_BADGES,
  account: ACCOUNT_STATUS_BADGES,
};

function formatStatusFallback(raw: string): string {
  return raw
    .trim()
    .replace(/[_-]+/g, ' ')
    .replace(/\b\w/g, (ch) => ch.toUpperCase());
}

export function resolveStatusBadge(
  status: string,
  domain?: StatusBadgeDomain,
): StatusBadgeStyle & { tone: StatusBadgeTone; label: string } {
  const key = status.trim().toLowerCase().replace(/[\s-]+/g, '_');
  const meta = domain
    ? DOMAIN_MAPS[domain][key]
    : (ORDER_STATUS_BADGES[key]
      ?? PAYMENT_STATUS_BADGES[key]
      ?? SHIFT_STATUS_BADGES[key]
      ?? ACCOUNT_STATUS_BADGES[key]);

  const tone: StatusBadgeTone = meta?.tone ?? 'neutral';
  const label = meta?.label ?? formatStatusFallback(status);
  return { ...STATUS_BADGE_TONES[tone], tone, label };
}

// ── Web Director Portal CSS Custom Properties (Single Source of Truth) ───────
export const ADMIN_CSS_VARIABLES: Record<string, string> = {
  // Brand & accents
  '--bf-blue':             BRAND_BLUE,
  '--bf-blue-hover':       BRAND_BLUE_HOVER,
  '--bf-blue-dark':        BRAND_BLUE_DARK,
  '--bf-blue-soft':        BRAND_BLUE_SOFT,
  '--bf-blue-tint':        BRAND_BLUE_TINT,
  '--bf-blue-border':      BRAND_BLUE_BORDER,
  '--bf-blue-ring':        BRAND_BLUE_RING,
  '--bf-kicker':           ADMIN_COLORS.brandKicker,
  '--bf-navy':             NAVY,
  '--bf-navy-soft':        ADMIN_COLORS.navySoft,

  // Surfaces & borders
  '--bf-canvas':           ADMIN_COLORS.webCanvas,
  '--bf-surface':          ADMIN_COLORS.surface,
  '--bf-surface-subtle':   ADMIN_COLORS.surfaceSubtle,
  '--bf-surface-muted':    ADMIN_COLORS.surfaceMuted,
  '--bf-surface-input':    ADMIN_COLORS.surfaceInput,
  '--bf-surface-sidebar':  ADMIN_COLORS.surfaceSidebar,
  '--bf-surface-glass':    'rgba(255, 255, 255, 0.93)',
  '--bf-line':             ADMIN_COLORS.webBorder,
  '--bf-line-subtle':      ADMIN_COLORS.borderSubtle,
  '--bf-line-strong':      ADMIN_COLORS.borderStrong,
  '--bf-line-focus':       ADMIN_COLORS.borderFocus,

  // Ink / typography colours
  '--bf-ink':              ADMIN_COLORS.inkNavy,
  '--bf-ink-strong':       ADMIN_COLORS.ink,
  '--bf-ink-secondary':    ADMIN_COLORS.inkSecondary,
  '--bf-ink-muted':        ADMIN_COLORS.inkMuted,
  '--bf-ink-subtle':       ADMIN_COLORS.inkSubtle,
  '--bf-ink-faint':        ADMIN_COLORS.inkFaint,

  // Semantic states
  '--bf-success':          ADMIN_COLORS.success,
  '--bf-success-text':     ADMIN_COLORS.successText,
  '--bf-success-bg':       ADMIN_COLORS.successBg,
  '--bf-success-border':   ADMIN_COLORS.successBorder,
  '--bf-warning':          ADMIN_COLORS.warning,
  '--bf-warning-text':     ADMIN_COLORS.warningText,
  '--bf-warning-bg':       ADMIN_COLORS.warningBg,
  '--bf-warning-border':   ADMIN_COLORS.warningBorder,
  '--bf-danger':           ADMIN_COLORS.danger,
  '--bf-danger-text':      ADMIN_COLORS.dangerText,
  '--bf-danger-bg':        ADMIN_COLORS.dangerBg,
  '--bf-danger-border':    ADMIN_COLORS.dangerBorder,
  '--bf-info-text':        ADMIN_COLORS.infoText,
  '--bf-info-bg':          ADMIN_COLORS.infoBg,
  '--bf-info-border':      ADMIN_COLORS.infoBorder,

  // Typography
  '--bf-font-sans':        ADMIN_FONT_FAMILY.sans,
  '--bf-font-display':     ADMIN_FONT_FAMILY.display,
  '--bf-font-mono':        ADMIN_FONT_FAMILY.mono,

  // Radii
  '--bf-radius-xs':        `${ADMIN_RADII.xs}px`,
  '--bf-radius-sm':        `${ADMIN_RADII.sm}px`,
  '--bf-radius-md':        `${ADMIN_RADII.md}px`,
  '--bf-radius-lg':        `${ADMIN_RADII.lg}px`,
  '--bf-radius-xl':        `${ADMIN_RADII.xl}px`,
  '--bf-radius-pill':      `${ADMIN_RADII.pill}px`,

  // Spacing
  '--bf-space-xs':         `${ADMIN_SPACING.xs}px`,
  '--bf-space-sm':         `${ADMIN_SPACING.sm}px`,
  '--bf-space-md':         `${ADMIN_SPACING.md}px`,
  '--bf-space-lg':         `${ADMIN_SPACING.lg}px`,
  '--bf-space-xl':         `${ADMIN_SPACING.xl}px`,
  '--bf-space-xxl':        `${ADMIN_SPACING.xxl}px`,
  '--bf-space-page-x':     `${ADMIN_SPACING.pageX}px`,
  '--bf-space-page-y':     `${ADMIN_SPACING.pageY}px`,

  // Elevation
  '--bf-shadow-card':      '0 2px 6px rgba(26, 43, 74, 0.03)',
  '--bf-shadow-elevated':  '0 18px 55px rgba(32, 56, 88, 0.05), 0 2px 8px rgba(32, 56, 88, 0.03)',
};

export function generatePortalTokenCss(): string {
  const declarations = Object.entries(ADMIN_CSS_VARIABLES)
    .map(([key, value]) => `  ${key}: ${value};`)
    .join('\n');
  return `/* Auto-derived from artifacts/butterfield/components/director/directorColors.ts */\nhtml[data-butterfield-portal] {\n${declarations}\n}\n`;
}
