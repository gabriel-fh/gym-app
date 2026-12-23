import { format } from 'date-fns';
import { View } from 'react-native';

import { BlockHeader } from '@/components/ui/block-header';
import { Card } from '@/components/ui/card';
import { Segments } from '@/components/ui/segments';
import { Body, Caption, Headline } from '@/components/ui/typography';
import type { Grade, Headroom, HeadroomExercise, Target } from '@/features/progress/model';
import { writeDecimal } from '@/lib/decimal';
import { fromLocalDate } from '@/lib/local-date';
import { strings } from '@/strings';

const NUMBERS = { fontVariant: ['tabular-nums' as const] };

const GRADE_LABEL: Record<Grade, string> = {
  below: strings.progress.gradeBelow,
  above: strings.progress.gradeAbove,
  ceiling: strings.progress.gradeCeiling,
  inRange: strings.progress.gradeInRange,
  noTarget: strings.progress.gradeNoTarget,
};

/** Past this many the workouts do not fit beside the title and take a row of their own. */
const BESIDE_TITLE = 3;
const SEGMENT = 52;

/** The two that call for a change next time carry the weight; the rest recede. */
const LOUD: ReadonlySet<Grade> = new Set<Grade>(['below', 'above']);

const UNIT: Record<'reps' | 'seconds', string> = {
  reps: strings.assessment.unitReps,
  seconds: strings.assessment.unitSeconds,
};

/** What the week asked, written the way the phase writes it: sets by range. */
function askedOf(target: Target): string | null {
  if (target.unit === null) {
    return null;
  }

  const min = target.min ?? target.max;
  const max = target.max ?? target.min;

  if (min === null || max === null) {
    return null;
  }

  const range =
    min === max
      ? String(min)
      : strings.progress.rangeOf.replace('%s', String(min)).replace('%s', String(max));
  const body = target.sets
    ? strings.progress.setsBy.replace('%s', String(target.sets)).replace('%s', range)
    : range;

  return `${body} ${UNIT[target.unit]}`;
}

function Row({ exercise, first }: { exercise: HeadroomExercise; first: boolean }) {
  const asked = askedOf(exercise.target);

  return (
    <View className={`py-2.5 ${first ? '' : 'border-t border-border'}`}>
      <View className="flex-row items-baseline justify-between gap-3">
        <Body className="min-w-0 flex-1 font-medium">{exercise.name}</Body>

        <Body className={LOUD.has(exercise.grade) ? 'font-semibold' : 'text-text-muted'}>
          {GRADE_LABEL[exercise.grade]}
        </Body>
      </View>

      <View className="flex-row items-baseline justify-between gap-3">
        <Body style={NUMBERS} className="shrink">
          {exercise.values.map(writeDecimal).join(', ')}
        </Body>

        {asked ? (
          <Body style={NUMBERS} className="shrink text-right text-text-muted">
            {strings.progress.asked.replace('%s', asked)}
          </Body>
        ) : null}
      </View>
    </View>
  );
}

type Props = {
  workouts: readonly Headroom[];
  selected: string;
  onSelect: (workoutId: string) => void;
};

/**
 * One workout at a time, because the comparison that matters is within a workout: what
 * to change the next time this one comes round.
 */
export function HeadroomList({ workouts, selected, onSelect }: Props) {
  const workout = workouts.find((entry) => entry.workoutId === selected) ?? workouts[0];

  if (!workout) {
    return (
      <Card>
        <BlockHeader title={strings.progress.headroom} hint={strings.progress.headroomEmpty} />
      </Card>
    );
  }

  const beside = workouts.length <= BESIDE_TITLE;
  const picker =
    workouts.length > 1 ? (
      <Segments
        options={workouts.map((entry) => ({ value: entry.workoutId, label: entry.code }))}
        selected={workout.workoutId}
        onSelect={onSelect}
      />
    ) : null;

  return (
    <View className="rounded-lg bg-surface px-4 pb-1.5 pt-4">
      <View className="flex-row items-center justify-between gap-3">
        <Headline className="min-w-0 flex-1">{strings.progress.headroom}</Headline>
        {picker && beside ? (
          <View style={{ width: workouts.length * SEGMENT }}>{picker}</View>
        ) : null}
      </View>

      {picker && !beside ? <View className="py-2">{picker}</View> : null}

      <Caption className="pt-1">
        {strings.progress.headroomHint
          .replace('%s', workout.name)
          .replace('%s', format(fromLocalDate(workout.date), 'dd/MM'))}
      </Caption>

      <View className="pt-1.5">
        {workout.exercises.length === 0 ? (
          <Body className="py-2.5 text-text-muted">{strings.progress.headroomNoSets}</Body>
        ) : (
          workout.exercises.map((exercise, index) => (
            <Row key={exercise.exerciseId} exercise={exercise} first={index === 0} />
          ))
        )}
      </View>
    </View>
  );
}
