import { useRef, useState } from 'react';
import { View } from 'react-native';

import { BlockHeader } from '@/components/ui/block-header';
import { Button } from '@/components/ui/button';
import { Scale } from '@/components/ui/scale';
import { Body, Caption } from '@/components/ui/typography';
import { queueHabit } from '@/features/calendar/persist';
import { menuWeek } from '@/features/diet/model';
import { writeCheckin } from '@/features/diet/persist';
import { useDiet, type Habit, type HabitLog } from '@/features/diet/use-diet';
import { fill } from '@/features/diet/words';
import { LoadFailed } from '@/features/progress/load-failed';
import { haptics } from '@/lib/haptics';
import { addDays, dayOfMonth, type LocalDate } from '@/lib/local-date';
import { useLocalDate } from '@/lib/use-local-date';
import { strings } from '@/strings';

import { checkinOf, habitWeeks, RATINGS, type HabitWeek, type Rating } from './energy';
import { EnergySkeleton } from './energy-skeleton';

const INITIALS = ['D', 'S', 'T', 'Q', 'Q', 'S', 'S'] as const;

/** From 0 to 10 with no word on each: the two ends are said once, above the four bars. */
const STEPS = Array.from({ length: 11 }, () => '');

/** An empty part of the day: today is still to be filled, a day ahead has not come. */
const EMPTY = {
  past: 'bg-surface-muted',
  today: 'border-[1.5px] border-text-muted',
  ahead: 'border border-border',
} as const;

/**
 * One question of the week. The number under the finger is this component's own, so a
 * drag draws one row, and what is written is the answer the hand left on the bar.
 */
function WeekRating({
  rating,
  value,
  onAnswer,
}: {
  rating: Rating;
  value: number | null;
  onAnswer: (rating: Rating, value: number | null) => void;
}) {
  const [held, setHeld] = useState<{ value: number | null } | null>(null);
  // Read by the release, which comes before the last step has been drawn.
  const latest = useRef<{ value: number | null } | null>(null);

  return (
    <Scale
      label={strings.focus.ratings[rating]}
      words={STEPS}
      startsAt={0}
      value={held ? held.value : value}
      onChange={(next) => {
        latest.current = { value: next };
        setHeld(latest.current);
      }}
      onSettle={() => {
        const answer = latest.current;
        latest.current = null;
        setHeld(null);
        if (answer && answer.value !== value) {
          onAnswer(rating, answer.value);
        }
      }}
    />
  );
}

/**
 * The week of one habit, a stack per day with a part for each time the phase asks, so how
 * much of a day was done is counted and not guessed. Ember is today and no other day.
 */
function HabitDays({
  week,
  today,
  entry: { habit, cells, counts },
}: {
  week: readonly LocalDate[];
  today: LocalDate;
  entry: HabitWeek;
}) {
  return (
    <View className="flex-row">
      {week.map((date, index) => {
        const isToday = date === today;
        const empty = EMPTY[isToday ? 'today' : date > today ? 'ahead' : 'past'];

        return (
          <View key={date} className="flex-1 items-center gap-2">
            <Caption className={isToday ? 'font-semibold text-text' : ''}>
              {INITIALS[index]}
            </Caption>

            <View
              accessibilityLabel={fill(
                strings.focus.cell[cells[index]],
                habit.name,
                dayOfMonth(date),
              )}
              style={{ gap: 3 }}
              className="w-8 flex-col-reverse"
            >
              {Array.from({ length: habit.times }, (_, part) => (
                <View
                  key={part}
                  style={{ height: 9, borderRadius: 3 }}
                  className={part < counts[index] ? (isToday ? 'bg-accent' : 'bg-text') : empty}
                />
              ))}
            </View>
          </View>
        );
      })}
    </View>
  );
}

/**
 * Today's count of one habit, a tap for each time it is done. When the day is full the
 * same place takes the last one back.
 */
function HabitToday({
  userId,
  today,
  habit,
  log,
}: {
  userId: string;
  today: LocalDate;
  habit: Habit;
  log: HabitLog | null;
}) {
  const count = Math.min(log?.count ?? 0, habit.times);
  const full = count >= habit.times;
  const sum = fill(strings.focus.habitToday, count, habit.times);
  const action = full
    ? strings.focus.habitUndo
    : habit.times > 1
      ? strings.focus.habitDid
      : strings.focus.habitMark;
  const each = habit.minutes ? fill(strings.focus.habitMinutes, habit.minutes) : null;

  return (
    <View className="flex-row items-center justify-between gap-3">
      {/* The button only says what it does, so the habit it is for is said right before it. */}
      <View
        accessible
        accessibilityLabel={[habit.name, sum, each].filter(Boolean).join(', ')}
        className="shrink"
      >
        <Body style={{ fontVariant: ['tabular-nums'] }} className="font-semibold">
          {sum}
        </Body>
        {each ? <Caption>{each}</Caption> : null}
      </View>

      <Button
        label={action}
        accessibilityLabel={`${action}, ${habit.name}`}
        variant={full ? 'secondary' : 'primary'}
        size="md"
        fullWidth={false}
        onPress={() => {
          haptics.mark(!full);
          queueHabit({
            userId,
            habitId: habit.id,
            date: today,
            count: full ? count - 1 : count + 1,
            shown: log?.version ?? null,
          });
        }}
      />
    </View>
  );
}

/**
 * Sleep, walks, pelvic floor and how the week felt. It shows what was marked and what was
 * answered, side by side, and draws no conclusion from either.
 */
export function EnergyFocus({ userId }: { userId: string }) {
  const { diet, isLoading, refetch } = useDiet(userId);
  const today = useLocalDate();
  const week = menuWeek(today);

  if (!diet) {
    return isLoading ? (
      <EnergySkeleton />
    ) : (
      <LoadFailed message={strings.focus.loadFailed} onRetry={() => void refetch()} />
    );
  }

  const habits = habitWeeks(diet, week, today);
  const now = checkinOf(diet, week[0]);
  const last = checkinOf(diet, addDays(week[0], -7));
  const answered = RATINGS.flatMap((rating) =>
    last[rating] === null ? [] : [`${strings.focus.ratings[rating].toLowerCase()} ${last[rating]}`],
  );

  return (
    <>
      {habits.length > 0 ? (
        <View className="gap-4 rounded-lg bg-surface p-4">
          <BlockHeader title={strings.calendar.habits} hint={strings.focus.habitsHint} />

          <View className="gap-7">
            {habits.map((entry) => (
              <View key={entry.habit.id} className="gap-4">
                <Body>{entry.habit.name}</Body>
                <HabitDays week={week} today={today} entry={entry} />
                <HabitToday userId={userId} today={today} habit={entry.habit} log={entry.today} />
              </View>
            ))}
          </View>
        </View>
      ) : null}

      <View className="gap-4 rounded-lg bg-surface p-4">
        <BlockHeader title={strings.focus.checkin} hint={strings.focus.checkinHint}>
          {answered.length > 0 ? (
            <Caption>{fill(strings.focus.lastWeek, answered.join(', '))}</Caption>
          ) : null}
        </BlockHeader>

        <View style={{ gap: 18 }}>
          {RATINGS.map((rating) => (
            <WeekRating
              key={rating}
              rating={rating}
              value={now[rating]}
              onAnswer={(which, value) => writeCheckin(userId, { ...now, [which]: value })}
            />
          ))}
        </View>
      </View>
    </>
  );
}
