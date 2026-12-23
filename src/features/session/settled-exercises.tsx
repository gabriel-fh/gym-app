import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { useState } from 'react';
import { Pressable, View } from 'react-native';

import { Tally } from '@/components/ui/tally';
import { Caption, Muted } from '@/components/ui/typography';
import { formatClock } from '@/lib/duration';
import { strings } from '@/strings';
import { useThemeColors } from '@/theme';

import { exerciseLabel } from './exercise-block';
import { ExerciseCheck } from './exercise-check';
import { prescriptionOf, setsDone, type SessionExercise } from './model';

type Actions = {
  onOpen: (exercise: SessionExercise) => void;
  onToggle: (exercise: SessionExercise) => void;
  onRest: (exercise: SessionExercise) => void;
};

/** Past this many the settled ones fold, or the exercise in hand leaves the first screen. */
const SHOWN = 2;

function counted(count: number, one: string, many: string): string | null {
  return count === 0 ? null : count === 1 ? one : many.replace('%s', String(count));
}

/** "3 exercícios feitos, 1 pulado". */
function summaryOf(exercises: readonly SessionExercise[]): string {
  const skipped = exercises.filter((entry) => entry.status === 'skipped').length;

  return [
    counted(
      exercises.length - skipped,
      strings.session.settledDoneOne,
      strings.session.settledDone,
    ),
    counted(skipped, strings.session.settledSkippedOne, strings.session.settledSkipped),
  ]
    .filter(Boolean)
    .join(', ');
}

/** Done or dropped: a loose line on the page, out of the way of what is still owed. */
function SettledRow({
  exercise,
  onOpen,
  onToggle,
  onRest,
}: { exercise: SessionExercise } & Actions) {
  const colors = useThemeColors();
  const skipped = exercise.status === 'skipped';
  const reason = exercise.skipReason ?? strings.session.skipped;
  const seconds = exercise.target.restSeconds ?? 0;

  return (
    <View className="min-h-[60px] flex-row items-center px-4">
      <ExerciseCheck done={!skipped} name={exercise.name} onPress={() => onToggle(exercise)} />

      <Pressable
        accessibilityRole="button"
        accessibilityLabel={skipped ? `${exercise.name}, ${reason}` : exerciseLabel(exercise)}
        onPress={() => onOpen(exercise)}
        className="min-h-[56px] min-w-0 flex-1 justify-center active:opacity-60"
      >
        <Muted>{exercise.name}</Muted>
        <View className="flex-row flex-wrap items-center gap-x-3">
          <Caption>{skipped ? reason : prescriptionOf(exercise)}</Caption>
          {skipped ? null : (
            <View>
              <Tally total={exercise.target.sets ?? 0} done={setsDone(exercise)} size={13} quiet />
            </View>
          )}
        </View>
      </Pressable>

      {seconds > 0 && !skipped ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${exercise.name}, ${strings.session.restStart}, ${formatClock(seconds)}`}
          onPress={() => onRest(exercise)}
          className="min-h-[56px] flex-row items-center gap-2 pl-3 active:opacity-60"
        >
          <Muted style={{ fontVariant: ['tabular-nums'] }}>{formatClock(seconds)}</Muted>
          <MaterialCommunityIcons name="play" size={20} color={colors.textMuted} />
        </Pressable>
      ) : null}
    </View>
  );
}

/**
 * What is settled, over the exercise in hand and in the order of the phase, so nothing
 * moves when an exercise closes. More than two fold into a single line.
 */
export function SettledExercises({
  exercises,
  ...actions
}: { exercises: readonly SessionExercise[] } & Actions) {
  const colors = useThemeColors();
  const [open, setOpen] = useState(false);
  const folds = exercises.length > SHOWN;

  if (exercises.length === 0) {
    return null;
  }

  return (
    <View>
      {folds ? (
        <Pressable
          accessibilityRole="button"
          accessibilityState={{ expanded: open }}
          accessibilityLabel={summaryOf(exercises)}
          onPress={() => setOpen((current) => !current)}
          className="min-h-[56px] flex-row items-center px-4 active:opacity-60"
        >
          <View className="w-11">
            <View className="w-7 items-center">
              <MaterialCommunityIcons name="check-all" size={22} color={colors.textMuted} />
            </View>
          </View>
          <Muted className="flex-1">{summaryOf(exercises)}</Muted>
          <MaterialCommunityIcons
            name={open ? 'chevron-up' : 'chevron-down'}
            size={20}
            color={colors.textMuted}
          />
        </Pressable>
      ) : null}

      {!folds || open
        ? exercises.map((exercise) => (
            <SettledRow key={exercise.id} exercise={exercise} {...actions} />
          ))
        : null}
    </View>
  );
}
