import { Pressable, Text, View } from 'react-native';

import { Caption } from '@/components/ui/typography';
import { dayOfMonth } from '@/lib/local-date';
import { typeScale } from '@/theme/tokens';

import type { DayOutcome, MonthDay } from './use-month';

const WEEKDAY_INITIAL = ['D', 'S', 'T', 'Q', 'Q', 'S', 'S'] as const;

/** The letter block under the day number. */
const MARK = 20;

/**
 * The letter block fills in when the day is done, so the month is read by how much of
 * it is painted. Form carries it too, and not hue alone: a block still ahead has the
 * page's own quiet fill, and one that was owed and never came is only an outline.
 */
const BLOCK: Record<DayOutcome, string> = {
  done: 'bg-accent-fill',
  partial: 'bg-accent-fill',
  missed: 'border border-text-muted',
  planned: 'bg-surface-muted',
  rest: '',
  off: '',
};

const LETTER: Record<DayOutcome, string> = {
  done: 'text-on-accent',
  partial: 'text-on-accent',
  missed: 'text-text-muted',
  planned: 'text-text',
  rest: '',
  off: '',
};

function Mark({ day }: { day: MonthDay }) {
  if (day.code && day.outcome !== 'off') {
    return (
      <View
        // The radius token is cut for a 44 block; at 20 the same corner reads as a circle.
        style={{ width: MARK, height: MARK, borderRadius: 5 }}
        className={`items-center justify-center ${BLOCK[day.outcome]}`}
      >
        <Text
          style={{ fontSize: typeScale.caption.size, letterSpacing: typeScale.caption.tracking }}
          className={`font-bold ${LETTER[day.outcome]}`}
        >
          {day.code}
        </Text>

        {/* A bite out of the block: the day was started and closed early. */}
        {day.outcome === 'partial' ? (
          <View
            style={{
              position: 'absolute',
              top: -1,
              right: -1,
              width: 8,
              height: 8,
              borderBottomLeftRadius: 4,
            }}
            className="bg-background"
          />
        ) : null}
      </View>
    );
  }

  // A rest day inside the phase is a day with a plan, not a hole in the month.
  if (day.outcome === 'rest') {
    return (
      <View style={{ height: MARK }} className="items-center justify-center">
        <View style={{ width: 4, height: 4, borderRadius: 2 }} className="bg-text-muted" />
      </View>
    );
  }

  return <View style={{ height: MARK }} />;
}

type Props = {
  days: readonly MonthDay[];
  onPick: (day: MonthDay) => void;
};

/**
 * The month as it is read: six rows that never change height, the day of the month in
 * every cell and, under it, the letter of the workout that day owes. Nothing in the
 * grid is painted in the accent except the ring on today.
 */
export function MonthGrid({ days, onPick }: Props) {
  const weeks = Array.from({ length: 6 }, (_, index) => days.slice(index * 7, index * 7 + 7));

  return (
    <View className="gap-1">
      <View className="flex-row">
        {WEEKDAY_INITIAL.map((initial, index) => (
          <View key={`${initial}${index}`} className="flex-1 items-center">
            <Caption>{initial}</Caption>
          </View>
        ))}
      </View>

      {weeks.map((week) => (
        <View key={week[0]?.date} className="flex-row">
          {week.map((day) => (
            <Pressable
              key={day.date}
              accessibilityRole="button"
              accessibilityLabel={`Dia ${dayOfMonth(day.date)}`}
              accessibilityState={{ selected: day.isToday }}
              onPress={() => onPick(day)}
              className="flex-1 items-center gap-1.5 py-3 active:opacity-60"
            >
              <View
                style={{ width: 30, height: 30, borderRadius: 15 }}
                className={`items-center justify-center ${day.isToday ? 'bg-accent-fill' : ''}`}
              >
                <Text
                  style={{ fontSize: typeScale.body.size, fontVariant: ['tabular-nums'] }}
                  className={
                    !day.inMonth
                      ? 'font-sans text-border'
                      : day.isToday
                        ? 'font-bold text-on-accent'
                        : day.outcome === 'off' || day.outcome === 'rest'
                          ? 'font-sans text-text-muted'
                          : 'font-medium text-text'
                  }
                >
                  {dayOfMonth(day.date)}
                </Text>
              </View>

              {day.inMonth ? <Mark day={day} /> : <View style={{ height: MARK }} />}
            </Pressable>
          ))}
        </View>
      ))}
    </View>
  );
}
