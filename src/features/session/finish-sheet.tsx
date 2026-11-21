import {
  BottomSheetBackdrop,
  BottomSheetModal,
  BottomSheetTextInput,
  BottomSheetView,
  type BottomSheetBackdropProps,
} from '@gorhom/bottom-sheet';
import { forwardRef, useCallback, useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import { Button } from '@/components/ui/button';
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
 * A scale set with one tap. Ten numbers in a row is denser than a chip group and it is
 * what the scale actually is, so the row is the control: no slider to drag with a
 * shaking hand, no stepper to press eight times.
 */
function Scale({
  label,
  max,
  value,
  onChange,
}: {
  label: string;
  max: number;
  value: number | null;
  onChange: (value: number | null) => void;
}) {
  const colors = useThemeColors();

  return (
    <View className="gap-2">
      <Label>{label}</Label>

      <View className="flex-row gap-1.5">
        {Array.from({ length: max }, (_, index) => {
          const number = index + 1;
          const picked = value === number;

          return (
            <Pressable
              key={number}
              accessibilityRole="button"
              accessibilityState={{ selected: picked }}
              accessibilityLabel={`${label} ${number}`}
              // Tapping the chosen number again clears it: the check-in is optional.
              onPress={() => onChange(picked ? null : number)}
              style={{ height: 44, borderRadius: radius.sm }}
              className={`flex-1 items-center justify-center ${
                picked ? 'bg-accent-fill' : 'bg-surface-muted'
              } active:opacity-70`}
            >
              <Text
                style={{ fontSize: typeScale.body.size, fontVariant: ['tabular-nums'] }}
                className={`font-semibold ${picked ? 'text-on-accent' : 'text-text'}`}
              >
                {number}
              </Text>
            </Pressable>
          );
        })}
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

          <Scale label={strings.session.effort} max={10} value={effort} onChange={setEffort} />
          <Scale label={strings.session.energy} max={5} value={energy} onChange={setEnergy} />
          <Scale label={strings.session.sleep} max={5} value={sleep} onChange={setSleep} />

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
