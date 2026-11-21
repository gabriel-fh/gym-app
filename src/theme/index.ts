import { DarkTheme, DefaultTheme, type Theme } from 'expo-router';
import { useColorScheme } from 'nativewind';

import { colors, type ColorSchemeName, type SemanticColors } from './tokens';

export * from './tokens';

/**
 * NativeWind owns the color scheme: it is what applies the `dark` class that drives the
 * CSS variables, so reading it here keeps class names and TypeScript colors in step.
 */
export function useScheme(): ColorSchemeName {
  const { colorScheme } = useColorScheme();
  return colorScheme === 'dark' ? 'dark' : 'light';
}

export function useThemeColors(): SemanticColors {
  return colors[useScheme()];
}

function buildNavigationTheme(base: Theme, scheme: ColorSchemeName): Theme {
  const palette = colors[scheme];
  return {
    ...base,
    colors: {
      ...base.colors,
      primary: palette.accent,
      background: palette.background,
      card: palette.surface,
      text: palette.text,
      border: palette.border,
      notification: palette.accent,
    },
  };
}

export const navigationThemes: Record<ColorSchemeName, Theme> = {
  light: buildNavigationTheme(DefaultTheme, 'light'),
  dark: buildNavigationTheme(DarkTheme, 'dark'),
};
