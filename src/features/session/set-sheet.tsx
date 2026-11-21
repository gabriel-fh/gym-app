import {
  BottomSheetBackdrop,
  BottomSheetModal,
  BottomSheetView,
  type BottomSheetBackdropProps,
} from '@gorhom/bottom-sheet';
import { forwardRef, useCallback, useState } from 'react';
import { View } from 'react-native';

import { Button } from '@/components/ui/button';
import { Choice } from '@/components/ui/choice';
import { Caption, Headline, Label } from '@/components/ui/typography';
import { ValueStepper } from '@/components/ui/value-stepper';
import { strings } from '@/strings';
import { useThemeColors } from '@/theme';
import { radius } from '@/theme/tokens';

import type { SessionExercise, SetLog } from './model';

/**
 * Zero to five covers what a set of calisthenics is ever stopped at. The scale runs
 * first and the way out sits after it, short enough to stay on the same row: a bare
 * row of digits with a seventh option under it does not read as a scale at all.
 */
const RIR = ['0', '1', '2', '3', '4', '5', 'none'] as const;

const RIR_OPTIONS = RIR.map((value) => ({
  value,
  label: value === 'none' ? strings.session.rirNone : value,
}));

type Change = Partial<Pick<SetLog, 'reps' | 'seconds' | 'addedLoadKg' | 'rir'>>;

type Props = {
  exercise: SessionExercise;
  set: SetLog;
  onSave: (change: Change) => void;
  onClose: () => void;
  /** Fires however the sheet closed, so the caller can drop the set it was holding. */
  onDismiss: () => void;
};

/**
 * A set that is already in, opened to be corrected. The count is logged in the second
 * after the set, which is the worst second of the day to be precise in, so getting it
 * wrong has to cost one tap rather than an undo and a redo.
 *
 * It is also the only place RIR is set: a row of chips in the footer would be three
 * more things to read before every single set, and the number is worth more written
 * once the set is over than guessed before it.
 */
export const SetSheet = forwardRef<BottomSheetModal, Props>(function SetSheet(
  { exercise, set, onSave, onClose, onDismiss },
  ref,
) {
  const colors = useThemeColors();
  const byTime = set.seconds !== null;

  const [value, setValue] = useState(set.seconds ?? set.reps ?? 0);
  const [load, setLoad] = useState(set.addedLoadKg ?? 0);
  const [rir, setRir] = useState<string>(set.rir === null ? 'none' : String(set.rir));

  const backdrop = useCallback(
    (props: BottomSheetBackdropProps) => (
      <BottomSheetBackdrop {...props} appearsOnIndex={0} disappearsOnIndex={-1} opacity={0.4} />
    ),
    [],
  );

  const side = set.side
    ? ` · ${set.side === 'left' ? strings.session.left : strings.session.right}`
    : '';

  return (
    <BottomSheetModal
      ref={ref}
      onDismiss={onDismiss}
      backdropComponent={backdrop}
      backgroundStyle={{ backgroundColor: colors.surface, borderRadius: radius.lg }}
      handleIndicatorStyle={{ backgroundColor: colors.border }}
    >
      <BottomSheetView>
        <View className="gap-5 px-5 pb-10 pt-2">
          <View className="gap-1">
            <Headline>{strings.session.editSet}</Headline>
            <Caption numberOfLines={2}>
              {`${exercise.name} · ${strings.session.setOpen.replace('%s', String(set.setNumber))}${side}`}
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
            />
          </View>

          <View className="gap-2.5">
            <View className="gap-1">
              <Label>{strings.session.rir}</Label>
              <Caption>{strings.session.rirHelp}</Caption>
            </View>
            <Choice
              size="chip"
              label={strings.session.rir}
              options={RIR_OPTIONS}
              selected={[rir]}
              onToggle={setRir}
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
                    rir: rir === 'none' ? null : Number(rir),
                  });
                  onClose();
                }}
              />
            </View>
          </View>
        </View>
      </BottomSheetView>
    </BottomSheetModal>
  );
});
