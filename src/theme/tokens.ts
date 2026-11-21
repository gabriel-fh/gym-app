/**
 * The single source of color for TypeScript. `src/global.css` repeats these values as
 * CSS variables for NativeWind; `tokens.test.ts` fails if the two ever drift apart.
 */

export const brand = {
  iron: '#101113',
  chalk: '#F3F1EA',
  /**
   * The signal. It marks state and never carries a letter.
   *
   * It was `#FF4F1F`, at saturation 100, which measured 2.95:1 on the light ground,
   * under the 3:1 a non-text element needs, and 5.75:1 on the dark one, where it
   * glowed. One value cannot be weak in one theme and hot in the other, so the
   * chroma came down to 69 and it now reads 3.5:1 light and 4.8:1 dark.
   */
  ember: '#D9562E',
  /** The same hue closed down until near-white text on it reaches 4.8:1. */
  emberDeep: '#BF4428',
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
  danger: string;
  success: string;
};

/**
 * Ember is the only accent, and it has two jobs that never swap. As `accent` it is a
 * signal: today, progress, the live stroke, always as shape, never under a letter. As
 * `accentFill` it is the closed-down tone that carries near-white text at 4.4:1.
 */
export const colors: Record<ColorSchemeName, SemanticColors> = {
  light: {
    // Near white, not white: the cards are the white things and they have to lift off
    // something. Taken from the Reacticx settings blocks, which get this exactly right.
    background: '#F2F2F7',
    surface: '#FFFFFF',
    surfaceMuted: '#E8E8ED',
    border: '#DCDCE2',
    text: '#111114',
    textMuted: '#6D6D73',
    accent: brand.ember,
    accentFill: brand.emberDeep,
    onAccent: '#FFF6F2',
    danger: '#D92D20',
    success: '#127A46',
  },
  dark: {
    background: brand.iron,
    surface: '#1B1C20',
    surfaceMuted: '#26272D',
    border: '#303138',
    text: brand.chalk,
    textMuted: '#9A9BA1',
    accent: brand.ember,
    accentFill: brand.emberDeep,
    onAccent: '#FFF6F2',
    danger: '#FF8A7A',
    success: '#5FBF8B',
  },
};

export const fontFamily = {
  regular: 'Archivo_400Regular',
  medium: 'Archivo_500Medium',
  semibold: 'Archivo_600SemiBold',
  bold: 'Archivo_700Bold',
} as const;

export const radius = {
  /** Inputs, rows and small blocks. */
  sm: 8,
  /** Controls and the primary action. */
  md: 14,
  /** Cards. */
  lg: 20,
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
  headline: { size: 18, lineHeight: 24, tracking: -0.4 },
  body: { size: 16, lineHeight: 22, tracking: -0.3 },
  caption: { size: 13, lineHeight: 18, tracking: -0.1 },
} as const;

/** Touch targets in the session screen never go below this. */
export const minTouchTarget = 56;

/**
 * The tab bar floats: it clears the bottom edge and both sides. A page ends
 * `tabBarHeight` above its own end, and the device's bottom inset is added on top of
 * that, both under the bar and under the page.
 */
export const tabBarRowHeight = 62;
export const tabBarGap = 12;
export const tabBarInset = 16;
export const tabBarHeight = tabBarRowHeight + tabBarGap;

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
