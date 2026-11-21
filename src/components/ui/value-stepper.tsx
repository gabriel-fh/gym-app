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
  /**
   * `display` is the count a screen is built around. `inline` is a value set in the
   * hand, a tap after the set: it has no business competing with the rest clock, which
   * is the one thing on the session that is read from the floor.
   */
  size?: 'display' | 'inline';
};

function Step({
  icon,
  onPress,
  disabled,
  label,
  box,
}: {
  icon: 'minus' | 'plus';
  onPress: () => void;
  disabled: boolean;
  label: string;
  box: number;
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
  size = 'display',
}: Props) {
  const big = size === 'display';
  const box = big ? minTouchTarget : 48;
  const numeral = big ? typeScale.display : { size: 40, lineHeight: 42, tracking: -1.4 };

  return (
    <View accessibilityLabel={label} className="flex-row items-center justify-between gap-4">
      <Step
        icon="minus"
        box={box}
        label={`Diminuir ${label}`}
        disabled={value <= min}
        onPress={() => onChange(Math.max(min, value - step))}
      />

      <View className="flex-1 flex-row items-baseline justify-center gap-2">
        <Text
          style={{
            fontSize: numeral.size,
            lineHeight: numeral.lineHeight,
            letterSpacing: numeral.tracking,
            fontVariant: ['tabular-nums'],
          }}
          className="font-bold text-text"
        >
          {value}
        </Text>
        {unit ? (
          <Text
            style={{ fontSize: big ? typeScale.headline.size : typeScale.body.size }}
            className="font-medium text-text-muted"
          >
            {unit}
          </Text>
        ) : null}
      </View>

      <Step
        icon="plus"
        box={box}
        label={`Aumentar ${label}`}
        disabled={value >= max}
        onPress={() => onChange(Math.min(max, value + step))}
      />
    </View>
  );
}
