import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { Image } from 'expo-image';
import { useEffect, useRef } from 'react';
import { View } from 'react-native';

import { useReduceMotion } from '@/lib/reduce-motion';
import { useThemeColors } from '@/theme';

import { useExerciseImage } from './exercise-image';

type Props = {
  /** The catalog's drawing of the movement in motion. */
  animationPath?: string | null;
  /** The GIF I made of the movement from a clip of mine. */
  ownAnimationPath?: string | null;
  imagePath?: string | null;
  /** A still saved as a URL by an older build. */
  imageUrl?: string | null;
  /** The still is mine, which goes before anything of the catalog's. */
  ownImage?: boolean;
  height: number;
  /** A header too short for a portrait photo shows the still whole, not cut to fill. */
  wholeStill?: boolean;
  label: string;
};

/**
 * The header of a movement. Of the catalog's pictures the animation goes first, because
 * it shows the movement better than any still. What is mine goes before both: my GIF,
 * then my photo. A file that does not load gives way to the next, and the last to the
 * drawn mark. With reduced motion on, what moves holds on its first position.
 *
 * The catalog's animations are line drawings on white, so they sit whole on a white
 * ground. My GIF sits whole too, on the screen's own ground: it was shot to show the
 * movement from head to feet, and filling the frame would cut both off. The stills fill
 * the frame.
 */
export function MovementMedia({
  animationPath,
  ownAnimationPath,
  imagePath,
  imageUrl,
  ownImage = false,
  height,
  wholeStill = false,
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
  const drawing = useExerciseImage(animationPath);
  const clip = useExerciseImage(ownImage ? ownAnimationPath : null);
  const still = useExerciseImage(imagePath, imageUrl);

  const order = ownImage
    ? [
        clip && { image: clip, kind: 'clip' as const },
        still && { image: still, kind: 'still' as const },
        drawing && { image: drawing, kind: 'drawing' as const },
      ]
    : [
        drawing && { image: drawing, kind: 'drawing' as const },
        still && { image: still, kind: 'still' as const },
      ];
  const shown = order.find((entry) => Boolean(entry)) || null;

  if (!shown) {
    return (
      <View style={{ height }} className="w-full items-center justify-center bg-surface-muted">
        <MaterialCommunityIcons name="arm-flex-outline" size={56} color={colors.textMuted} />
      </View>
    );
  }

  const whole = wholeStill || shown.kind !== 'still';

  return (
    <View
      style={{
        height,
        backgroundColor:
          shown.kind === 'drawing' ? '#ffffff' : whole ? colors.surfaceMuted : undefined,
      }}
      className="w-full"
    >
      <Image
        ref={image}
        source={shown.image.source}
        // The GIF is megabytes the first time: its opening frame holds the place meanwhile.
        placeholder={shown.kind === 'clip' && still ? still.source : undefined}
        placeholderContentFit="contain"
        recyclingKey={shown.image.source.cacheKey ?? shown.image.source.uri}
        accessibilityLabel={label}
        style={{ width: '100%', height }}
        contentFit={whole ? 'contain' : 'cover'}
        cachePolicy="memory-disk"
        autoplay={!reduceMotion}
        transition={160}
        onLoad={shown.image.onLoad}
        onError={shown.image.onError}
      />
    </View>
  );
}
