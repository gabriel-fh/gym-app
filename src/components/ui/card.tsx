import type { ReactNode } from 'react';
import { Pressable, View } from 'react-native';

type Props = {
  children: ReactNode;
  onPress?: () => void;
  accessibilityLabel?: string;
  /** The day that asks something of me: an ember tab across the top. */
  marked?: boolean;
  className?: string;
};

/**
 * One surface, one elevation cue. The border carries it, never a border under a
 * shadow, and cards never nest.
 */
export function Card({ children, onPress, accessibilityLabel, marked, className = '' }: Props) {
  const body = (
    <View
      className={`overflow-hidden rounded-md border border-border bg-surface ${className}`}
    >
      {marked ? <View className="h-[3px] w-full bg-accent" /> : null}
      <View className="gap-3 p-5">{children}</View>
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
      className="active:opacity-80"
    >
      {body}
    </Pressable>
  );
}
