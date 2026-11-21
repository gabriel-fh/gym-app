/**
 * The single source of color for TypeScript. `src/global.css` repeats these values as
 * CSS variables for NativeWind; `tokens.test.ts` fails if the two ever drift apart.
 */

export const brand = {
  iron: '#101113',
  chalk: '#F3F1EA',
  /** The signal. It marks state and never carries a letter. */
  ember: '#FF4F1F',
  /** The same hue closed down until near-white text on it reaches 4.4:1. */
  emberDeep: '#D93B12',
  paper: '#F4F2EC',
} as const;

export type ColorSchemeName = 'light' | 'dark';

export type SemanticColors = {
  background: string;
  surface: string;
  surfaceMuted: string;
  border: string;
  text: string;
  textMuted: string;
  accent: string;
  /** Fills that carry text. Never the signal itself. */
  accentFill: string;
  onAccent: string;
  /** The field the one block that matters is painted with. */
  ink: string;
  inkMuted: string;
  onInk: string;
  onInkMuted: string;
  danger: string;
  success: string;
};

/**
 * Ember is the only accent, and it has two jobs that never swap. As `accent` it is a
 * signal: today, progress, the live stroke, always as shape, never under a letter. As
 * `accentFill` it is the closed-down tone that a primary action is painted with, and the
 * text on it is near-white, because ember under black reads as a hazard sign.
 */
export const colors: Record<ColorSchemeName, SemanticColors> = {
  light: {
    background: brand.paper,
    surface: '#FFFFFF',
    surfaceMuted: '#E9E5DB',
    border: '#DCD8CD',
    text: brand.iron,
    textMuted: '#5D5F63',
    accent: brand.ember,
    accentFill: brand.emberDeep,
    onAccent: '#FFF6F2',
    ink: brand.iron,
    inkMuted: '#24272C',
    onInk: brand.chalk,
    onInkMuted: '#9A9CA1',
    danger: '#B42318',
    success: '#15704A',
  },
  dark: {
    background: brand.iron,
    surface: '#1A1C20',
    surfaceMuted: '#24272C',
    border: '#2F3238',
    text: brand.chalk,
    textMuted: '#9A9CA1',
    accent: brand.ember,
    accentFill: brand.emberDeep,
    onAccent: '#FFF6F2',
    ink: '#202329',
    inkMuted: '#2A2E35',
    onInk: brand.chalk,
    onInkMuted: '#9A9CA1',
    danger: '#FF8A7A',
    success: '#5FBF8B',
  },
};

/**
 * Archivo. A grotesque drawn for signage and for small text, which is the two jobs this
 * app has: a count read from the floor at a metre and a half, and a table of settings
 * read in the hand. Its figures are lining, tabular and open, where a display grotesque
 * turns the 1 and the G into ornament.
 */
export const fontFamily = {
  regular: 'Archivo_400Regular',
  medium: 'Archivo_500Medium',
  semibold: 'Archivo_600SemiBold',
  bold: 'Archivo_700Bold',
} as const;

export const radius = {
  /** Inputs, rows and blocks. */
  sm: 6,
  /** Cards and the primary action. */
  md: 12,
  /** The widest a surface goes; nothing in the app is a blob. */
  lg: 16,
  /** Chips, day cells and counters only, never a full-width control. */
  full: 999,
} as const;

/**
 * Five steps, far enough apart that the eye never has to measure: 56, 28, 19, 16, 13.
 * The display step is for one thing per screen, always a count. Nothing in the app sets
 * a size outside this table.
 */
export const typeScale = {
  display: { size: 56, lineHeight: 58, tracking: -2.2 },
  title: { size: 28, lineHeight: 32, tracking: -0.8 },
  headline: { size: 19, lineHeight: 25, tracking: -0.3 },
  body: { size: 16, lineHeight: 23, tracking: -0.1 },
  caption: { size: 13, lineHeight: 18, tracking: 0 },
} as const;

/** Touch targets in the session screen never go below this. */
export const minTouchTarget = 56;

export function toRgbTriplet(hex: string): string {
  const value = hex.replace('#', '');
  const red = Number.parseInt(value.slice(0, 2), 16);
  const green = Number.parseInt(value.slice(2, 4), 16);
  const blue = Number.parseInt(value.slice(4, 6), 16);
  return `${red} ${green} ${blue}`;
}

/** `background` becomes `--color-background`, `surfaceMuted` becomes `--color-surface-muted`. */
export function toCssVariableName(token: string): string {
  return `--color-${token.replace(/[A-Z]/g, (letter) => `-${letter.toLowerCase()}`)}`;
}
