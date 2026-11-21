import type { ReactNode } from 'react';
import { View } from 'react-native';

import { Pressable } from '@/components/ui/reacticx/atoms/pressable';

type Props = {
  children: ReactNode;
  onPress?: () => void;
  accessibilityLabel?: string;
  className?: string;
};

/**
 * Just enough travel to say the block took the touch, with the lightest tap under it.
 * A card is a large target; anything more reads as a toy.
 */
const PRESS = { scale: 0.985, useSpring: true, damping: 18, stiffness: 320 } as const;

/**
 * A surface is separated from the ground by a step in tone, never by a line, never by
 * a shadow and never by a coloured edge across its top. Cards do not nest.
 *
 * There is one card treatment, not two. The dark field that used to mark the block
 * that matters put a black slab on a paper page, and what it marked it also hid.
 * Weight comes from size, from the photographs and from the one ember action.
 */
export function Card({
  children,
  onPress,
  accessibilityLabel,
  className = '',
}: Props) {
  const body = (
    <View className={`overflow-hidden rounded-lg bg-surface ${className}`}>
      <View className="gap-4 p-4">{children}</View>
    </View>
  );

  if (!onPress) {
    return body;
  }

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      onPress={onPress}
      pressAnimation={PRESS}
      feedback={{ haptic: true, hapticType: 'light' }}
    >
      {body}
    </Pressable>
  );
}
