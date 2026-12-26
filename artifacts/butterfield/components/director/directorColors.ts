// Values mirror ./kit/theme.ts (the single Director palette).
export const BG          = '#F4F6F9';
export const CARD        = '#FFFFFF';
export const BLUE        = '#087EA8';
export const NAVY        = '#10253F';
export const TEXT        = '#14273B';
export const MUTED       = '#657387';
export const BORDER      = '#E5EAF0';
export const BORD        = '#E5EAF0';
export const GREEN       = '#067647';
export const AMBER       = '#B54708';
export const RED         = '#B42318';
export const PURPLE      = '#8B5CF6';
export const PINK        = '#EC4899';
export const TEAL        = '#06B6D4';
export const ROSE        = '#F43F5E';
export const GOLD        = '#C9A84C';
export const GLASS_BG    = CARD;
export const GLASS_BORDER= BORDER;
export const GLASS_SHADOW = {
  shadowColor: '#000', shadowOffset: { width: 0, height: 1 },
  shadowOpacity: 0.04, shadowRadius: 8, elevation: 1,
} as const;

export const RADIUS_SM   = 12;
export const RADIUS_MD   = 16;
export const RADIUS_LG   = 20;

export const CHIP_ACTIVE = {
  height: 34, borderRadius: 17, backgroundColor: '#10253F',
  paddingHorizontal: 14, alignItems: 'center' as const, justifyContent: 'center' as const,
};

export const CHIP_INACTIVE = {
  height: 34, borderRadius: 17, backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: '#DCE3EB',
  paddingHorizontal: 14, alignItems: 'center' as const, justifyContent: 'center' as const,
};

export const CHIP_LABEL_ACTIVE   = { fontSize: 13, fontWeight: '600' as const, color: '#FFFFFF' };
export const CHIP_LABEL_INACTIVE = { fontSize: 13, fontWeight: '600' as const, color: TEXT };
