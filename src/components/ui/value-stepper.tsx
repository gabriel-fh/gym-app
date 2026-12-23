import { useState, type ReactNode } from 'react';
import { Text, TextInput, View } from 'react-native';

import { writeDecimal } from '@/lib/decimal';
import { strings } from '@/strings';
import { useThemeColors } from '@/theme';
import { fontFamily, typeScale } from '@/theme/tokens';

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
  /** What the number is about, over it and between the two buttons. */
  caption?: ReactNode;
  /**
   * Lets the number be typed. Off by default: the session's counts are set in the hand,
   * a tap after the set. A load is a number you already know, and stepping to 32 kg one
   * tap at a time is worse than typing it.
   */
  typeable?: boolean;
  /** Decimals, for the kilos that come in halves. */
  decimals?: boolean;
};

/**
 * A value set in the hand, a tap after the set: large, and still a step under the rest
 * clock, which is the one thing on the session that is read from the floor.
 */
const NUMERAL = { fontSize: 48, lineHeight: 50, letterSpacing: -1.4 } as const;

/** Wide and tall enough for a thumb that is chalked or still shaking. */
const STEP = { box: 72, height: 64 } as const;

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
 * the two targets beside it are 72 by 64, for hands that are chalked or still shaking.
 */
export function ValueStepper({
  value,
  onChange,
  min = 0,
  max = 999,
  step = 1,
  unit,
  label,
  caption,
  typeable = false,
  decimals = false,
}: Props) {
  const colors = useThemeColors();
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
        {...STEP}
        label={strings.session.less.replace('%s', label)}
        disabled={value <= min}
        onPress={() => onChange(Math.max(min, value - step))}
      />

      <View className="min-w-0 flex-1 items-center">
        {caption}
        <View className="flex-row items-baseline justify-center gap-1.5">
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
                ...NUMERAL,
                fontFamily: fontFamily.bold,
                fontVariant: ['tabular-nums'],
                color: colors.text,
                minWidth: 72,
                textAlign: 'center',
                padding: 0,
              }}
            />
          ) : (
            <Text
              style={{
                ...NUMERAL,
                fontVariant: ['tabular-nums'],
              }}
              className="font-bold text-text"
            >
              {writeDecimal(value)}
            </Text>
          )}
          {unit ? (
            <Text style={{ fontSize: typeScale.body.size }} className="font-medium text-text-muted">
              {unit}
            </Text>
          ) : null}
        </View>
      </View>

      <StepButton
        icon="plus"
        {...STEP}
        label={strings.session.more.replace('%s', label)}
        disabled={value >= max}
        onPress={() => onChange(Math.min(max, value + step))}
      />
    </View>
  );
}
