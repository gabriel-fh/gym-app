import { Text, View } from 'react-native';

import { dayOfMonth, isoWeekday, type LocalDate } from '@/lib/local-date';
import { typeScale } from '@/theme/tokens';

import { Caption } from './typography';

export type DayState = 'done' | 'today' | 'planned' | 'rest' | 'missed';

export type DayCell = {
  date: LocalDate;
  state: DayState;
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
  return (
    <View className="flex-row justify-between">
      {days.slice(0, 7).map((day) => {
        const weekday = isoWeekday(day.date);

        return (
          <View key={day.date} className="items-center gap-2">
            <Caption>{WEEKDAY_INITIAL[weekday - 1]}</Caption>

            <View
              accessibilityLabel={`Dia ${dayOfMonth(day.date)}`}
              className={`h-10 w-10 items-center justify-center rounded-full ${CELL[day.state]}`}
            >
              <Text
                style={{ fontVariant: ['tabular-nums'], fontSize: typeScale.body.size }}
                className={`${WEIGHT[day.state]} ${NUMBER[day.state]}`}
              >
                {dayOfMonth(day.date)}
              </Text>
            </View>
          </View>
        );
      })}
    </View>
  );
}
