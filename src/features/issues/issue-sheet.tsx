import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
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
import { Choice } from '@/components/ui/choice';
import { Scale } from '@/components/ui/scale';
import { Body, Caption, Headline, Label } from '@/components/ui/typography';
import { strings } from '@/strings';
import { useThemeColors } from '@/theme';
import { fontFamily, radius, typeScale } from '@/theme/tokens';

import {
  needsCalmWord,
  wantsBodyArea,
  type BodyArea,
  type IssueInput,
  type IssueType,
} from './model';

const TYPES: readonly { value: IssueType; label: string }[] = [
  { value: 'pain', label: strings.issues.typePain },
  { value: 'difficulty', label: strings.issues.typeDifficulty },
  { value: 'equipment', label: strings.issues.typeEquipment },
  { value: 'other', label: strings.issues.typeOther },
];

const AREAS: readonly { value: BodyArea; label: string }[] = [
  { value: 'shoulder', label: strings.issues.areaShoulder },
  { value: 'elbow', label: strings.issues.areaElbow },
  { value: 'wrist', label: strings.issues.areaWrist },
  { value: 'hand', label: strings.issues.areaHand },
  { value: 'neck', label: strings.issues.areaNeck },
  { value: 'upper_back', label: strings.issues.areaUpperBack },
  { value: 'lower_back', label: strings.issues.areaLowerBack },
  { value: 'hip', label: strings.issues.areaHip },
  { value: 'knee', label: strings.issues.areaKnee },
  { value: 'ankle', label: strings.issues.areaAnkle },
  { value: 'other', label: strings.issues.areaOther },
];

type Props = {
  /** Named when the problem belongs to one movement, so the sheet can say which. */
  exerciseName?: string | null;
  onReport: (input: IssueInput) => void;
  onClose: () => void;
};

/**
 * What went wrong, in as few taps as it takes. Only pain asks where and how much:
 * a bar that was taken has no body area, and asking anyway is a form for its own sake.
 *
 * Nothing here leaves the user's own rows. Pain is health data, so it is never put in
 * an error report, a log line or a crash trace.
 */
export const IssueSheet = forwardRef<BottomSheetModal, Props>(function IssueSheet(
  { exerciseName, onReport, onClose },
  ref,
) {
  const colors = useThemeColors();
  const [type, setType] = useState<IssueType | null>(null);
  const [area, setArea] = useState<BodyArea | null>(null);
  const [intensity, setIntensity] = useState<number | null>(null);
  const [text, setText] = useState('');
  const [done, setDone] = useState(false);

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

  const reset = () => {
    setType(null);
    setArea(null);
    setIntensity(null);
    setText('');
    setDone(false);
  };

  const submit = () => {
    if (!type) {
      return;
    }

    onReport({
      type,
      bodyArea: wantsBodyArea(type) ? area : null,
      intensity: wantsBodyArea(type) ? intensity : null,
      text: text.trim() || null,
    });

    setDone(true);
  };

  const onBody = type !== null && wantsBodyArea(type);
  const calm = type !== null && needsCalmWord({ type, intensity });

  return (
    <Sheet
      ref={ref}
      onDismiss={reset}
      enablePanDownToClose
      backdropComponent={backdrop}
      backgroundStyle={{ backgroundColor: colors.surface, borderRadius: radius.lg }}
      handleIndicatorStyle={{ backgroundColor: colors.border }}
    >
      <BottomSheetView>
        {done ? (
          <View className="gap-5 px-5 pb-10 pt-2">
            <View className="gap-1">
              <Headline>{strings.issues.saved}</Headline>
              <Caption>{strings.issues.subtitle}</Caption>
            </View>

            <Button label={strings.common.close} variant="secondary" onPress={onClose} />
          </View>
        ) : (
          <View className="gap-5 px-5 pb-10 pt-2">
            <View className="gap-1">
              <Headline>{strings.issues.title}</Headline>
              <Caption numberOfLines={2}>{exerciseName ?? strings.issues.subtitle}</Caption>
            </View>

            <View className="gap-2.5">
              <Label>{strings.issues.type}</Label>
              <Choice
                size="chip"
                label={strings.issues.type}
                options={TYPES}
                selected={type ? [type] : []}
                onToggle={(next) => setType(next)}
              />
            </View>

            {onBody ? (
              <>
                <View className="gap-2.5">
                  <Label>{strings.issues.area}</Label>
                  <Choice
                    size="chip"
                    label={strings.issues.area}
                    options={AREAS}
                    selected={area ? [area] : []}
                    onToggle={(next) => setArea(next)}
                  />
                </View>

                <Scale
                  label={strings.issues.intensity}
                  words={strings.issues.intensityWords}
                  value={intensity}
                  onChange={setIntensity}
                />
              </>
            ) : null}

            {calm ? (
              <View className="flex-row gap-3 rounded-md bg-surface-muted p-4">
                <MaterialCommunityIcons
                  name="information-outline"
                  size={20}
                  color={colors.textMuted}
                />
                <Body className="flex-1">{strings.issues.calm}</Body>
              </View>
            ) : null}

            <View className="gap-2">
              <Label>{strings.issues.text}</Label>
              <BottomSheetTextInput
                value={text}
                onChangeText={setText}
                placeholder={strings.issues.textPlaceholder}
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

            <View className="flex-row items-center gap-3">
              <Button
                label={strings.session.discardEdit}
                variant="ghost"
                fullWidth={false}
                onPress={onClose}
              />

              <View className="flex-1">
                <Button
                  label={strings.issues.submit}
                  icon="flag-outline"
                  disabled={type === null}
                  onPress={submit}
                />
              </View>
            </View>
          </View>
        )}
      </BottomSheetView>
    </Sheet>
  );
});
