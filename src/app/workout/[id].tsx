import { router, useLocalSearchParams } from 'expo-router';
import { View } from 'react-native';

import { Back } from '@/components/ui/back';
import { Button } from '@/components/ui/button';
import { Screen } from '@/components/ui/screen';
import { Caption, Muted } from '@/components/ui/typography';
import { WorkoutBadge } from '@/components/ui/workout-badge';
import { useSession } from '@/features/auth/session-provider';
import { ExerciseRow } from '@/features/today/exercise-row';
import { useStartWorkout } from '@/features/today/use-start-workout';
import { usePlan, useToday, workoutOn } from '@/features/today/use-today';
import { WorkoutSkeleton } from '@/features/today/workout-skeleton';
import { formatMinutes } from '@/lib/duration';
import { isWaiting } from '@/lib/is-waiting';
import { localDateToday } from '@/lib/local-date';
import { strings } from '@/strings';

/**
 * One workout of the phase, read before the day it falls on: what it asks, movement by
 * movement. It is built from the plan Hoje already keeps on the phone, so it opens in a
 * gym without signal too. It starts here as well: the sequence goes on from whichever workout
 * is done.
 */
export default function WorkoutPreviewScreen() {
  const { id, date } = useLocalSearchParams<{ id: string; date?: string }>();
  const { session } = useSession();
  const plan = usePlan(session?.user.id);
  const today = useToday(session?.user.id).data;
  const { begin, open, busy } = useStartWorkout(today);
  // Written for the day it falls on: a week that changes the sets shows them changed.
  const workout = plan.data ? workoutOn(plan.data, id, date || localDateToday()) : null;

  if (!workout) {
    return (
      <Screen title={strings.today.weekWorkouts} above={<Back />}>
        {isWaiting(plan) ? <WorkoutSkeleton /> : <Muted>{strings.today.previewMissing}</Muted>}
      </Screen>
    );
  }

  const meta = [
    workout.estimatedMinutes ? formatMinutes(workout.estimatedMinutes) : null,
    `${workout.exerciseCount} ${strings.today.exercises}`,
  ]
    .filter(Boolean)
    .join(', ');

  // One workout at a time: with another one open, this page leads back to that one.
  const other = open && open.programWorkoutId !== workout.id ? open : null;

  const footer = today?.inPhase ? (
    <>
      {other ? (
        <Caption>{strings.today.otherOpen.replace('%s', other.workoutCode ?? '')}</Caption>
      ) : today.doneToday && !open ? (
        <Caption>{strings.today.alreadyTrained}</Caption>
      ) : null}
      <Button
        label={
          other
            ? strings.today.resumeOther.replace('%s', other.workoutCode ?? '')
            : open
              ? strings.today.resume
              : strings.today.start
        }
        loading={busy}
        onPress={() =>
          // In place of the preview, so leaving the workout goes back to the tabs.
          void begin(workout, today.weekNumber, () => router.replace('/session'))
        }
      />
    </>
  ) : undefined;

  return (
    <Screen
      title={workout.name}
      footer={footer}
      subtitle={meta}
      above={<Back />}
      headerRight={<WorkoutBadge code={workout.code} size={34} onPage />}
    >
      <View className="gap-3 rounded-lg bg-surface px-4 py-3">
        {workout.exercises.map((exercise) => (
          <ExerciseRow
            key={exercise.id}
            exercise={exercise}
            workoutId={workout.id}
            date={date || localDateToday()}
            thumbSize={54}
          />
        ))}
      </View>
    </Screen>
  );
}
