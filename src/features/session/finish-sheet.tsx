import {
  BottomSheetBackdrop,
  BottomSheetModal,
  BottomSheetTextInput,
  BottomSheetView,
  type BottomSheetBackdropProps,
} from '@gorhom/bottom-sheet';
import { forwardRef, useCallback, useState } from 'react';
import { View } from 'react-native';

import { Sheet } from '@/components/ui/sheet';
import { Button } from '@/components/ui/button';
import { Scale } from '@/components/ui/scale';
import { Caption, Headline, Label } from '@/components/ui/typography';
import { strings } from '@/strings';
import { useThemeColors } from '@/theme';
import { fontFamily, radius, typeScale } from '@/theme/tokens';

import type { CheckIn } from './persist';

type Props = {
  /** Written into the sheet's heading, so the numbers have something to be about. */
  summary: string;
  onFinish: (checkIn: CheckIn) => void;
};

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
      <BottomSheetBackdrop
        {...props}
        appearsOnIndex={0}
        disappearsOnIndex={-1}
        opacity={0.4}
        pressBehavior="close"
      />
    ),
    [],
  );

  return (
    <Sheet
      ref={ref}
      enablePanDownToClose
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

          <View className="gap-5">
            <Scale
              label={strings.session.effort}
              words={strings.session.effortWords}
              value={effort}
              onChange={setEffort}
            />
            <Scale
              label={strings.session.energy}
              words={strings.session.fiveWords}
              value={energy}
              onChange={setEnergy}
            />
            <Scale
              label={strings.session.sleep}
              words={strings.session.fiveWords}
              value={sleep}
              onChange={setSleep}
            />
          </View>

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
                fontFamily: fontFamily.regular,
                fontSize: typeScale.body.size,
              }}
            />
          </View>

          <Button
            label={strings.session.save}
            icon="flag-checkered"
            onPress={() => onFinish({ effort, energy, sleep, notes: notes.trim() || null })}
          />
        </View>
      </BottomSheetView>
    </Sheet>
  );
});
