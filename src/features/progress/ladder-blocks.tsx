import { View } from 'react-native';

import { Caption } from '@/components/ui/typography';
import { strings } from '@/strings';
import { useThemeColors } from '@/theme';

/** Past this many a block is thinner than its own gap, so each rung is one solid bar. */
const MAX_BLOCKS = 40;

type Props = {
  /** The rungs the phase set, lowest first. */
  rungs: readonly number[];
  /** The best single set so far. */
  done: number;
  /** The rung being climbed, or null once the last one is done. */
  next: number | null;
};

/**
 * The whole climb at its real scale, one block per rep, in a group per rung. A block is
 * countable, which a sweep of an arc is not: the question here is how many are left, and
 * the answer should be readable without reading a number.
 */
export function LadderBlocks({ rungs, done, next }: Props) {
  const colors = useThemeColors();
  const top = rungs[rungs.length - 1] ?? 0;

  return (
    <View
      accessible
      accessibilityLabel={strings.progress.ladderCount
        .replace('%s', String(done))
        .replace('%s', String(top))}
      className="flex-row gap-2"
    >
      {rungs.map((rung, group) => {
        const from = rungs[group - 1] ?? 0;
        const size = rung - from;
        const filled = Math.min(size, Math.max(0, done - from));

        return (
          <View key={rung} style={{ flex: size }} className="gap-1.5">
            <View style={{ gap: 2 }} className="h-6 flex-row overflow-hidden rounded-[2px]">
              {top > MAX_BLOCKS ? (
                <View style={{ flex: 1, backgroundColor: colors.surfaceMuted }}>
                  <View
                    style={{
                      width: `${(filled / size) * 100}%`,
                      height: '100%',
                      backgroundColor: colors.text,
                    }}
                  />
                </View>
              ) : (
                Array.from({ length: Math.round(size) }, (_, index) => (
                  <View
                    key={index}
                    style={{
                      flex: 1,
                      borderRadius: 2,
                      backgroundColor: index < filled ? colors.text : colors.surfaceMuted,
                    }}
                  />
                ))
              )}
            </View>

            <Caption
              style={{ fontVariant: ['tabular-nums'] }}
              className={`text-right ${rung === next ? 'font-bold text-text' : ''}`}
            >
              {rung}
            </Caption>
          </View>
        );
      })}
    </View>
  );
}
