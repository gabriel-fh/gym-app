import { Text, View } from 'react-native';

import RangeSlider from '@/components/ui/reacticx/molecules/range-slider';
import { Caption, Label } from '@/components/ui/typography';
import { useThemeColors } from '@/theme';
import { typeScale } from '@/theme/tokens';

type Props = {
  label: string;
  /** One word per step, so the number means something. Index 0 is the value 1. */
  words: readonly string[];
  value: number | null;
  onChange: (value: number | null) => void;
};

/**
 * One question of the check-in: the name, the answer, and the bar that sets it.
 *
 * The answer is a number and the word that number means. Naming only the two ends,
 * the way a form does, leaves every value in between unexplained and puts two lines
 * of grey text under each question; naming the value itself says what a 7 is, which
 * is the only reason the scale is there.
 *
 * The bar is the registry's `range-slider`: it has a tick per step, which a rating
 * from one to ten needs, and a tap anywhere on it commits, so the whole check-in is
 * three taps with a hand that has just let go of the bar.
 */
export function CheckInScale({ label, words, value, onChange }: Props) {
  const colors = useThemeColors();
  const answered = value !== null;

  return (
    <View className="gap-2.5">
      <View className="flex-row items-baseline justify-between gap-3">
        <Label>{label}</Label>

        <View className="flex-row items-baseline gap-2">
          <Text
            style={{
              fontSize: typeScale.headline.size,
              letterSpacing: typeScale.headline.tracking,
              fontVariant: ['tabular-nums'],
            }}
            className={`font-bold ${answered ? 'text-text' : 'text-text-muted'}`}
          >
            {answered ? value : '—'}
          </Text>
          {answered ? <Caption>{words[value - 1]}</Caption> : null}
        </View>
      </View>

      <RangeSlider
        accessibilityLabel={label}
        value={value ?? 0}
        min={0}
        max={words.length}
        step={1}
        showTicks
        // Zero is the bar at rest, which is the question still unanswered.
        onValueChange={(next) => onChange(next === 0 ? null : next)}
        // Ember is the cursor, not the field: a bar filled in the accent paints a
        // third of the sheet in it and leaves a stray sliver when nothing is answered.
        trackColor={colors.surfaceMuted}
        fillColor={colors.border}
        thumbColor={colors.accentFill}
        tickColor={colors.textMuted}
      />
    </View>
  );
}
