import { View } from 'react-native';

import { useThemeColors } from '@/theme';

type Props = {
  /** Blocks in the row: the rung being climbed. */
  total: number;
  /** Blocks already filled: the best single set so far. */
  done: number;
};

/**
 * The climb to the next rung, one block per rep. A block is countable, which a sweep of
 * an arc is not: the question here is how many are left, and the answer should be
 * readable without reading a number.
 */
export function LadderBlocks({ total, done }: Props) {
  const colors = useThemeColors();
  const blocks = Math.max(0, Math.round(total));

  if (blocks === 0) {
    return null;
  }

  return (
    <View accessibilityLabel={`${done} de ${blocks}`} className="h-6 flex-row items-stretch gap-1">
      {Array.from({ length: blocks }, (_, index) => (
        <View
          key={index}
          style={{
            flex: 1,
            borderRadius: 2,
            backgroundColor: index < done ? colors.accentFill : colors.surfaceMuted,
          }}
        />
      ))}
    </View>
  );
}
