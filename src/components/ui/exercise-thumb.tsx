import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { Image } from 'expo-image';
import { View } from 'react-native';

import { useThemeColors } from '@/theme';

type Props = {
  uri?: string | null;
  size?: number;
  label: string;
};

/**
 * The still of the movement. Three of the catalogue's exercises have no match in the
 * open set, so the placeholder is a drawn mark on the surface tone, never a broken frame.
 */
export function ExerciseThumb({ uri, size = 56, label }: Props) {
  const colors = useThemeColors();

  return (
    <View
      style={{ width: size, height: size }}
      className="items-center justify-center overflow-hidden rounded-md bg-surface-muted"
    >
      {uri ? (
        <Image
          source={{ uri }}
          accessibilityLabel={label}
          style={{ width: size, height: size }}
          contentFit="cover"
          transition={160}
        />
      ) : (
        <MaterialCommunityIcons
          name="arm-flex-outline"
          size={Math.round(size * 0.42)}
          color={colors.textMuted}
        />
      )}
    </View>
  );
}
