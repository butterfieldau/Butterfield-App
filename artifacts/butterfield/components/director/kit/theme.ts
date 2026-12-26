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
export const BLUE = '#00ADEE';
export const SKY = '#00ADEE';
export const BLUE_SOFT = '#DDF4FD';
export const GREEN = '#00945A';
export const GREEN_ON = '#00B873';
export const GREEN_SOFT = '#DBF7E8';
export const AMBER = '#E86F00';
export const AMBER_SOFT = '#FFF0DB';
export const RED = '#D2000D';
export const RED_SOFT = '#FDE5E7';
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
