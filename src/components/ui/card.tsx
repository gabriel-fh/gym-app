import type { ReactNode } from 'react';
import { Pressable, View } from 'react-native';

type Props = {
  children: ReactNode;
  onPress?: () => void;
  accessibilityLabel?: string;
  /** The day that asks something of me: an ember edge down its left side. */
  marked?: boolean;
  className?: string;
};

/**
 * A surface is separated from the ground by a step in tone, never by a line and never
 * by a shadow. Cards do not nest.
 */
export function Card({ children, onPress, accessibilityLabel, marked, className = '' }: Props) {
  const body = (
    <View className={`overflow-hidden rounded-lg bg-surface ${className}`}>
      <View className="flex-row">
        {marked ? <View className="w-1 bg-accent" /> : null}
        <View className="flex-1 gap-4 p-5">{children}</View>
      </View>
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
