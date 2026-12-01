import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { Image } from 'expo-image';
import { useEffect, useRef } from 'react';
import { View } from 'react-native';

import { useReduceMotion } from '@/lib/reduce-motion';
import { useThemeColors } from '@/theme';

import { useExerciseImage } from './exercise-image';

type Props = {
  animationPath?: string | null;
  imagePath?: string | null;
  /** A still saved as a URL by an older build. */
  imageUrl?: string | null;
  /** The still is a photo I chose, which goes before anything of the catalog's. */
  ownImage?: boolean;
  height: number;
  label: string;
};

/**
 * The header of a movement. Of the catalog's pictures the animation goes first, because
 * it shows the movement better than any still; a photo of mine goes before both. A file
 * that does not load gives way to the next, and the last to the drawn mark. With reduced
 * motion on, the animation holds on its first position.
 *
 * The animations are line drawings on white, so they sit whole on a white ground; the
 * stills fill the frame.
 */
export function MovementMedia({
  animationPath,
  imagePath,
  imageUrl,
  ownImage = false,
  height,
  label,
}: Props) {
  const colors = useThemeColors();
  const reduceMotion = useReduceMotion();
  const image = useRef<Image>(null);

  // autoplay is read only when the file loads, so one already playing is told directly.
  useEffect(() => {
    void (reduceMotion ? image.current?.stopAnimating() : image.current?.startAnimating())?.catch(
      () => undefined,
    );
  }, [reduceMotion]);
  const animation = useExerciseImage(animationPath);
  const still = useExerciseImage(imagePath, imageUrl);

  const order = ownImage
    ? [still && { image: still, drawing: false }, animation && { image: animation, drawing: true }]
    : [animation && { image: animation, drawing: true }, still && { image: still, drawing: false }];
  const shown = order.find((entry) => Boolean(entry)) || null;

  if (!shown) {
    return (
      <View style={{ height }} className="w-full items-center justify-center bg-surface-muted">
        <MaterialCommunityIcons name="arm-flex-outline" size={56} color={colors.textMuted} />
      </View>
    );
  }

  return (
    <View
      style={{ height, backgroundColor: shown.drawing ? '#ffffff' : undefined }}
      className="w-full"
    >
      <Image
        ref={image}
        source={shown.image.source}
        recyclingKey={shown.image.source.cacheKey ?? shown.image.source.uri}
        accessibilityLabel={label}
        style={{ width: '100%', height }}
        contentFit={shown.drawing ? 'contain' : 'cover'}
        cachePolicy="memory-disk"
        autoplay={!reduceMotion}
        transition={160}
        onError={shown.image.onError}
      />
    </View>
  );
}
