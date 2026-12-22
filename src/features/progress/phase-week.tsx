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
 * An open day, drawn as a stroke and not as a border: Android draws a dashed border as
 * a solid one as soon as the corner is round. Today is the ember ring, the one place on
 * this screen where the accent says which day the status is talking about.
 */
function Open({ today }: { today: boolean }) {
  const colors = useThemeColors();
  const radius = SIZE / 2 - 1;

  return (
    <Svg width={SIZE} height={SIZE}>
      <Circle
        cx={SIZE / 2}
        cy={SIZE / 2}
        r={radius}
        fill="none"
        stroke={today ? colors.accent : colors.border}
        strokeWidth={today ? 2 : 1.5}
        strokeDasharray={today ? undefined : '4 4'}
      />
    </Svg>
  );
}

function label(day: PhaseDay): string {
  const date = strings.today.dayLabel.replace('%s', String(dayOfMonth(day.date)));
  const when = day.today ? `${date}, ${strings.progress.dayToday}` : date;

  if (day.state === 'done') {
    return `${when}, ${
      day.code ? strings.progress.dayTrained.replace('%s', day.code) : strings.today.dayDone
    }`;
  }

  return `${when}, ${
    day.state === 'rest' ? strings.progress.dayRested : strings.progress.dayAhead
  }`;
}

/**
 * The phase week as a row of days. What a day came to is carried by the shape of the
 * cell, never by colour alone: trained is a solid cell holding the letter of the
 * workout, a day that passed without one is solid and empty, and a day still ahead is
 * an open ring, because nothing about it is decided yet. Today is named twice over, by
 * the weight of its initial and by the ember of its ring, so the day the status is
 * counting to is legible with the colour gone.
 */
export function PhaseWeek({ days }: { days: readonly PhaseDay[] }) {
  const colors = useThemeColors();

  return (
    <View className="flex-row justify-between">
      {days.map((day) => (
        <View key={day.date} className="items-center gap-2">
          <Caption className={day.today ? 'font-semibold text-text' : undefined}>
            {WEEKDAY_INITIAL[isoWeekday(day.date) - 1]}
          </Caption>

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
            {day.state === 'ahead' ? <Open today={day.today} /> : null}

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
