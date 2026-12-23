import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { Image } from 'expo-image';
import { View } from 'react-native';

import { useExerciseImage } from '@/features/exercises/exercise-image';
import { useThemeColors } from '@/theme';

type Props = {
  /** The picture's path in the bucket. */
  path?: string | null;
  /** A URL saved by an older build, used when there is no path. */
  uri?: string | null;
  size?: number;
  label: string;
};

/**
 * The still of the movement. A movement with no picture, or one whose file does not
 * load, shows a drawn mark on the surface tone, never a broken frame.
 */
export function ExerciseThumb({ path, uri, size = 56, label }: Props) {
  const colors = useThemeColors();
  const image = useExerciseImage(path, uri);

  return (
    <View
      style={{ width: size, height: size }}
      className="items-center justify-center overflow-hidden rounded-md bg-surface-muted"
    >
      {image ? (
        <Image
          source={image.source}
          recyclingKey={image.source.cacheKey ?? image.source.uri}
          accessibilityLabel={label}
          style={{ width: size, height: size }}
          contentFit="cover"
          cachePolicy="memory-disk"
          transition={120}
          onLoad={image.onLoad}
          onError={image.onError}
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
