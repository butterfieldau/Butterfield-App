// Light "Command Center" theme tokens — scoped to the Director Orders screen
// (App Orders / Wholesale / POS Terminal tabs) ONLY.
// Derives from the canonical administrative token module `./directorColors.ts`
// so Orders stays aligned with the unified administrative palette.

import {
  ADMIN_COLORS,
  AMBER as ADMIN_AMBER,
  BG as ADMIN_BG,
  BLUE as ADMIN_BLUE,
  BORDER as ADMIN_BORDER,
  BRAND_BLUE_DARK,
  CARD as ADMIN_CARD,
  GREEN as ADMIN_GREEN,
  RED as ADMIN_RED,
  TEXT as ADMIN_TEXT,
} from './directorColors';

export const BG = ADMIN_BG;
export const HEADER_BG = ADMIN_CARD;
export const SURFACE = ADMIN_CARD;
export const SURFACE_RAISED = ADMIN_COLORS.surfaceSubtle;
export const BORDER = ADMIN_BORDER;

export const TEXT = ADMIN_TEXT;
export const TEXT_MUTED = ADMIN_COLORS.inkMuted;
export const TEXT_FAINT = ADMIN_COLORS.inkFaint;

export const BRAND = ADMIN_BLUE;
export const BRAND_DARK = BRAND_BLUE_DARK;
export const BRAND_DIM = 'rgba(0, 122, 255, 0.12)';
export const BRAND_TEXT_ON = ADMIN_COLORS.inkOnBrand;

export const GREEN = ADMIN_GREEN;
export const GREEN_DIM = 'rgba(52, 199, 89, 0.12)';
export const AMBER = ADMIN_AMBER;
export const AMBER_DIM = 'rgba(245, 158, 11, 0.12)';
export const RED = ADMIN_RED;
export const RED_DIM = 'rgba(255, 59, 48, 0.12)';
export const BLUE = ADMIN_BLUE;
export const BLUE_DIM = 'rgba(0, 122, 255, 0.12)';
export const PURPLE = '#AF52DE';
export const PURPLE_DIM = 'rgba(175, 82, 222, 0.12)';
