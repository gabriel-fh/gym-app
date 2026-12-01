import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { Text, View } from 'react-native';

import { dayOfMonth, isoWeekday, type LocalDate } from '@/lib/local-date';
import { strings } from '@/strings';
import { useThemeColors } from '@/theme';
import { typeScale } from '@/theme/tokens';

import { Caption } from './typography';

export type DayState = 'done' | 'today' | 'planned' | 'rest' | 'missed';

export type DayCell = {
  date: LocalDate;
  state: DayState;
  /** The letter of the workout the day asks for, so the strip says what each day is. */
  code: string | null;
  /** Trained. Today keeps its own fill, so this is what says today is already done. */
  done?: boolean;
};

const SPOKEN: Record<DayState, string> = {
  done: strings.today.dayDone,
  today: strings.today.dayToday,
  planned: '',
  rest: strings.today.dayRest,
  missed: strings.today.dayMissed,
};

type Props = {
  days: readonly DayCell[];
};

const WEEKDAY_INITIAL = ['S', 'T', 'Q', 'Q', 'S', 'S', 'D'] as const;

// How full the cell is says what the day is, so none of it rests on colour.
const CELL: Record<DayState, string> = {
  done: 'bg-text',
  today: 'bg-accent-fill',
  planned: 'bg-surface-muted',
  rest: 'bg-transparent',
  missed: 'bg-transparent',
};

// A day that owed a workout and did not get one keeps its number at full strength; a
// rest day recedes. The difference is weight, not hue.
const NUMBER: Record<DayState, string> = {
  done: 'text-background',
  today: 'text-on-accent',
  planned: 'text-text',
  rest: 'text-text-muted',
  missed: 'text-text',
};

const WEIGHT: Record<DayState, string> = {
  done: 'font-bold',
  today: 'font-bold',
  planned: 'font-medium',
  rest: 'font-sans',
  missed: 'font-medium',
};

/**
 * The week as a row of dates, the way a gym app is read: the day of the month in a cell
 * whose fill says whether it was trained, is today, is still ahead or is a rest day.
 */
export function DayStrip({ days }: Props) {
  const colors = useThemeColors();

  return (
    <View className="flex-row justify-between">
      {days.slice(0, 7).map((day) => {
        const weekday = isoWeekday(day.date);

        return (
          <View key={day.date} className="items-center gap-2">
            <Caption>{WEEKDAY_INITIAL[weekday - 1]}</Caption>

            <View
              accessibilityLabel={[
                strings.today.dayLabel.replace('%s', String(dayOfMonth(day.date))),
                day.code ? strings.today.dayWorkout.replace('%s', day.code) : null,
                SPOKEN[day.state] || null,
                day.state === 'today' && day.done ? strings.today.dayDone : null,
              ]
                .filter(Boolean)
                .join(', ')}
              className={`h-10 w-10 items-center justify-center rounded-full ${CELL[day.state]}`}
            >
              <Text
                style={{ fontVariant: ['tabular-nums'], fontSize: typeScale.body.size }}
                className={`${WEIGHT[day.state]} ${NUMBER[day.state]}`}
              >
                {dayOfMonth(day.date)}
              </Text>
            </View>

            {/* Same height on every day, letter or not, so the row never steps. */}
            {day.state === 'today' && day.done ? (
              <MaterialCommunityIcons name="check-bold" size={16} color={colors.text} />
            ) : (
              <Caption
                style={{ fontVariant: ['tabular-nums'] }}
                className={day.state === 'missed' ? 'text-text' : ''}
              >
                {day.code ?? ' '}
              </Caption>
            )}
          </View>
        );
      })}
    </View>
  );
}
