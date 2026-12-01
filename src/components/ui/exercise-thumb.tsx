import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { Image } from 'expo-image';
import { useState } from 'react';
import { View } from 'react-native';

import { imageSource } from '@/features/exercises/media';
import { useThemeColors } from '@/theme';

type Props = {
  uri?: string | null;
  size?: number;
  label: string;
};

/**
 * The still of the movement. A movement with no picture, or one whose file does not
 * load, shows a drawn mark on the surface tone, never a broken frame.
 */
export function ExerciseThumb({ uri, size = 56, label }: Props) {
  const colors = useThemeColors();
  const [failed, setFailed] = useState<string | null>(null);
  const shown = uri && failed !== uri ? uri : null;

  return (
    <View
      style={{ width: size, height: size }}
      className="items-center justify-center overflow-hidden rounded-md bg-surface-muted"
    >
      {shown ? (
        <Image
          source={imageSource(shown)}
          recyclingKey={shown}
          accessibilityLabel={label}
          style={{ width: size, height: size }}
          contentFit="cover"
          cachePolicy="memory-disk"
          transition={120}
          onError={() => setFailed(shown)}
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
