import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { Pressable, View } from 'react-native';

import { ExerciseThumb } from '@/components/ui/exercise-thumb';
import { Tally } from '@/components/ui/tally';
import { Body, Caption, Headline } from '@/components/ui/typography';
import { formatClock } from '@/lib/duration';
import { strings } from '@/strings';
import { useThemeColors } from '@/theme';

import { listAction, plannedLog } from './actions';
import { ExerciseCheck } from './exercise-check';
import { prescriptionOf, setsDone, type SessionExercise } from './model';

type Props = {
  exercise: SessionExercise;
  onOpen: () => void;
  onToggle: () => void;
  /** Logs the set the phase asks for and starts its rest, or only the rest. */
  onLog: () => void;
};

/** The name, what was asked and how much of it is in, heard in one go. */
export function exerciseLabel(exercise: SessionExercise): string {
  const { sets } = exercise.target;
  const progress = sets
    ? strings.session.setsProgress
        .replace('%s', String(setsDone(exercise)))
        .replace('%s', String(sets))
    : null;

  return [exercise.name, prescriptionOf(exercise), progress].filter(Boolean).join(', ');
}

const SPOKEN = {
  set: strings.session.logAndRest,
  left: strings.session.logLeft,
  right: strings.session.logRightAndRest,
} as const;

const SPOKEN_WITHOUT_REST = {
  set: strings.session.log,
  left: strings.session.logLeft,
  right: strings.session.logRight,
} as const;

/** What the button does, with the exercise it does it to: the screen holds several. */
function actionLabel(exercise: SessionExercise): string {
  const action = listAction(exercise);
  const seconds = exercise.target.restSeconds ?? 0;

  if (action === 'open') {
    return `${strings.session.openExercise}: ${exercise.name}`;
  }

  const words =
    action === 'rest'
      ? strings.session.restStart
      : (seconds > 0 ? SPOKEN : SPOKEN_WITHOUT_REST)[plannedLog(exercise) ?? 'set'];

  return [exercise.name, words, seconds > 0 ? formatClock(seconds) : null]
    .filter(Boolean)
    .join(', ');
}

/** The second line of the large button: which side, and the rest that follows. */
function logDetail(exercise: SessionExercise): string | null {
  if (listAction(exercise) === 'open') {
    return exercise.tracking === 'max_reps'
      ? strings.session.openForReps
      : strings.session.openForTime;
  }

  const seconds = exercise.target.restSeconds ?? 0;
  const planned = plannedLog(exercise);
  // The first side of a set is followed by the other side, not by a rest.
  const rest =
    seconds > 0 && planned !== 'left'
      ? strings.session.thenRest.replace('%s', formatClock(seconds))
      : null;
  const side =
    planned === 'left'
      ? strings.session.sideLeft
      : planned === 'right'
        ? strings.session.sideRight
        : null;

  return [side, rest].filter(Boolean).join(' ') || null;
}

/**
 * The exercise in hand, the large card: its picture, how many sets are in, read from a
 * metre away, and the one ember action of the list.
 */
export function CurrentExercise({ exercise, onOpen, onToggle, onLog }: Props) {
  const colors = useThemeColors();
  const opens = listAction(exercise) === 'open';
  const detail = logDetail(exercise);

  return (
    <View className="gap-3.5 rounded-lg bg-surface p-4">
      <View className="flex-row items-center">
        <ExerciseCheck done={false} name={exercise.name} onPress={onToggle} />

        <Pressable
          accessibilityRole="button"
          accessibilityLabel={exerciseLabel(exercise)}
          onPress={onOpen}
          className="min-w-0 flex-1 flex-row items-center gap-3.5 active:opacity-70"
        >
          <ExerciseThumb
            path={exercise.imagePath}
            uri={exercise.imageUrl}
            label={exercise.name}
            size={96}
          />

          <View className="min-w-0 flex-1">
            <Headline>{exercise.name}</Headline>
            <Body>{prescriptionOf(exercise)}</Body>
          </View>

          <MaterialCommunityIcons name="chevron-right" size={20} color={colors.textMuted} />
        </Pressable>
      </View>

      <View className="flex-row flex-wrap items-center justify-between gap-3">
        <View>
          <Tally total={exercise.target.sets ?? 0} done={setsDone(exercise)} size={36} />
        </View>

        <Pressable
          accessibilityRole="button"
          accessibilityLabel={actionLabel(exercise)}
          onPress={opens ? onOpen : onLog}
          className="min-h-[64px] shrink flex-row items-center gap-3 rounded-md bg-accent-fill py-2 pl-4 pr-5 active:opacity-85"
        >
          <MaterialCommunityIcons
            name={!opens ? 'plus' : exercise.tracking === 'max_reps' ? 'pencil' : 'timer-outline'}
            size={24}
            color={colors.onAccent}
          />
          <View className="shrink">
            <Headline className="text-on-accent">
              {opens ? strings.session.openExercise : strings.session.log}
            </Headline>
            {detail ? (
              <Caption className="text-on-accent" style={{ fontVariant: ['tabular-nums'] }}>
                {detail}
              </Caption>
            ) : null}
          </View>
        </Pressable>
      </View>
    </View>
  );
}

/**
 * An exercise still to come, in one line. Its button does what the large one does, so the
 * order of the phase is a suggestion: a busy bar is no reason to go looking for a set.
 */
export function NextExercise({ exercise, onOpen, onToggle, onLog }: Props) {
  const action = listAction(exercise);
  const seconds = exercise.target.restSeconds ?? 0;
  const planned = plannedLog(exercise);

  return (
    <View className="flex-row items-center rounded-lg bg-surface py-3 pl-3.5 pr-3">
      <ExerciseCheck done={false} name={exercise.name} onPress={onToggle} />

      <Pressable
        accessibilityRole="button"
        accessibilityLabel={exerciseLabel(exercise)}
        onPress={onOpen}
        className="-ml-1 min-h-[56px] min-w-0 flex-1 flex-row items-center gap-3 active:opacity-70"
      >
        <ExerciseThumb
          path={exercise.imagePath}
          uri={exercise.imageUrl}
          label={exercise.name}
          size={48}
        />

        <View className="min-w-0 flex-1">
          <Body numberOfLines={2}>{exercise.name}</Body>
          <Caption>{prescriptionOf(exercise)}</Caption>
          <View className="mt-1.5 flex-row flex-wrap items-center gap-2">
            <View>
              <Tally total={exercise.target.sets ?? 0} done={setsDone(exercise)} size={16} />
            </View>
            {planned === 'left' || planned === 'right' ? (
              <Caption>
                {planned === 'left' ? strings.session.sideLeft : strings.session.sideRight}
              </Caption>
            ) : null}
          </View>
        </View>
      </Pressable>

      {action ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={actionLabel(exercise)}
          onPress={action === 'open' ? onOpen : onLog}
          className="ml-1.5 min-h-[60px] min-w-[76px] items-center justify-center gap-px rounded-md bg-surface-muted px-2 active:opacity-70"
        >
          <Caption className="font-semibold text-text">
            {action === 'open'
              ? strings.session.openShort
              : action === 'rest'
                ? strings.session.restShort
                : strings.session.logShort}
          </Caption>
          {action !== 'open' && seconds > 0 ? (
            <Caption className="font-semibold" style={{ fontVariant: ['tabular-nums'] }}>
              {formatClock(seconds)}
            </Caption>
          ) : null}
        </Pressable>
      ) : null}
    </View>
  );
}
