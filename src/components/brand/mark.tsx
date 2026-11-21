import Svg, { Polygon } from 'react-native-svg';

import { MARK_BARS, MARK_STROKE, MARK_VIEW_BOX } from './mark-geometry';

type MarkProps = {
  size: number;
  /** Color of the four tally bars. */
  bars: string;
  /** Color of the fifth stroke that crosses them. */
  stroke: string;
  label?: string;
};

export function Mark({ size, bars, stroke, label }: MarkProps) {
  return (
    <Svg
      width={size}
      height={size}
      viewBox={MARK_VIEW_BOX}
      accessibilityRole={label ? 'image' : undefined}
      accessibilityLabel={label}
      aria-hidden={label ? undefined : true}
    >
      {MARK_BARS.flat().map((points) => (
        <Polygon key={points} points={points} fill={bars} />
      ))}
      <Polygon points={MARK_STROKE} fill={stroke} />
    </Svg>
  );
}
