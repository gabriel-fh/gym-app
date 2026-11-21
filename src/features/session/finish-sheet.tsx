import {
  BottomSheetBackdrop,
  BottomSheetModal,
  BottomSheetTextInput,
  BottomSheetView,
  type BottomSheetBackdropProps,
} from '@gorhom/bottom-sheet';
import { forwardRef, useCallback, useState } from 'react';
import { Text, View } from 'react-native';

import { Button } from '@/components/ui/button';
import ElasticSlider from '@/components/ui/reacticx/micro-interactions/elastic-slider';
import { Caption, Headline, Label } from '@/components/ui/typography';
import { strings } from '@/strings';
import { useThemeColors } from '@/theme';
import { radius, typeScale } from '@/theme/tokens';

import type { CheckIn } from './persist';

type Props = {
  /** Written into the sheet's heading, so the numbers have something to be about. */
  summary: string;
  onFinish: (checkIn: CheckIn) => void;
};

/**
 * A scale answered by dragging, with both ends named. The row of ten numbers it
 * replaced was ten targets for one answer; this is one target, and the names say what
 * the ends mean so the number is not a number out of nowhere.
 *
 * It starts in the middle and only counts as answered once touched, because the
 * check-in is optional and a slider that is born with a value would invent one.
 */
function Scale({
  label,
  low,
  high,
  max,
  value,
  onChange,
}: {
  label: string;
  low: string;
  high: string;
  max: number;
  value: number | null;
  onChange: (value: number) => void;
}) {
  const colors = useThemeColors();
  const middle = Math.round((1 + max) / 2);

  return (
    <View className="gap-2">
      <View className="flex-row items-baseline justify-between gap-3">
        <Label>{label}</Label>
        <Text
          style={{ fontSize: typeScale.headline.size, fontVariant: ['tabular-nums'] }}
          className={`font-bold ${value === null ? 'text-text-muted' : 'text-text'}`}
        >
          {value === null ? '—' : `${value} / ${max}`}
        </Text>
      </View>

      {/*
        The ends are named outside the slider: inside, the registry lays the two labels
        and the track in one row of intrinsic widths, and a long word pushes the whole
        row past the screen.
      */}
      <ElasticSlider.Root
        defaultValue={middle}
        min={1}
        max={max}
        step={1}
        isStepped
        onValueChange={(next) => onChange(Math.round(next))}
        style={{ width: '100%' }}
      >
        <ElasticSlider.Track>
          <ElasticSlider.Fill color={colors.accentFill} />
        </ElasticSlider.Track>
      </ElasticSlider.Root>

      <View className="flex-row items-center justify-between gap-3">
        <Caption>{low}</Caption>
        <Caption>{high}</Caption>
      </View>
    </View>
  );
}

/**
 * The three taps that close the day. Everything here is optional, because a check-in
 * that blocks the way out is a check-in that gets answered with nonsense, and nonsense
 * is worse for the phase report than nothing.
 */
export const FinishSheet = forwardRef<BottomSheetModal, Props>(function FinishSheet(
  { summary, onFinish },
  ref,
) {
  const colors = useThemeColors();
  const [effort, setEffort] = useState<number | null>(null);
  const [energy, setEnergy] = useState<number | null>(null);
  const [sleep, setSleep] = useState<number | null>(null);
  const [notes, setNotes] = useState('');

  const backdrop = useCallback(
    (props: BottomSheetBackdropProps) => (
      <BottomSheetBackdrop {...props} appearsOnIndex={0} disappearsOnIndex={-1} opacity={0.4} />
    ),
    [],
  );

  return (
    <BottomSheetModal
      ref={ref}
      backdropComponent={backdrop}
      backgroundStyle={{ backgroundColor: colors.surface, borderRadius: radius.lg }}
      handleIndicatorStyle={{ backgroundColor: colors.border }}
    >
      <BottomSheetView>
        <View className="gap-5 px-5 pb-10 pt-2">
          <View className="gap-1">
            <Headline>{strings.session.finishTitle}</Headline>
            <Caption style={{ fontVariant: ['tabular-nums'] }}>{summary}</Caption>
          </View>

          <Scale
            label={strings.session.effort}
            low={strings.session.effortLow}
            high={strings.session.effortHigh}
            max={10}
            value={effort}
            onChange={setEffort}
          />
          <Scale
            label={strings.session.energy}
            low={strings.session.scaleLow}
            high={strings.session.scaleHigh}
            max={5}
            value={energy}
            onChange={setEnergy}
          />
          <Scale
            label={strings.session.sleep}
            low={strings.session.scaleLow}
            high={strings.session.scaleHigh}
            max={5}
            value={sleep}
            onChange={setSleep}
          />

          <View className="gap-2">
            <Label>{strings.session.notes}</Label>
            <BottomSheetTextInput
              value={notes}
              onChangeText={setNotes}
              placeholder={strings.session.notesPlaceholder}
              placeholderTextColor={colors.textMuted}
              multiline
              style={{
                minHeight: 72,
                padding: 14,
                borderRadius: radius.sm,
                backgroundColor: colors.surfaceMuted,
                color: colors.text,
                fontSize: typeScale.body.size,
              }}
            />
          </View>

          <Button
            label={strings.session.save}
            icon="flag-checkered"
            onPress={() =>
              onFinish({ effort, energy, sleep, notes: notes.trim() || null })
            }
          />
        </View>
      </BottomSheetView>
    </BottomSheetModal>
  );
});
