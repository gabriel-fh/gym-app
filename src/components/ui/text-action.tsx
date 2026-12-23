import { Pressable } from 'react-native';

import { Body } from './typography';

type Props = {
  label: string;
  onPress: () => void;
  /** Quiet for the way out of the main action, such as skipping it. */
  tone?: 'text' | 'muted' | 'danger';
  disabled?: boolean;
  accessibilityLabel?: string;
};

const TONE = { text: 'text-text', muted: 'text-text-muted', danger: 'text-danger' } as const;

/**
 * The second action of a card: text on the left, across from the compact button. It takes
 * the button's height, so the two read as one line and either is easy to hit.
 */
export function TextAction({
  label,
  onPress,
  tone = 'text',
  disabled = false,
  accessibilityLabel,
}: Props) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      className="min-h-[48px] shrink justify-center active:opacity-60"
    >
      <Body className={`font-medium ${disabled ? 'text-text-muted' : TONE[tone]}`}>{label}</Body>
    </Pressable>
  );
}
