import { useState } from 'react';
import { Text, TextInput, View } from 'react-native';

import { writeDecimal } from '@/lib/decimal';
import { useThemeColors } from '@/theme';
import { minTouchTarget, typeScale } from '@/theme/tokens';

import { StepButton } from './step-button';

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
  /**
   * Lets the number be typed. Off by default: the session's counts are set in the hand,
   * a tap after the set. A load is a number you already know, and stepping to 32 kg one
   * tap at a time is worse than typing it.
   */
  typeable?: boolean;
  /** Decimals, for the kilos that come in halves. */
  decimals?: boolean;
};

/** Reads what was typed, in either separator, and keeps it inside the bounds. */
function read(text: string, min: number, max: number, decimals: boolean): number | null {
  const cleaned = text.replace(',', '.').replace(/[^0-9.]/g, '');

  if (cleaned === '' || cleaned === '.') {
    return null;
  }

  const parsed = Number(cleaned);

  if (!Number.isFinite(parsed)) {
    return null;
  }

  return Math.min(
    max,
    Math.max(min, decimals ? Math.round(parsed * 100) / 100 : Math.round(parsed)),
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
  typeable = false,
  decimals = false,
}: Props) {
  const colors = useThemeColors();
  const big = size === 'display';
  const box = big ? minTouchTarget : 48;
  const numeral = big ? typeScale.display : { size: 40, lineHeight: 42, tracking: -1.4 };
  // Null while the number is not being typed, so stepping it still shows through.
  const [typed, setTyped] = useState<string | null>(null);

  const commit = () => {
    if (typed !== null) {
      const next = read(typed, min, max, decimals);
      setTyped(null);

      if (next !== null && next !== value) {
        onChange(next);
      }
    }
  };

  return (
    <View accessibilityLabel={label} className="flex-row items-center justify-between gap-4">
      <StepButton
        icon="minus"
        box={box}
        label={`Diminuir ${label}`}
        disabled={value <= min}
        onPress={() => onChange(Math.max(min, value - step))}
      />

      <View className="flex-1 flex-row items-baseline justify-center gap-2">
        {typeable ? (
          <TextInput
            accessibilityLabel={label}
            value={typed ?? writeDecimal(value)}
            onChangeText={setTyped}
            onBlur={commit}
            onSubmitEditing={commit}
            keyboardType={decimals ? 'decimal-pad' : 'number-pad'}
            returnKeyType="done"
            selectTextOnFocus
            maxLength={6}
            style={{
              fontSize: numeral.size,
              lineHeight: numeral.lineHeight,
              letterSpacing: numeral.tracking,
              fontVariant: ['tabular-nums'],
              color: colors.text,
              minWidth: 72,
              textAlign: 'center',
              padding: 0,
            }}
            className="font-bold"
          />
        ) : (
          <Text
            style={{
              fontSize: numeral.size,
              lineHeight: numeral.lineHeight,
              letterSpacing: numeral.tracking,
              fontVariant: ['tabular-nums'],
            }}
            className="font-bold text-text"
          >
            {writeDecimal(value)}
          </Text>
        )}
        {unit ? (
          <Text
            style={{ fontSize: big ? typeScale.headline.size : typeScale.body.size }}
            className="font-medium text-text-muted"
          >
            {unit}
          </Text>
        ) : null}
      </View>

      <StepButton
        icon="plus"
        box={box}
        label={`Aumentar ${label}`}
        disabled={value >= max}
        onPress={() => onChange(Math.min(max, value + step))}
      />
    </View>
  );
}
