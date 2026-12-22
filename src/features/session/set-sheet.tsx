import {
  BottomSheetBackdrop,
  BottomSheetModal,
  BottomSheetView,
  type BottomSheetBackdropProps,
} from '@gorhom/bottom-sheet';
import { forwardRef, useCallback, useState } from 'react';
import { View } from 'react-native';

import { Sheet } from '@/components/ui/sheet';
import { Button } from '@/components/ui/button';
import { Scale } from '@/components/ui/scale';
import { Caption, Headline, Label } from '@/components/ui/typography';
import { ValueStepper } from '@/components/ui/value-stepper';
import { strings } from '@/strings';
import { useThemeColors } from '@/theme';
import { radius } from '@/theme/tokens';

import type { SessionExercise, SetLog } from './model';

type Change = Partial<Pick<SetLog, 'reps' | 'seconds' | 'addedLoadKg' | 'rir'>>;

type Props = {
  exercise: SessionExercise;
  /** The set being corrected, or null while the sheet is closed. */
  set: SetLog | null;
  onSave: (change: Change) => void;
  onClose: () => void;
  /** Fires however the sheet closed, so the caller can drop the set it was holding. */
  onDismiss: () => void;
};

/**
 * The fields, mounted fresh for each set so they open on what was logged. They live
 * apart from the sheet because the sheet itself stays mounted: presenting a modal from
 * inside its own mount is what made a tap on the backdrop close it and open it again.
 */
function SetForm({
  exercise,
  set,
  onSave,
  onClose,
}: {
  exercise: SessionExercise;
  set: SetLog;
  onSave: (change: Change) => void;
  onClose: () => void;
}) {
  const byTime = set.seconds !== null;

  const [value, setValue] = useState(set.seconds ?? set.reps ?? 0);
  const [load, setLoad] = useState(set.addedLoadKg ?? 0);
  const [rir, setRir] = useState<number | null>(set.rir);

  const side = set.side
    ? `, ${(set.side === 'left' ? strings.session.left : strings.session.right).toLowerCase()}`
    : '';

  return (
    <View className="gap-5 px-5 pb-10 pt-2">
      <View className="gap-1">
        <Headline>{strings.session.editSet}</Headline>
        <Caption numberOfLines={2}>
          {`${exercise.name}, ${strings.session.setOpen.replace('%s', String(set.setNumber)).toLowerCase()}${side}`}
        </Caption>
      </View>

      <ValueStepper
        value={value}
        onChange={setValue}
        unit={byTime ? strings.session.seconds : strings.session.reps}
        label={byTime ? strings.session.seconds : strings.session.reps}
        size="inline"
      />

      <View className="gap-2.5">
        <Label>{`${strings.session.load} (kg)`}</Label>
        <ValueStepper
          value={load}
          onChange={setLoad}
          max={80}
          unit="kg"
          label={strings.session.load}
          size="inline"
          typeable
          decimals
        />
      </View>

      <View className="gap-1.5">
        <Caption>{strings.session.rirHelp}</Caption>
        <Scale
          label={strings.session.rir}
          words={strings.session.rirWords}
          value={rir}
          onChange={setRir}
          startsAt={0}
        />
      </View>

      <View className="flex-row items-center gap-3">
        <Button
          label={strings.session.discardEdit}
          variant="ghost"
          fullWidth={false}
          onPress={onClose}
        />

        <View className="flex-1">
          <Button
            label={strings.session.saveSet}
            icon="check"
            onPress={() => {
              onSave({
                reps: byTime ? null : value,
                seconds: byTime ? value : null,
                addedLoadKg: load > 0 ? load : null,
                rir,
              });
              onClose();
            }}
          />
        </View>
      </View>
    </View>
  );
}

/**
 * A set that is already in, opened to be corrected. The count is logged in the second
 * after the set, which is the worst second of the day to be precise in, so getting it
 * wrong has to cost one tap rather than an undo and a redo.
 *
 * It is also the only place reps in reserve is set: a control in the footer would be
 * one more thing to read before every single set, and the number is worth more written
 * once the set is over than guessed before it.
 */
export const SetSheet = forwardRef<BottomSheetModal, Props>(function SetSheet(
  { exercise, set, onSave, onClose, onDismiss },
  ref,
) {
  const colors = useThemeColors();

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
      onDismiss={onDismiss}
      enablePanDownToClose
      backdropComponent={backdrop}
      backgroundStyle={{ backgroundColor: colors.surface, borderRadius: radius.lg }}
      handleIndicatorStyle={{ backgroundColor: colors.border }}
    >
      <BottomSheetView>
        {set ? (
          <SetForm key={set.id} exercise={exercise} set={set} onSave={onSave} onClose={onClose} />
        ) : null}
      </BottomSheetView>
    </Sheet>
  );
});
