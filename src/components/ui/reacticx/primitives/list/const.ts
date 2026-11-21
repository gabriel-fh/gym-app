// Adapted from the Reacticx registry to this project's tokens. The metrics are the
// ones the registry's own settings blocks use, which read correctly on a phone: a
// 50 dp row, a 19 dp glyph, and a 20 dp corner.
import { colors } from '@/theme/tokens';

import type { IListPalette, TListTheme } from './types';

const LIST_ROW_HEIGHT = 50;
const LIST_ROW_PADDING_X = 16;
const LIST_CORNER_RADIUS = 20;
const LIST_SECTION_GAP = 26;
const LIST_ICON_WIDTH = 19;
const LIST_ICON_GAP = 13;
const LIST_SEPARATOR_INSET = LIST_ROW_PADDING_X + LIST_ICON_WIDTH + LIST_ICON_GAP;
const LIST_SEPARATOR_INSET_ICON = LIST_SEPARATOR_INSET;

const LIST_THEME: Record<TListTheme, IListPalette> = {
  dark: {
    cardBg: colors.dark.surface,
    cardBorder: colors.dark.border,
    separator: colors.dark.border,
    header: colors.dark.textMuted,
    footer: colors.dark.textMuted,
    text: colors.dark.text,
    secondaryText: colors.dark.textMuted,
    chevron: colors.dark.textMuted,
    destructive: colors.dark.danger,
    highlight: colors.dark.surfaceMuted,
  },
  light: {
    cardBg: colors.light.surface,
    cardBorder: colors.light.border,
    separator: colors.light.border,
    header: colors.light.textMuted,
    footer: colors.light.textMuted,
    text: colors.light.text,
    secondaryText: colors.light.textMuted,
    chevron: colors.light.textMuted,
    destructive: colors.light.danger,
    highlight: colors.light.surfaceMuted,
  },
};

export {
  LIST_ROW_HEIGHT,
  LIST_ROW_PADDING_X,
  LIST_CORNER_RADIUS,
  LIST_SECTION_GAP,
  LIST_ICON_WIDTH,
  LIST_ICON_GAP,
  LIST_SEPARATOR_INSET,
  LIST_SEPARATOR_INSET_ICON,
  LIST_THEME,
};
