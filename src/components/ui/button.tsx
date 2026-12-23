import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { ActivityIndicator, Pressable, Text, View } from 'react-native';

import { useThemeColors } from '@/theme';
import { typeScale } from '@/theme/tokens';

type Variant = 'primary' | 'secondary' | 'ghost' | 'danger';
type Size = 'lg' | 'md';

type Props = {
  label: string;
  onPress: () => void;
  variant?: Variant;
  size?: Size;
  icon?: keyof typeof MaterialCommunityIcons.glyphMap;
  disabled?: boolean;
  loading?: boolean;
  /** Only a pinned footer takes the whole width; inside a card the action is compact. */
  fullWidth?: boolean;
  /** Said instead of the label when the words around the button carry part of the meaning. */
  accessibilityLabel?: string;
  testID?: string;
};

// The primary action is painted in the closed-down ember and lettered in near-white.
// The open ember is a signal elsewhere and never sits under a letter.
const container: Record<Variant, string> = {
  primary: 'bg-accent-fill active:opacity-85',
  secondary: 'bg-surface-muted active:opacity-75',
  ghost: 'bg-transparent active:opacity-60',
  danger: 'bg-transparent active:opacity-60',
};

const label: Record<Variant, string> = {
  primary: 'text-on-accent',
  secondary: 'text-text',
  ghost: 'text-text-muted',
  danger: 'text-danger',
};

const height: Record<Size, number> = { lg: 56, md: 48 };

export function Button({
  label: text,
  onPress,
  variant = 'primary',
  size = 'lg',
  icon,
  disabled = false,
  loading = false,
  fullWidth = true,
  accessibilityLabel,
  testID,
}: Props) {
  const colors = useThemeColors();
  const inactive = disabled || loading;

  const tint = inactive
    ? colors.textMuted
    : variant === 'primary'
      ? colors.onAccent
      : variant === 'danger'
        ? colors.danger
        : variant === 'ghost'
          ? colors.textMuted
          : colors.text;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: inactive, busy: loading }}
      accessibilityLabel={accessibilityLabel ?? text}
      disabled={inactive}
      onPress={onPress}
      testID={testID}
      style={{ minHeight: height[size] }}
      className={`flex-row items-center justify-center gap-2.5 rounded-md ${
        fullWidth ? 'w-full px-6' : variant === 'ghost' ? 'self-start px-0' : 'self-start px-6'
      } ${loading ? 'bg-surface-muted' : disabled ? 'bg-background' : container[variant]}`}
    >
      {/* The label keeps its place while it waits, so a compact button does not shrink. */}
      {icon ? (
        <MaterialCommunityIcons
          name={icon}
          size={21}
          color={tint}
          style={{ opacity: loading ? 0 : 1 }}
        />
      ) : null}
      <Text
        style={{
          fontSize: size === 'lg' && fullWidth ? typeScale.headline.size : typeScale.body.size,
          letterSpacing: -0.2,
          opacity: loading ? 0 : 1,
        }}
        className={`text-center font-semibold ${inactive ? 'text-text-muted' : label[variant]}`}
      >
        {text}
      </Text>
      {loading ? (
        <View className="absolute inset-0 items-center justify-center">
          <ActivityIndicator color={tint} />
        </View>
      ) : null}
    </Pressable>
  );
}
