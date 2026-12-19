import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  ADMIN_COLORS,
  ADMIN_CSS_VARIABLES,
  ADMIN_RADII,
  ADMIN_SHADOWS,
  ADMIN_SPACING,
  ADMIN_TYPOGRAPHY,
  ACCOUNT_STATUS_BADGES,
  BRAND_BLUE,
  ORDER_STATUS_BADGES,
  PAYMENT_STATUS_BADGES,
  SHIFT_STATUS_BADGES,
  STATUS_BADGE_TONES,
  generatePortalTokenCss,
  resolveStatusBadge,
} from '@/components/director/directorColors';
import { buildPortalTokenCss } from '../scripts/prepare-visual-theme.mjs';

const workspace = path.resolve(import.meta.dirname, '../../..');
const runtime = path.join(workspace, 'generated-artifacts/director-runtime');
const read = (file: string) => readFileSync(file, 'utf8');

describe('centralised administrative design system', () => {
  it('exposes complete canonical tokens for colours, typography, spacing, radii and shadows', () => {
    expect(ADMIN_COLORS.brand).toBe(BRAND_BLUE);
    expect(ADMIN_COLORS.webCanvas).toBe('#F5F8FD');
    expect(ADMIN_COLORS.navy).toBe('#1A2B4A');
    expect(ADMIN_TYPOGRAPHY.pageTitle.fontSize).toBeGreaterThan(ADMIN_TYPOGRAPHY.sectionTitle.fontSize);
    expect(ADMIN_TYPOGRAPHY.sectionTitle.fontSize).toBeGreaterThan(ADMIN_TYPOGRAPHY.body.fontSize);
    expect(ADMIN_SPACING.xs).toBeLessThan(ADMIN_SPACING.sm);
    expect(ADMIN_SPACING.sm).toBeLessThan(ADMIN_SPACING.md);
    expect(ADMIN_SPACING.md).toBeLessThan(ADMIN_SPACING.lg);
    expect(ADMIN_RADII.sm).toBeLessThan(ADMIN_RADII.md);
    expect(ADMIN_RADII.md).toBeLessThan(ADMIN_RADII.lg);
    expect(ADMIN_SHADOWS.sm.elevation).toBeLessThan(ADMIN_SHADOWS.lg.elevation);
  });

  it('provides semantic badge palettes for order, payment, shift and account statuses', () => {
    expect(Object.keys(STATUS_BADGE_TONES)).toEqual(
      expect.arrayContaining(['neutral', 'brand', 'info', 'success', 'warning', 'danger', 'purple']),
    );
    expect(Object.keys(ORDER_STATUS_BADGES).length).toBeGreaterThanOrEqual(8);
    expect(Object.keys(PAYMENT_STATUS_BADGES).length).toBeGreaterThanOrEqual(5);
    expect(Object.keys(SHIFT_STATUS_BADGES).length).toBeGreaterThanOrEqual(5);
    expect(Object.keys(ACCOUNT_STATUS_BADGES).length).toBeGreaterThanOrEqual(5);

    expect(resolveStatusBadge('being_prepared', 'order')).toMatchObject({ tone: 'info', label: 'Preparing' });
    expect(resolveStatusBadge('overdue', 'payment')).toMatchObject({ tone: 'danger', label: 'Overdue' });
    expect(resolveStatusBadge('clocked_in', 'shift')).toMatchObject({ tone: 'brand', label: 'Clocked In' });
    expect(resolveStatusBadge('active', 'account')).toMatchObject({ tone: 'success', label: 'Active' });
    expect(resolveStatusBadge('custom_state')).toMatchObject({ tone: 'neutral', label: 'Custom State' });
  });

  it('derives Director Portal web CSS variables from canonical tokens without !important overrides', async () => {
    const generated = await buildPortalTokenCss();
    expect(generated).toBe(generatePortalTokenCss());
    expect(generated).toContain(`--bf-blue: ${ADMIN_CSS_VARIABLES['--bf-blue']};`);
    expect(generated).toContain(`--bf-canvas: ${ADMIN_CSS_VARIABLES['--bf-canvas']};`);
    expect(generated).toContain(`--bf-line: ${ADMIN_CSS_VARIABLES['--bf-line']};`);

    const stagedTokens = read(path.join(runtime, 'portal-tokens.css'));
    expect(stagedTokens).toBe(generated);

    const portalTheme = read(path.join(workspace, 'artifacts/director-portal/runtime/portal-theme.css'));
    const portalShell = read(path.join(workspace, 'artifacts/director-portal/runtime/portal-shell.css'));
    expect(portalTheme).not.toContain('!important');
    expect(portalShell).not.toContain('!important');
    expect(portalShell).toContain('--bf-portal-blue: var(--bf-blue);');
    expect(portalShell).toContain('--bf-portal-line: var(--bf-line);');
    expect(portalShell).toContain('--bf-portal-canvas: var(--bf-canvas);');
    expect(portalShell).not.toContain('#168cff');
  });

  it('eliminates the duplicate root StatCard and exports all shared administrative primitives', () => {
    expect(existsSync(path.join(workspace, 'artifacts/butterfield/components/StatCard.tsx'))).toBe(false);
    expect(existsSync(path.join(workspace, 'artifacts/butterfield/components/director/StatCard.tsx'))).toBe(true);

    const primitivesBarrel = read(path.join(workspace, 'artifacts/butterfield/components/director/primitives/index.ts'));
    const directorBarrel = read(path.join(workspace, 'artifacts/butterfield/components/director/index.ts'));
    expect(directorBarrel).toContain("export * from './primitives';");

    for (const primitive of [
      'AdminPageHeader',
      'AdminSectionHeading',
      'AdminCard',
      'AdminButton',
      'AdminSegmentedControl',
      'AdminSearchFilterBar',
      'AdminStatusBadge',
      'AdminDataTable',
      'AdminListRow',
      'AdminFieldLabel',
      'AdminTextInput',
      'AdminSwitchRow',
      'AdminFormSection',
      'AdminModalSheet',
      'AdminLoadingState',
      'AdminErrorState',
      'AdminEmptyState',
    ]) {
      expect(primitivesBarrel).toContain(primitive);
    }
  });
});
