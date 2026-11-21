import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { Text, View } from 'react-native';

import { useThemeColors } from '@/theme';

/** One place a screen reports what the server refused, named and recoverable. */
export function FormError({ message }: { message: string | null }) {
  const colors = useThemeColors();

  if (!message) {
    return null;
  }

  return (
    <View
      accessibilityLiveRegion="polite"
      className="flex-row items-start gap-3 rounded-sm bg-surface-muted p-4"
    >
      <MaterialCommunityIcons name="alert-circle-outline" size={20} color={colors.danger} />
      <Text className="flex-1 font-medium text-[15px] leading-5 text-text">{message}</Text>
    </View>
  );
}
