import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { Pressable } from 'react-native';

import { useThemeColors } from '@/theme';
import { minTouchTarget } from '@/theme/tokens';

/** One tap less or one tap more, beside the number it changes. */
export function StepButton({
  icon,
  onPress,
  disabled = false,
  label,
  box = minTouchTarget,
}: {
  icon: 'minus' | 'plus';
  onPress: () => void;
  disabled?: boolean;
  label: string;
  box?: number;
}) {
  const colors = useThemeColors();

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      disabled={disabled}
      onPress={onPress}
      style={{ width: box, height: box }}
      className={`items-center justify-center rounded-md ${
        disabled ? 'bg-background' : 'bg-surface-muted active:opacity-70'
      }`}
    >
      <MaterialCommunityIcons
        name={icon}
        size={Math.round(box * 0.46)}
        color={disabled ? colors.textMuted : colors.text}
      />
    </Pressable>
  );
}
