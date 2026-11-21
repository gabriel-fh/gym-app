import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { Pressable, Text, View } from 'react-native';

import { useThemeColors } from '@/theme';
import { minTouchTarget, typeScale } from '@/theme/tokens';

type Props = {
  value: number;
  onChange: (value: number) => void;
  min?: number;
  max?: number;
  step?: number;
  /** Printed after the number, at the small size: "reps", "s", "kg". */
  unit?: string;
  label: string;
};

function Step({
  icon,
  onPress,
  disabled,
  label,
}: {
  icon: 'minus' | 'plus';
  onPress: () => void;
  disabled: boolean;
  label: string;
}) {
  const colors = useThemeColors();

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      disabled={disabled}
      onPress={onPress}
      style={{ width: minTouchTarget, height: minTouchTarget }}
      className={`items-center justify-center rounded-md ${
        disabled ? 'bg-background' : 'bg-surface-muted active:opacity-70'
      }`}
    >
      <MaterialCommunityIcons
        name={icon}
        size={26}
        color={disabled ? colors.textMuted : colors.text}
      />
    </Pressable>
  );
}

/**
 * The one number a set is logged with, set without the keyboard. The brief's rule for
 * the session screen is zero typing: the value opens on what the phase asked for and
 * the two targets beside it are 56 dp, for hands that are chalked or still shaking.
 */
export function ValueStepper({
  value,
  onChange,
  min = 0,
  max = 999,
  step = 1,
  unit,
  label,
}: Props) {
  return (
    <View accessibilityLabel={label} className="flex-row items-center justify-between gap-4">
      <Step
        icon="minus"
        label={`Diminuir ${label}`}
        disabled={value <= min}
        onPress={() => onChange(Math.max(min, value - step))}
      />

      <View className="flex-1 flex-row items-baseline justify-center gap-2">
        <Text
          style={{
            fontSize: typeScale.display.size,
            lineHeight: typeScale.display.lineHeight,
            letterSpacing: typeScale.display.tracking,
            fontVariant: ['tabular-nums'],
          }}
          className="font-bold text-text"
        >
          {value}
        </Text>
        {unit ? (
          <Text
            style={{ fontSize: typeScale.headline.size }}
            className="font-medium text-text-muted"
          >
            {unit}
          </Text>
        ) : null}
      </View>

      <Step
        icon="plus"
        label={`Aumentar ${label}`}
        disabled={value >= max}
        onPress={() => onChange(Math.min(max, value + step))}
      />
    </View>
  );
}
