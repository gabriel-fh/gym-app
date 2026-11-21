import { View } from 'react-native';

import { useThemeColors } from '@/theme';

type Props = {
  total: number;
  done: number;
  /** Height of a bar. The width and the gaps follow from it. */
  size?: number;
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
export function Tally({ total, done, size = 18 }: Props) {
  const colors = useThemeColors();

  const bars = Math.min(Math.max(total, 0), MAX_BARS);
  const complete = total > 0 && done >= total;

  if (bars === 0) {
    return null;
  }

  return (
    <View
      accessibilityLabel={`${done} de ${total} séries`}
      style={{ height: size }}
      className="flex-row items-center gap-1.5"
    >
      {Array.from({ length: bars }, (_, index) => (
        <View
          key={index}
          style={{
            width: Math.max(3, Math.round(size * 0.18)),
            height: size,
            borderRadius: 1,
            backgroundColor: index < done ? colors.text : colors.surfaceMuted,
          }}
        />
      ))}

      {complete ? (
        <View
          pointerEvents="none"
          style={{
            position: 'absolute',
            left: -2,
            right: -2,
            height: Math.max(2, Math.round(size * 0.13)),
            top: size / 2 - 1,
            backgroundColor: colors.accent,
            transform: [{ rotate: '-14deg' }],
          }}
        />
      ) : null}
    </View>
  );
}
