import { ActivityIndicator, Pressable, Text, View } from 'react-native';

import { minTouchTarget } from '@/theme/tokens';

type Variant = 'primary' | 'secondary' | 'ghost';

type Props = {
  label: string;
  onPress: () => void;
  variant?: Variant;
  disabled?: boolean;
  loading?: boolean;
  testID?: string;
};

// Ember carries fills and large shapes, never small text: in the light theme
// orange text does not reach AA.
const container: Record<Variant, string> = {
  primary: 'bg-accent active:opacity-80',
  secondary: 'bg-surface border border-border active:opacity-80',
  ghost: 'active:opacity-60',
};

const label: Record<Variant, string> = {
  primary: 'text-on-accent',
  secondary: 'text-text',
  ghost: 'text-text-muted',
};

export function Button({
  label: text,
  onPress,
  variant = 'primary',
  disabled = false,
  loading = false,
  testID,
}: Props) {
  const inactive = disabled || loading;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: inactive, busy: loading }}
      accessibilityLabel={text}
      disabled={inactive}
      onPress={onPress}
      testID={testID}
      style={{ minHeight: minTouchTarget }}
      className={`w-full items-center justify-center rounded-lg px-5 ${container[variant]} ${
        inactive ? 'opacity-50' : ''
      }`}
    >
      {loading ? (
        <ActivityIndicator />
      ) : (
        <View>
          <Text className={`text-center font-bold text-lg ${label[variant]}`}>{text}</Text>
        </View>
      )}
    </Pressable>
  );
}
