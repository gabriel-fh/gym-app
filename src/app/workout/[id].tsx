import { useLocalSearchParams } from 'expo-router';
import { View } from 'react-native';

import { Back } from '@/components/ui/back';
import { Screen } from '@/components/ui/screen';
import { Label, Muted } from '@/components/ui/typography';
import { WorkoutBadge } from '@/components/ui/workout-badge';
import { useSession } from '@/features/auth/session-provider';
import { ExerciseRow } from '@/features/today/exercise-row';
import { usePlan, workoutOn } from '@/features/today/use-today';
import { WorkoutSkeleton } from '@/features/today/workout-skeleton';
import { formatMinutes } from '@/lib/duration';
import { localDateToday } from '@/lib/local-date';
import { strings } from '@/strings';

/**
 * One workout of the phase, read before the day it falls on: what it asks, movement by
 * movement. It is built from the plan Hoje already keeps on the phone, so it opens in a
 * gym without signal too. Starting stays on Hoje, where the day decides which one is owed.
 */
export default function WorkoutPreviewScreen() {
  const { id, date } = useLocalSearchParams<{ id: string; date?: string }>();
  const { session } = useSession();
  const plan = usePlan(session?.user.id);
  // Written for the day it falls on: a week that changes the sets shows them changed.
  const workout = plan.data ? workoutOn(plan.data, id, date || localDateToday()) : null;

  if (!workout) {
    return (
      <Screen title={strings.today.weekWorkouts} above={<Back />}>
        {plan.isLoading ? <WorkoutSkeleton /> : <Muted>{strings.today.previewMissing}</Muted>}
      </Screen>
    );
  }

  const meta = [
    workout.estimatedMinutes ? formatMinutes(workout.estimatedMinutes) : null,
    `${workout.exerciseCount} ${strings.today.exercises}`,
  ]
    .filter(Boolean)
    .join(' · ');

  return (
    <Screen
      title={workout.name}
      subtitle={meta}
      above={
        <View className="flex-row items-center justify-between">
          <Back />
          <WorkoutBadge code={workout.code} size={40} />
        </View>
      }
    >
      <View className="gap-3">
        <Label>{strings.today.previewExercises}</Label>

        <View className="gap-4 rounded-lg bg-surface p-4">
          {workout.exercises.map((exercise) => (
            <ExerciseRow
              key={exercise.id}
              exercise={exercise}
              workoutId={workout.id}
              date={date || localDateToday()}
              thumbSize={56}
            />
          ))}
        </View>
      </View>
    </Screen>
  );
}
