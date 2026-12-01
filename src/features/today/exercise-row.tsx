import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { router } from 'expo-router';
import { Pressable, View } from 'react-native';

import { ExerciseThumb } from '@/components/ui/exercise-thumb';
import { Body, Caption } from '@/components/ui/typography';
import { useThemeColors } from '@/theme';

import type { PlannedExercise } from './use-today';

type Props = {
  exercise: PlannedExercise;
  workoutId: string;
  /** The date the prescription is written for. */
  date: string | null;
  thumbSize?: number;
};

/** A movement of a workout as a list shows it. It opens the movement, by its line. */
export function ExerciseRow({ exercise, workoutId, date, thumbSize = 48 }: Props) {
  const colors = useThemeColors();

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${exercise.name}, ${exercise.prescription}`}
      onPress={() =>
        router.push({
          pathname: '/movement/[id]',
          params: {
            id: exercise.id,
            workout: workoutId,
            ...(date ? { date } : {}),
          },
        })
      }
      className="min-h-12 flex-row items-center gap-3.5 active:opacity-70"
    >
      <ExerciseThumb
        path={exercise.imagePath}
        uri={exercise.imageUrl}
        label={exercise.name}
        size={thumbSize}
      />
      <View className="flex-1 gap-0.5">
        <Body numberOfLines={2}>{exercise.name}</Body>
        <Caption>{exercise.prescription}</Caption>
      </View>
      <MaterialCommunityIcons name="chevron-right" size={20} color={colors.textMuted} />
    </Pressable>
  );
}
