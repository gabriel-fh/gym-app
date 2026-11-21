import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { Pressable, Text, View } from 'react-native';

import { ExerciseThumb } from '@/components/ui/exercise-thumb';
import { Tally } from '@/components/ui/tally';
import { Body, Caption } from '@/components/ui/typography';
import { strings } from '@/strings';
import { useThemeColors } from '@/theme';
import { minTouchTarget, typeScale } from '@/theme/tokens';

import { prescriptionOf, setsDone, type SessionExercise } from './model';
import { formatClock } from './rest-timer';

type Props = {
  exercise: SessionExercise;
  onOpen: () => void;
  onToggle: () => void;
  onStartRest: () => void;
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
 * long the rest after each one is. Tapping the block opens it; the rest row starts the
 * clock without opening anything.
 */
export function ExerciseBlock({ exercise, onOpen, onToggle, onStartRest }: Props) {
  const colors = useThemeColors();
  const done = setsDone(exercise);
  const skipped = exercise.status === 'skipped';
  const rest = exercise.target.restSeconds ?? 0;

  return (
    <View className="overflow-hidden rounded-lg bg-surface">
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
          <ExerciseThumb uri={exercise.imageUrl} label={exercise.name} size={58} />

          <View className="min-w-0 flex-1 gap-1.5">
            <Body numberOfLines={2} className={skipped ? 'text-text-muted' : ''}>
              {exercise.name}
            </Body>

            <Caption>
              {skipped ? (exercise.skipReason ?? strings.session.skipped) : prescriptionOf(exercise)}
            </Caption>

            {skipped ? null : <Tally total={exercise.target.sets ?? 0} done={done} />}
          </View>

          <MaterialCommunityIcons name="chevron-right" size={22} color={colors.textMuted} />
        </Pressable>
      </View>

      {rest > 0 && !skipped ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${strings.session.restBetween}, ${formatClock(rest)}`}
          onPress={onStartRest}
          style={{ minHeight: minTouchTarget }}
          className="flex-row items-center gap-3 border-t border-background px-4 active:opacity-70"
        >
          <Text
            style={{ fontSize: typeScale.body.size, fontVariant: ['tabular-nums'] }}
            className="font-medium text-text"
          >
            {formatClock(rest)}
          </Text>

          <Caption className="flex-1">{strings.session.restBetween}</Caption>

          <MaterialCommunityIcons name="play" size={24} color={colors.text} />
        </Pressable>
      ) : null}
    </View>
  );
}
