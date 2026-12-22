import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { View } from 'react-native';

import { WorkoutBadge } from '@/components/ui/workout-badge';
import { strings } from '@/strings';
import { useThemeColors } from '@/theme';

import type { Training } from './training';

type Props = { training: Training | null; size?: number; today?: boolean };

/** The letter of the day's workout, or the mark of a day off, on tiles of one size. */
export function TrainingTile({ training, size = 34, today = false }: Props) {
  const colors = useThemeColors();

  if (training?.kind === 'workout' && training.code) {
    return <WorkoutBadge code={training.code} size={size} today={today} />;
  }

  return (
    <View
      accessibilityLabel={training?.kind === 'rest' ? strings.diet.rest : undefined}
      style={{ width: size, height: size }}
      className="items-center justify-center rounded-sm bg-background"
    >
      {training ? (
        <MaterialCommunityIcons
          name={training.kind === 'rest' ? 'sleep' : 'dumbbell'}
          size={Math.round(size * 0.53)}
          color={colors.textMuted}
        />
      ) : null}
    </View>
  );
}
