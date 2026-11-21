import type { ReactNode } from 'react';
import { Pressable, View } from 'react-native';

type Props = {
  children: ReactNode;
  onPress?: () => void;
  accessibilityLabel?: string;
  /**
   * The one block that carries the screen. It is painted in the ink field, which in
   * the light theme makes it the dark thing on the page rather than one more white
   * rectangle, and gives the accent somewhere to live that is not grey.
   */
  tone?: 'surface' | 'ink';
  className?: string;
};

/**
 * A surface is separated from the ground by a step in tone, never by a line, never by
 * a shadow and never by a coloured edge across its top. Cards do not nest.
 */
export function Card({
  children,
  onPress,
  accessibilityLabel,
  tone = 'surface',
  className = '',
}: Props) {
  const body = (
    <View
      className={`overflow-hidden rounded-lg ${tone === 'ink' ? 'bg-ink' : 'bg-surface'} ${className}`}
    >
      <View className="gap-4 p-5">{children}</View>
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
      className="active:opacity-90"
    >
      {body}
    </Pressable>
  );
}
