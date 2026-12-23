import { View } from 'react-native';

import RangeSlider from '@/components/ui/reacticx/molecules/range-slider';
import { strings } from '@/strings';
import { useThemeColors } from '@/theme';

import { Body, Caption } from './typography';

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
 * The numbers written on the bar: both ends and every five between them. All of them would
 * be a ruler to read, and none leaves the hand guessing where the scale starts.
 */
function numbersOn(count: number, startsAt: number): Record<number, string> {
  const last = startsAt + count - 1;

  return Object.fromEntries(
    Array.from({ length: count }, (_, index) => startsAt + index)
      .filter((value) => value === startsAt || value === last || value % 5 === 0)
      .map((value) => [value - startsAt + 1, String(value)]),
  );
}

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
  const word = answered ? words[step - 1] : '';

  return (
    <View className="gap-2">
      <View className="flex-row items-baseline justify-between gap-3">
        <Body className="shrink">{label}</Body>

        {answered ? (
          <View className="shrink flex-row items-baseline gap-2">
            <Body style={{ fontVariant: ['tabular-nums'] }} className="font-semibold">
              {value}
            </Body>
            {word ? <Caption className="shrink">{word}</Caption> : null}
          </View>
        ) : (
          <Caption>{strings.common.unanswered}</Caption>
        )}
      </View>

      <RangeSlider
        accessibilityLabel={label}
        valueText={
          answered
            ? [value, word].filter((part) => part !== '').join(', ')
            : strings.common.unanswered
        }
        value={step}
        min={0}
        max={words.length}
        step={1}
        showTicks
        blankStart
        labels={numbersOn(words.length, startsAt)}
        onValueChange={(next) => onChange(next === 0 ? null : startsAt + next - 1)}
        onRelease={onSettle}
        trackColor={colors.surfaceMuted}
        // Unanswered it goes grey: in ember it reads as a zero already given.
        thumbColor={answered ? colors.accentFill : colors.textMuted}
        tickColor={colors.textMuted}
      />
    </View>
  );
}
