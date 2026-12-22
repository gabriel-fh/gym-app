import { format } from 'date-fns';
import { View } from 'react-native';

import { Body, Caption } from '@/components/ui/typography';
import type { BarSession } from '@/features/progress/model';
import { fromLocalDate } from '@/lib/local-date';
import { strings } from '@/strings';
import { useThemeColors } from '@/theme';

/** Past this many the columns are too thin to tell apart. */
const MAX_COLUMNS = 12;

/** Under this many there is no shape to read, so the sessions are written out instead. */
const MIN_COLUMNS = 3;

const PLOT = 118;

/** A column wider than this stops being a bar and becomes a slab. */
const MAX_COLUMN = 44;

/** The first even number clear of the tallest mark, so the axis lands on round numbers. */
function ceilingOf(top: number): number {
  return Math.max(2, Math.ceil((top + 1) / 2) * 2);
}

function amount(session: BarSession): string {
  return session.asked > 0
    ? strings.progress.barRepsOf
        .replace('%s', String(session.reps))
        .replace('%s', String(session.asked))
    : strings.progress.barRepsPlain.replace('%s', String(session.reps));
}

/**
 * The sessions as rows. Two columns and an axis is a cartesian plane drawn for no
 * shape: the same rule that keeps a line chart off a single point.
 */
function Rows({ sessions }: { sessions: readonly BarSession[] }) {
  return (
    <View>
      {sessions.map((session) => (
        <View key={session.sessionId} className="flex-row items-center gap-3 py-1.5">
          <Body numberOfLines={1} className="min-w-0 flex-1">
            {strings.progress.barRepsWhen
              .replace('%s', session.code ?? '')
              .replace('%s', format(fromLocalDate(session.date), 'dd/MM'))}
          </Body>

          <Caption style={{ fontVariant: ['tabular-nums'] }} className="font-medium text-text">
            {amount(session)}
          </Caption>
        </View>
      ))}
    </View>
  );
}

/**
 * Bar reps workout by workout. No number is written over a bar: the axis and its grid
 * carry the values, and what the chart is for is the gap between a column and its own
 * prescription mark. The mark is drawn on each column and not as one line across the
 * chart, because a week that changes the number of sets changes what was asked of that
 * day alone, and a single line would then say the wrong thing about every other column.
 */
export function BarReps({ sessions }: { sessions: readonly BarSession[] }) {
  const colors = useThemeColors();
  const shown = sessions.slice(-MAX_COLUMNS);

  if (shown.length < MIN_COLUMNS) {
    return <Rows sessions={shown} />;
  }

  const ceiling = ceilingOf(
    Math.max(...shown.map((session) => Math.max(session.reps, session.asked))),
  );

  return (
    <View className="flex-row gap-2.5">
      <View style={{ height: PLOT }} className="items-end justify-between">
        <Caption style={{ fontVariant: ['tabular-nums'] }}>{ceiling}</Caption>
        <Caption style={{ fontVariant: ['tabular-nums'] }}>{ceiling / 2}</Caption>
        <Caption style={{ fontVariant: ['tabular-nums'] }}>0</Caption>
      </View>

      <View className="min-w-0 flex-1">
        <View style={{ height: PLOT }} className="flex-row items-end gap-2">
          {[0, PLOT / 2, PLOT].map((bottom) => (
            <View
              key={bottom}
              pointerEvents="none"
              style={{
                position: 'absolute',
                left: 0,
                right: 0,
                bottom,
                height: 1,
                backgroundColor: colors.border,
              }}
            />
          ))}

          {shown.map((session) => (
            <View
              key={session.sessionId}
              accessibilityLabel={`${strings.progress.barRepsWhen
                .replace('%s', session.code ?? '')
                .replace('%s', format(fromLocalDate(session.date), 'dd/MM'))}, ${amount(session)}`}
              style={{ maxWidth: MAX_COLUMN, height: PLOT }}
              className="flex-1 justify-end"
            >
              <View
                style={{
                  height: Math.max(2, (session.reps / ceiling) * PLOT),
                  borderTopLeftRadius: 4,
                  borderTopRightRadius: 4,
                  backgroundColor: colors.accentFill,
                }}
              />

              {session.asked > 0 ? (
                <View
                  pointerEvents="none"
                  style={{
                    position: 'absolute',
                    left: -2,
                    right: -2,
                    bottom: (session.asked / ceiling) * PLOT,
                    height: 2,
                    backgroundColor: colors.textMuted,
                  }}
                />
              ) : null}
            </View>
          ))}
        </View>

        <View className="flex-row gap-2 pt-1.5">
          {shown.map((session) => (
            <Caption
              key={session.sessionId}
              style={{ maxWidth: MAX_COLUMN }}
              className="flex-1 text-center"
            >
              {session.code ?? ' '}
            </Caption>
          ))}
        </View>
      </View>
    </View>
  );
}
