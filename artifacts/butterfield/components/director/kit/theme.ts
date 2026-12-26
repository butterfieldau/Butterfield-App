// The single Director palette and shape tokens. Every other Director colour file re-exports from here.
export const BG = '#F4F6F9';
export const CARD = '#FFFFFF';
export const RAISED = '#FBFCFD';
export const NAVY = '#10253F';
export const TEXT = '#14273B';
export const MUTED = '#657387';
export const FAINT = '#8894A2';
export const BORDER = '#E5EAF0';
export const DIVIDER = '#EDF0F4';
export const TRACK = '#E6EBF1';
export const BLUE = '#087EA8';
export const SKY = '#00ADEE';
export const BLUE_SOFT = '#E0F5FD';
export const GREEN = '#067647';
export const GREEN_ON = '#12A97A';
export const GREEN_SOFT = '#E3F7EC';
export const AMBER = '#B54708';
export const AMBER_SOFT = '#FEF3E2';
export const RED = '#B42318';
export const RED_SOFT = '#FCEBE7';
export const NAVY_SOFT = '#E8EDF5';

export const TONES = {
  blue: [BLUE, BLUE_SOFT], green: [GREEN, GREEN_SOFT], amber: [AMBER, AMBER_SOFT],
  red: [RED, RED_SOFT], navy: [NAVY, NAVY_SOFT],
} as const;
export type Tone = keyof typeof TONES;

export const RADIUS = { control: 13, button: 16, card: 22, hero: 26, pill: 999 } as const;
export const SHADOW = {
  shadowColor: NAVY, shadowOpacity: 0.05, shadowRadius: 14,
  shadowOffset: { width: 0, height: 6 }, elevation: 1,
} as const;
