// Adapted from the Reacticx registry to this project's tokens: taller rows for the
// 56 dp touch target, the ledger's squarer corner, and our own palette instead of
// the iOS greys it shipped with.
import { colors } from '@/theme/tokens';

import type { IListPalette, TListTheme } from './types';

const LIST_ROW_HEIGHT = 56;
const LIST_ROW_PADDING_X = 16;
const LIST_CORNER_RADIUS = 10;
const LIST_SECTION_GAP = 24;
const LIST_ICON_WIDTH = 28;
const LIST_ICON_GAP = 14;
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
