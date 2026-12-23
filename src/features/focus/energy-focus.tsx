import { useRef, useState } from 'react';
import { View } from 'react-native';

import { BlockHeader } from '@/components/ui/block-header';
import { Button } from '@/components/ui/button';
import { Scale } from '@/components/ui/scale';
import { Skeleton, SkeletonScreen } from '@/components/ui/skeleton';
import { Body, Caption, Muted } from '@/components/ui/typography';
import { menuWeek } from '@/features/diet/model';
import { writeCheckin } from '@/features/diet/persist';
import { useDiet } from '@/features/diet/use-diet';
import { fill } from '@/features/diet/words';
import { addDays, dayOfMonth } from '@/lib/local-date';
import { useLocalDate } from '@/lib/use-local-date';
import { strings } from '@/strings';

import { checkinOf, habitWeeks, RATINGS, type Cell, type Rating } from './energy';

const INITIALS = ['D', 'S', 'T', 'Q', 'Q', 'S', 'S'] as const;

/** From 0 to 10 with no word on each: the two ends are said once, above the four bars. */
const STEPS = Array.from({ length: 11 }, () => '');

const CELL: Record<Cell, string> = {
  done: 'bg-text',
  part: 'border-2 border-text',
  none: 'bg-surface-muted',
  ahead: 'border border-border',
};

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
 * Sleep, walks, pelvic floor and how the week felt. It shows what was marked and what was
 * answered, side by side, and draws no conclusion from either.
 */
export function EnergyFocus({ userId }: { userId: string }) {
  const { diet, isLoading, refetch } = useDiet(userId);
  const today = useLocalDate();
  const week = menuWeek(today);

  if (!diet) {
    return isLoading ? (
      <SkeletonScreen>
        <Skeleton height={220} radius={20} />
        <Skeleton height={320} radius={20} />
      </SkeletonScreen>
    ) : (
      <View className="gap-4">
        <Muted>{strings.focus.loadFailed}</Muted>
        <Button
          label={strings.common.tryAgain}
          variant="secondary"
          size="md"
          onPress={() => void refetch()}
        />
      </View>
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
        <View className="gap-5 rounded-lg bg-surface p-4">
          <BlockHeader title={strings.calendar.habits} hint={strings.focus.habitsHint} />

          <View className="flex-row">
            {INITIALS.map((initial, index) => (
              <Caption
                key={week[index]}
                className={`flex-1 text-center ${
                  week[index] === today ? 'font-semibold text-text' : ''
                }`}
              >
                {initial}
              </Caption>
            ))}
          </View>

          {habits.map(({ habit, cells }) => (
            <View key={habit.id} className="gap-2">
              <Body className="font-medium">{habit.name}</Body>
              <View className="flex-row">
                {cells.map((cell, index) => (
                  <View key={week[index]} className="flex-1 items-center">
                    <View
                      accessibilityLabel={fill(
                        strings.focus.cell[cell],
                        habit.name,
                        dayOfMonth(week[index]),
                      )}
                      className={`h-6 w-6 rounded-full ${CELL[cell]}`}
                    />
                  </View>
                ))}
              </View>
            </View>
          ))}
        </View>
      ) : null}

      <View className="gap-6 rounded-lg bg-surface p-4">
        <BlockHeader title={strings.focus.checkin} hint={strings.focus.checkinHint} />

        {RATINGS.map((rating) => (
          <WeekRating
            key={rating}
            rating={rating}
            value={now[rating]}
            onAnswer={(which, value) => writeCheckin(userId, { ...now, [which]: value })}
          />
        ))}

        {answered.length > 0 ? (
          <Caption>{fill(strings.focus.lastWeek, answered.join(', '))}</Caption>
        ) : null}
      </View>
    </>
  );
}
