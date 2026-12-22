import { Text, View } from 'react-native';

import RangeSlider from '@/components/ui/reacticx/molecules/range-slider';
import { strings } from '@/strings';
import { useThemeColors } from '@/theme';
import { typeScale } from '@/theme/tokens';

import { Caption, Label } from './typography';

type Props = {
  label: string;
  /** One word per step, so the number means something. */
  words: readonly string[];
  value: number | null;
  onChange: (value: number | null) => void;
  /** The hand left the bar: the answer is settled and the screen can move on. */
  onSettle?: () => void;
  /** The number the first word stands for. Effort starts at 1, reps in reserve at 0. */
  startsAt?: number;
};

/**
 * One rated question: the name, the answer, and the bar that sets it.
 *
 * The answer is a number and the word that number means. Naming only the two ends,
 * the way a form does, leaves every value in between unexplained and puts two lines
 * of grey text under each question; naming the value itself says what a 7 is, which
 * is the only reason the scale is there.
 *
 * The bar is the registry's `range-slider`: it has a tick per step, which a rating
 * needs, and a tap anywhere on it commits, so it can be answered with a hand that
 * has just let go of the bar. Every rating in the app is this one control: a row of
 * numbered buttons for one question and a bar for the next is two controls for one
 * kind of answer.
 */
export function Scale({ label, words, value, onChange, onSettle, startsAt = 1 }: Props) {
  const answered = value !== null;
  const colors = useThemeColors();

  // The bar at rest is the question still unanswered, so the steps start one along.
  const step = answered ? value - startsAt + 1 : 0;

  return (
    <View className="gap-2.5">
      <View className="min-h-7 flex-row items-baseline justify-between gap-3">
        <Label>{label}</Label>

        {answered ? (
          <View className="flex-row items-baseline gap-2">
            <Text
              style={{
                fontSize: typeScale.headline.size,
                letterSpacing: typeScale.headline.tracking,
                fontVariant: ['tabular-nums'],
              }}
              className="font-bold text-text"
            >
              {value}
            </Text>
            <Caption>{words[step - 1]}</Caption>
          </View>
        ) : (
          <Caption>{strings.common.unanswered}</Caption>
        )}
      </View>

      <RangeSlider
        accessibilityLabel={label}
        value={step}
        min={0}
        max={words.length}
        step={1}
        showTicks
        onValueChange={(next) => onChange(next === 0 ? null : startsAt + next - 1)}
        onRelease={onSettle}
        // Ember is the cursor, not the field: a bar filled in the accent paints a
        // third of the sheet in it and leaves a stray sliver when nothing is answered.
        trackColor={colors.surfaceMuted}
        fillColor={colors.border}
        // Unanswered it goes grey: in ember it reads as a zero already given.
        thumbColor={answered ? colors.accentFill : colors.textMuted}
        tickColor={colors.textMuted}
      />
    </View>
  );
}
