import { Text, View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';

import { Caption } from '@/components/ui/typography';
import type { PhaseDay } from '@/features/progress/model';
import { dayOfMonth, isoWeekday } from '@/lib/local-date';
import { strings } from '@/strings';
import { useThemeColors } from '@/theme';
import { typeScale } from '@/theme/tokens';

const WEEKDAY_INITIAL = ['S', 'T', 'Q', 'Q', 'S', 'S', 'D'] as const;

const SIZE = 40;

/**
 * A day still to come, drawn as a dashed ring. Android draws a dashed border as a solid
 * one as soon as the corner is round, so the ring is a stroke and not a border.
 */
function Open() {
  const colors = useThemeColors();
  const radius = SIZE / 2 - 1;

  return (
    <Svg width={SIZE} height={SIZE}>
      <Circle
        cx={SIZE / 2}
        cy={SIZE / 2}
        r={radius}
        fill="none"
        stroke={colors.border}
        strokeWidth={1.5}
        strokeDasharray="4 4"
      />
    </Svg>
  );
}

function label(day: PhaseDay): string {
  const date = strings.today.dayLabel.replace('%s', String(dayOfMonth(day.date)));

  if (day.state === 'done') {
    return `${date}, ${
      day.code ? strings.progress.dayTrained.replace('%s', day.code) : strings.today.dayDone
    }`;
  }

  return `${date}, ${
    day.state === 'rest' ? strings.progress.dayRested : strings.progress.dayAhead
  }`;
}

/**
 * The phase week as a row of days. What a day came to is carried by the shape of the
 * cell, never by colour alone: trained is a solid cell holding the letter of the
 * workout, a day that passed without one is solid and empty, and a day still ahead is
 * an open ring, because nothing about it is decided yet.
 */
export function PhaseWeek({ days }: { days: readonly PhaseDay[] }) {
  const colors = useThemeColors();

  return (
    <View className="flex-row justify-between">
      {days.map((day) => (
        <View key={day.date} className="items-center gap-2">
          <Caption>{WEEKDAY_INITIAL[isoWeekday(day.date) - 1]}</Caption>

          <View
            accessibilityLabel={label(day)}
            style={{
              width: SIZE,
              height: SIZE,
              // The light theme's muted fill is a hair off its own ground, so the rest
              // day needs an edge to read as a cell at all.
              ...(day.state === 'rest' ? { borderWidth: 1, borderColor: colors.border } : null),
            }}
            className={`items-center justify-center rounded-full ${
              day.state === 'done'
                ? 'bg-text'
                : day.state === 'rest'
                  ? 'bg-surface-muted'
                  : 'bg-transparent'
            }`}
          >
            {day.state === 'ahead' ? <Open /> : null}

            {day.state === 'done' && day.code ? (
              <Text style={{ fontSize: typeScale.body.size }} className="font-bold text-background">
                {day.code}
              </Text>
            ) : null}
          </View>
        </View>
      ))}
    </View>
  );
}
