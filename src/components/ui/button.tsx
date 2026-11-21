import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { ActivityIndicator, Pressable, Text, View } from 'react-native';

import { useThemeColors } from '@/theme';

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
  /** Off for an action that should not read as the screen's main move. */
  fullWidth?: boolean;
  testID?: string;
};

// Ember fills a block and never carries small text; the light theme would fail
// contrast if it did.
const container: Record<Variant, string> = {
  primary: 'bg-accent active:opacity-85',
  secondary: 'border-[1.5px] border-text bg-transparent active:opacity-60',
  ghost: 'bg-transparent active:opacity-60',
  danger: 'border-[1.5px] border-danger bg-transparent active:opacity-60',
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
  testID,
}: Props) {
  const colors = useThemeColors();
  const inactive = disabled || loading;

  const tint =
    variant === 'primary'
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
      accessibilityLabel={text}
      disabled={inactive}
      onPress={onPress}
      testID={testID}
      style={{ height: height[size] }}
      className={`flex-row items-center justify-center gap-2 rounded-md ${
        fullWidth ? 'w-full px-6' : variant === 'ghost' ? 'self-start px-0' : 'self-start px-6'
      } ${container[variant]} ${inactive ? 'opacity-40' : ''}`}
    >
      {loading ? (
        <ActivityIndicator color={tint} />
      ) : (
        <>
          {icon ? <MaterialCommunityIcons name={icon} size={20} color={tint} /> : null}
          <View>
            <Text
              style={{ letterSpacing: 0.2 }}
              className={`text-center font-bold ${
                size === 'lg' ? 'text-[17px]' : 'text-base'
              } ${label[variant]}`}
            >
              {text}
            </Text>
          </View>
        </>
      )}
    </Pressable>
  );
}
