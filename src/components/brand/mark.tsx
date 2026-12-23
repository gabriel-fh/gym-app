import Svg, { Polygon } from 'react-native-svg';

import { MARK_BARS, MARK_CROP, MARK_STROKE } from './mark-geometry';

const VIEW_BOX = `${MARK_CROP.x} ${MARK_CROP.y} ${MARK_CROP.width} ${MARK_CROP.height}`;

type MarkProps = {
  /** The height follows from it: the drawing is wider than it is tall. */
  width: number;
  /** Color of the four tally bars. */
  bars: string;
  /** Color of the fifth stroke that crosses them. */
  stroke: string;
  label?: string;
};

export function Mark({ width, bars, stroke, label }: MarkProps) {
  return (
    <Svg
      width={width}
      height={(width * MARK_CROP.height) / MARK_CROP.width}
      viewBox={VIEW_BOX}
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
