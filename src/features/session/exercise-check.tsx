import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { Pressable, View } from 'react-native';

import { haptics } from '@/lib/haptics';
import { strings } from '@/strings';
import { useThemeColors } from '@/theme';

type Props = {
  done: boolean;
  /** The exercise it settles, for who hears the screen instead of seeing it. */
  name: string;
  onPress: () => void;
};

/**
 * The mark of an exercise being settled, by hand. It closes the exercise whatever its
 * sets say, because a day where the bar was slippery and four sets was the honest
 * answer is still a day that was done.
 */
export function ExerciseCheck({ done, name, onPress }: Props) {
  const colors = useThemeColors();

  return (
    <Pressable
      accessibilityRole="checkbox"
      accessibilityState={{ checked: done }}
      accessibilityLabel={strings.session.markExercise.replace('%s', name)}
      onPress={() => {
        haptics.mark(!done);
        onPress();
      }}
      className="min-h-[56px] w-11 justify-center active:opacity-60"
    >
      {done ? (
        <View className="w-7 items-center">
          <MaterialCommunityIcons name="check" size={22} color={colors.textMuted} />
        </View>
      ) : (
        <View style={{ borderColor: colors.textMuted }} className="h-7 w-7 rounded-sm border-2" />
      )}
    </Pressable>
  );
}
