import { View } from 'react-native';

import { strings } from '@/strings';
import { useThemeColors } from '@/theme';

type Props = {
  total: number;
  done: number;
  /** Height of a bar. The width and the gaps follow from it. */
  size?: number;
  /** Steps back with the line it sits in, once the exercise is done. */
  quiet?: boolean;
};

/** Past this many the row stops being a count you read and becomes a texture. */
const MAX_BARS = 12;

/**
 * The app's mark, doing its job. The brand is four tally bars crossed by a fifth
 * stroke, the way a set is counted on a wall, so a set counter is that same row: one
 * bar per set, filled as the set goes in, and the ember stroke crossing the row once
 * every set is in.
 *
 * It is read at a glance from a metre away, which is why it is bars and not "3/5".
 */
export function Tally({ total, done, size = 18, quiet = false }: Props) {
  const colors = useThemeColors();

  const bars = Math.min(Math.max(total, 0), MAX_BARS);
  const complete = total > 0 && done >= total;
  const stroke = Math.max(2, Math.round(size * 0.08));

  if (bars === 0) {
    return null;
  }

  return (
    <View
      accessibilityLabel={strings.session.setsProgress
        .replace('%s', String(done))
        .replace('%s', String(total))}
      // As wide as its bars, never as its column: the stroke crosses the bars and no more.
      style={{ height: size, gap: Math.max(5, Math.round(size / 4)), alignSelf: 'flex-start' }}
      className="flex-row items-center"
    >
      {Array.from({ length: bars }, (_, index) => (
        <View
          key={index}
          style={{
            width: Math.min(5, Math.max(3, Math.round(size * 0.18))),
            height: size,
            borderRadius: size > 24 ? 2 : 1,
            backgroundColor: index < done && !quiet ? colors.text : colors.textMuted,
            opacity: index < done ? 1 : 0.45,
          }}
        />
      ))}

      {complete ? (
        <View
          pointerEvents="none"
          style={{
            position: 'absolute',
            left: -4,
            right: -4,
            height: stroke,
            top: (size - stroke) / 2,
            backgroundColor: colors.accent,
            transform: [{ rotate: '-14deg' }],
          }}
        />
      ) : null}
    </View>
  );
}
