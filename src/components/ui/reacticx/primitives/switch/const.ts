import type { WithSpringConfig } from 'react-native-reanimated';

import { colors, type ColorSchemeName } from '@/theme/tokens';

import type { ISwitchMetrics, ISwitchPalette, TSwitchSize, TSwitchTheme } from './types';

const SWITCH_METRICS: Record<TSwitchSize, ISwitchMetrics> = {
  sm: buildMetrics(44, 26, 3),
  md: buildMetrics(51, 31, 2),
  lg: buildMetrics(62, 38, 3),
};

function buildMetrics(trackWidth: number, trackHeight: number, padding: number): ISwitchMetrics {
  const thumbSize = trackHeight - padding * 2;
  return {
    trackWidth,
    trackHeight,
    thumbSize,
    padding,
    travel: trackWidth - thumbSize - padding * 2,
  };
}

/**
 * On takes the colour of the text, not ember: ember is the main action and today, and a
 * page of settings would be a column of it. Off is an outline, so the two differ in shape
 * and not only in tone.
 */
function buildPalette(scheme: ColorSchemeName): ISwitchPalette {
  const palette = colors[scheme];
  return {
    trackOff: palette.surfaceMuted,
    trackOn: palette.text,
    borderOff: palette.textMuted,
    thumbOff: palette.textMuted,
    thumbOn: palette.background,
    label: palette.text,
    description: palette.textMuted,
  };
}

const SWITCH_THEME: Record<TSwitchTheme, ISwitchPalette> = {
  dark: buildPalette('dark'),
  light: buildPalette('light'),
};

const SWITCH_BORDER = 1.5;

const SWITCH_SPRING: WithSpringConfig = {
  damping: 20,
  stiffness: 260,
  mass: 0.6,
};

const SWITCH_PRESS_SPRING: WithSpringConfig = {
  damping: 18,
  stiffness: 420,
  mass: 0.5,
};

const SWITCH_PRESS_STRETCH = 1.25;

const SWITCH_DISABLED_OPACITY = 0.45;

export {
  SWITCH_METRICS,
  SWITCH_THEME,
  SWITCH_BORDER,
  SWITCH_SPRING,
  SWITCH_PRESS_SPRING,
  SWITCH_PRESS_STRETCH,
  SWITCH_DISABLED_OPACITY,
};
