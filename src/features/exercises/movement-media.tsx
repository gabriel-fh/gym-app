import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { Image } from 'expo-image';
import { useState } from 'react';
import { View } from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';

import { useThemeColors } from '@/theme';

import { imageSource } from './media';

type Props = {
  animationUrl: string | null;
  imageUrl: string | null;
  height: number;
  label: string;
};

/**
 * The header of a movement. The animation shows the movement better than any still, so
 * it comes first; a file that does not load gives way to the still, and the still to the
 * drawn mark. With reduced motion on, the animation holds on its first position.
 *
 * The animations are line drawings on white, so they sit whole on a white ground; the
 * stills are photographs and fill the frame.
 */
export function MovementMedia({ animationUrl, imageUrl, height, label }: Props) {
  const colors = useThemeColors();
  const reduceMotion = useReducedMotion();
  const [failed, setFailed] = useState<readonly string[]>([]);

  const animation = animationUrl && !failed.includes(animationUrl) ? animationUrl : null;
  const still = imageUrl && !failed.includes(imageUrl) ? imageUrl : null;
  const shown = animation ?? still;

  if (!shown) {
    return (
      <View style={{ height }} className="w-full items-center justify-center bg-surface-muted">
        <MaterialCommunityIcons name="arm-flex-outline" size={56} color={colors.textMuted} />
      </View>
    );
  }

  return (
    <View style={{ height, backgroundColor: animation ? '#ffffff' : undefined }} className="w-full">
      <Image
        source={imageSource(shown)}
        recyclingKey={shown}
        accessibilityLabel={label}
        style={{ width: '100%', height }}
        contentFit={animation ? 'contain' : 'cover'}
        cachePolicy="memory-disk"
        autoplay={!reduceMotion}
        transition={160}
        onError={() => setFailed((list) => [...list, shown])}
      />
    </View>
  );
}
