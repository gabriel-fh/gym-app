import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { View } from 'react-native';

import { WorkoutBadge } from '@/components/ui/workout-badge';
import { strings } from '@/strings';
import { useThemeColors } from '@/theme';

import type { Training } from './training';

type Props = {
  training: Training | null;
  size?: number;
  today?: boolean;
  /** Loose on the page, where the quiet tile needs a tone of its own to hold a letter. */
  onPage?: boolean;
};

/** The letter of the day's workout, or the mark of a day off, on tiles of one size. */
export function TrainingTile({ training, size = 34, today = false, onPage = false }: Props) {
  const colors = useThemeColors();

  if (training?.kind === 'workout' && training.code) {
    return <WorkoutBadge code={training.code} size={size} today={today} onPage={onPage} />;
  }

  return (
    <View
      accessibilityLabel={training?.kind === 'rest' ? strings.diet.rest : undefined}
      style={{ width: size, height: size }}
      className={`items-center justify-center rounded-sm ${
        today ? 'bg-accent-fill' : 'bg-background'
      }`}
    >
      {training ? (
        <MaterialCommunityIcons
          name={training.kind === 'rest' ? 'sleep' : 'dumbbell'}
          size={Math.round(size * 0.53)}
          color={today ? colors.onAccent : colors.textMuted}
        />
      ) : null}
    </View>
  );
}
