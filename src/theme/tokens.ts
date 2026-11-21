/**
 * The single source of color for TypeScript. `src/global.css` repeats these values as
 * CSS variables for NativeWind; `tokens.test.ts` fails if the two ever drift apart.
 */

export const brand = {
  iron: '#101113',
  chalk: '#F3F1EA',
  ember: '#FF4F1F',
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
  onAccent: string;
  danger: string;
  success: string;
};

/**
 * Ember is the only accent. In the light theme it carries fills and large shapes, never
 * small text, because orange on paper does not reach AA at body sizes.
 */
export const colors: Record<ColorSchemeName, SemanticColors> = {
  light: {
    background: brand.paper,
    surface: '#FFFFFF',
    surfaceMuted: '#EAE7DF',
    border: '#D9D6CC',
    text: brand.iron,
    textMuted: '#5D5F63',
    accent: brand.ember,
    onAccent: brand.iron,
    danger: '#B42318',
    success: '#15704A',
  },
  dark: {
    background: brand.iron,
    surface: '#191B1E',
    surfaceMuted: '#22252A',
    border: '#34373C',
    text: brand.chalk,
    textMuted: '#9A9CA1',
    accent: brand.ember,
    onAccent: brand.iron,
    danger: '#FF8A7A',
    success: '#5FBF8B',
  },
};

export const fontFamily = {
  regular: 'SpaceGrotesk_400Regular',
  medium: 'SpaceGrotesk_500Medium',
  bold: 'SpaceGrotesk_700Bold',
} as const;

export const radius = {
  /** Inputs, rows and blocks. */
  sm: 6,
  /** Cards and the primary action. */
  md: 10,
  /** The widest a surface goes; nothing in the app is a blob. */
  lg: 14,
  /** Chips and counters only, never a full-width control. */
  full: 999,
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
