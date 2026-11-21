import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { router } from 'expo-router';
import { Pressable } from 'react-native';

import { strings } from '@/strings';
import { useThemeColors } from '@/theme';

/** The way out of a screen the stack pushed, since no screen here wears a header bar. */
export function Back() {
  const colors = useThemeColors();

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={strings.common.back}
      onPress={() => router.back()}
      className="-ml-2 h-11 w-11 items-center justify-center rounded-md active:opacity-60"
    >
      <MaterialCommunityIcons name="chevron-left" size={28} color={colors.text} />
    </Pressable>
  );
}
