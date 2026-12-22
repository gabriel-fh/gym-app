import { Text, View } from 'react-native';

import { Caption } from '@/components/ui/typography';
import type { BarSession } from '@/features/progress/model';
import { useThemeColors } from '@/theme';
import { typeScale } from '@/theme/tokens';

/** Past this many the columns are too thin to read a number off. */
const MAX_COLUMNS = 12;

const PLOT = 140;

/**
 * Bar reps workout by workout. The prescription is drawn on each column and not as one
 * line across the chart, because a week that changes the number of sets changes what
 * was asked of that day alone, and a single line would then say the wrong thing about
 * every other column.
 */
export function BarReps({ sessions }: { sessions: readonly BarSession[] }) {
  const colors = useThemeColors();
  const shown = sessions.slice(-MAX_COLUMNS);
  // Headroom above the tallest of bar and prescription. Without it the mark of a day
  // that met its prescription exactly sits on the top edge, where it reads as an
  // underline of the number above it rather than as a line the bar reached.
  const ceiling =
    Math.max(1, ...shown.map((session) => Math.max(session.reps, session.asked))) * 1.12;

  return (
    <View className="gap-2">
      <View style={{ height: PLOT }} className="flex-row items-end gap-1.5">
        {shown.map((session) => (
          <View key={session.sessionId} className="flex-1 justify-end">
            <Text
              style={{
                fontSize: typeScale.caption.size,
                fontVariant: ['tabular-nums'],
                textAlign: 'center',
              }}
              className="pb-1 font-medium text-text"
            >
              {session.reps}
            </Text>

            <View style={{ height: PLOT - 22 }} className="justify-end">
              <View
                style={{
                  height: Math.max(2, (session.reps / ceiling) * (PLOT - 22)),
                  borderRadius: 4,
                  backgroundColor: colors.accentFill,
                }}
              />

              {session.asked > 0 ? (
                <View
                  pointerEvents="none"
                  style={{
                    position: 'absolute',
                    left: 0,
                    right: 0,
                    bottom: (session.asked / ceiling) * (PLOT - 22),
                    height: 2,
                    backgroundColor: colors.textMuted,
                  }}
                />
              ) : null}
            </View>
          </View>
        ))}
      </View>

      <View className="flex-row gap-1.5">
        {shown.map((session) => (
          <Caption key={session.sessionId} className="flex-1 text-center">
            {session.code ?? ' '}
          </Caption>
        ))}
      </View>
    </View>
  );
}
