import { useLocalSearchParams } from 'expo-router';
import { View } from 'react-native';

import { Back } from '@/components/ui/back';
import { ExerciseThumb } from '@/components/ui/exercise-thumb';
import { Screen } from '@/components/ui/screen';
import { Body, Caption, Label, Muted } from '@/components/ui/typography';
import { WorkoutBadge } from '@/components/ui/workout-badge';
import { useSession } from '@/features/auth/session-provider';
import { usePlan, workoutOn } from '@/features/today/use-today';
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
        {plan.isLoading ? null : <Muted>{strings.today.previewMissing}</Muted>}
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
            <View key={exercise.id} className="flex-row items-center gap-3.5">
              <ExerciseThumb uri={exercise.imageUrl} label={exercise.name} size={56} />
              <View className="flex-1 gap-0.5">
                <Body numberOfLines={2}>{exercise.name}</Body>
                <Caption>{exercise.prescription}</Caption>
              </View>
            </View>
          ))}
        </View>
      </View>
    </Screen>
  );
}
