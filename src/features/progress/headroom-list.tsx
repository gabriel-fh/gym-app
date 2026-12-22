import { format } from 'date-fns';
import { View } from 'react-native';

import { Choice } from '@/components/ui/choice';
import { Body, Caption } from '@/components/ui/typography';
import type { Grade, Headroom, HeadroomExercise, Target } from '@/features/progress/model';
import { fromLocalDate } from '@/lib/local-date';
import { strings } from '@/strings';

const GRADE_LABEL: Record<Grade, string> = {
  below: strings.progress.gradeBelow,
  above: strings.progress.gradeAbove,
  ceiling: strings.progress.gradeCeiling,
  inRange: strings.progress.gradeInRange,
  noTarget: strings.progress.gradeNoTarget,
};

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

function Row({ exercise }: { exercise: HeadroomExercise }) {
  const asked = askedOf(exercise.target);
  const did = exercise.values.join(', ');

  return (
    <View className="gap-0.5 py-2.5">
      <View className="flex-row items-center gap-3">
        <Body numberOfLines={1} className="min-w-0 flex-1 font-medium">
          {exercise.name}
        </Body>

        <Caption className={LOUD.has(exercise.grade) ? 'font-bold text-text' : ''}>
          {GRADE_LABEL[exercise.grade]}
        </Caption>
      </View>

      <Caption style={{ fontVariant: ['tabular-nums'] }}>
        {asked ? `${did} · ${strings.progress.asked.toLowerCase()} ${asked}` : did}
      </Caption>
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
    return <Caption>{strings.progress.headroomEmpty}</Caption>;
  }

  return (
    <View className="gap-3">
      {workouts.length > 1 ? (
        <Choice
          size="chip"
          scroll
          label={strings.progress.headroom}
          options={workouts.map((entry) => ({ value: entry.workoutId, label: entry.code }))}
          selected={[workout.workoutId]}
          onToggle={onSelect}
        />
      ) : null}

      <Caption>
        {`${workout.name} · ${strings.progress.headroomDate.replace(
          '%s',
          format(fromLocalDate(workout.date), 'dd/MM'),
        )}`}
      </Caption>

      <View className="rounded-lg bg-surface px-4 py-1">
        {workout.exercises.map((exercise) => (
          <Row key={exercise.exerciseId} exercise={exercise} />
        ))}
      </View>
    </View>
  );
}
