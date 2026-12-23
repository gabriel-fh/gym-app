import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { View } from 'react-native';

import { useThemeColors } from '@/theme';

import { Body } from './typography';

/** One place a screen reports what the server refused, named and recoverable. */
export function FormError({ message }: { message: string | null }) {
  const colors = useThemeColors();

  if (!message) {
    return null;
  }

  return (
    <View
      accessibilityLiveRegion="polite"
      className="flex-row items-start gap-3 rounded-md bg-surface p-4"
    >
      <MaterialCommunityIcons
        name="alert-circle-outline"
        size={20}
        color={colors.danger}
        style={{ marginTop: 1 }}
      />
      <Body className="flex-1 font-medium">{message}</Body>
    </View>
  );
}
