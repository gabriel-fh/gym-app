import type { StyleProp, ViewStyle } from 'react-native';

interface IRangeSlider {
  readonly value?: number;
  readonly defaultValue?: number;
  readonly onValueChange?: (value: number) => void;
  /** The hand left the bar, so the answer it holds is the final one. */
  readonly onRelease?: () => void;
  readonly min?: number;
  readonly max?: number;
  readonly step?: number;
  readonly showTicks?: boolean;
  /** Written in place of the tick of that value. */
  readonly labels?: Readonly<Record<number, string>>;
  /** The first step is the bar at rest, so nothing is drawn where it sits. */
  readonly blankStart?: boolean;
  readonly disabled?: boolean;
  readonly trackColor?: string;
  readonly thumbColor?: string;
  readonly tickColor?: string;
  readonly style?: StyleProp<ViewStyle>;
  readonly accessibilityLabel?: string;
  /** What the value means, read in place of the bare number. */
  readonly valueText?: string;
}

export type { IRangeSlider };
