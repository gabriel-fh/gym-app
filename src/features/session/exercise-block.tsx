import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { Pressable, View } from 'react-native';

import { ExerciseThumb } from '@/components/ui/exercise-thumb';
import { Tally } from '@/components/ui/tally';
import { Body, Caption } from '@/components/ui/typography';
import { strings } from '@/strings';
import { useThemeColors } from '@/theme';

import { plannedLog } from './actions';
import { prescriptionOf, setsDone, type SessionExercise } from './model';
import { RestRow } from './rest-row';
import type { RestState } from './rest-timer';

type Props = {
  exercise: SessionExercise;
  rest: RestState;
  onOpen: () => void;
  onToggle: () => void;
  onStartRest: () => void;
  onStopRest: () => void;
};

/**
 * The mark of an exercise being settled, by hand. It closes the exercise whatever its
 * sets say, because a day where the bar was slippery and four sets was the honest
 * answer is still a day that was done.
 */
function Check({ done, onPress, label }: { done: boolean; onPress: () => void; label: string }) {
  const colors = useThemeColors();

  return (
    <Pressable
      accessibilityRole="checkbox"
      accessibilityState={{ checked: done }}
      accessibilityLabel={label}
      onPress={onPress}
      hitSlop={10}
      style={{ width: 28, height: 28, borderWidth: done ? 0 : 2, borderColor: colors.border }}
      className={`items-center justify-center rounded-sm ${
        done ? 'bg-accent-fill' : 'bg-transparent'
      } active:opacity-70`}
    >
      {done ? <MaterialCommunityIcons name="check" size={19} color={colors.onAccent} /> : null}
    </Pressable>
  );
}

/**
 * One exercise of the day, as a block you work through rather than a step you are put
 * in. The whole workout is on the screen at once: what is coming, what is in, and how
 * long the rest after each one is. Tapping the block opens it; the rest row logs the set
 * the phase asks for and starts its clock, without opening anything.
 */
const LOG_LABEL = {
  set: strings.session.logAndRest,
  left: strings.session.logLeft,
  right: strings.session.logRightAndRest,
  none: null,
} as const;

export function ExerciseBlock({
  exercise,
  rest,
  onOpen,
  onToggle,
  onStartRest,
  onStopRest,
}: Props) {
  const colors = useThemeColors();
  const done = setsDone(exercise);
  const skipped = exercise.status === 'skipped';
  const restSeconds = exercise.target.restSeconds ?? 0;

  const settled = exercise.status !== 'pending';

  return (
    <View
      // Done or dropped, it steps back: the list is what is still owed.
      style={{ opacity: settled ? 0.55 : 1 }}
      className="overflow-hidden rounded-lg bg-surface"
    >
      <View className="flex-row items-center gap-3.5 p-4">
        <Check
          done={exercise.status === 'done'}
          onPress={onToggle}
          label={`${exercise.name}, concluído`}
        />

        <Pressable
          accessibilityRole="button"
          accessibilityLabel={exercise.name}
          onPress={onOpen}
          className="min-w-0 flex-1 flex-row items-center gap-3.5 active:opacity-70"
        >
          <ExerciseThumb
            path={exercise.imagePath}
            uri={exercise.imageUrl}
            label={exercise.name}
            size={58}
          />

          <View className="min-w-0 flex-1 gap-1.5">
            <Body numberOfLines={2} className={skipped ? 'text-text-muted' : ''}>
              {exercise.name}
            </Body>

            <Caption>
              {skipped
                ? (exercise.skipReason ?? strings.session.skipped)
                : prescriptionOf(exercise)}
            </Caption>

            {skipped ? null : <Tally total={exercise.target.sets ?? 0} done={done} />}
          </View>

          <MaterialCommunityIcons name="chevron-right" size={22} color={colors.textMuted} />
        </Pressable>
      </View>

      {restSeconds > 0 && !skipped ? (
        <RestRow
          plannedSeconds={restSeconds}
          rest={rest}
          exerciseId={exercise.id}
          onStart={onStartRest}
          onStop={onStopRest}
          logs={LOG_LABEL[plannedLog(exercise) ?? 'none']}
          inset
        />
      ) : null}
    </View>
  );
}
