import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import {
  BottomSheetBackdrop,
  BottomSheetView,
  type BottomSheetBackdropProps,
  type BottomSheetModal,
} from '@gorhom/bottom-sheet';
import { forwardRef, useCallback } from 'react';
import { View } from 'react-native';

import { Button } from '@/components/ui/button';
import { AnimatedProgressBar } from '@/components/ui/reacticx/organisms/progress';
import { List } from '@/components/ui/reacticx/primitives/list';
import { Sheet } from '@/components/ui/sheet';
import { Caption, Headline } from '@/components/ui/typography';
import { strings } from '@/strings';
import { useScheme, useThemeColors } from '@/theme';
import { radius } from '@/theme/tokens';

import type { VideoStep } from './replace-image';
import { canReadVideo } from './video-frames';

type IconName = keyof typeof MaterialCommunityIcons.glyphMap;

/** A clip being turned into a GIF: which step, and how far along it is. */
export type MediaWork = { step: VideoStep; fraction: number };

const STEP_LABEL: Record<VideoStep, string> = {
  reading: strings.session.gifReading,
  encoding: strings.session.gifEncoding,
  sending: strings.session.gifSending,
};

/** Reading is about half the wait and encoding most of the rest; sending has no measure. */
export function workProgress(work: MediaWork): number {
  const fraction = Math.min(1, Math.max(0, work.fraction));

  if (work.step === 'reading') {
    return fraction * 0.5;
  }

  return work.step === 'encoding' ? 0.5 + fraction * 0.42 : 0.95;
}

type Props = {
  /** The movement shows a picture of mine, so there is one to take back. */
  own: boolean;
  work: MediaWork | null;
  onPhoto: () => void;
  onVideo: () => void;
  onRestore: () => void;
  onCancelWork: () => void;
  onDismiss: () => void;
};

function RowIcon({ name }: { name: IconName }) {
  const colors = useThemeColors();
  return <MaterialCommunityIcons name={name} size={22} color={colors.textMuted} />;
}

/**
 * Where the movement's picture is changed: a photo of mine, a clip of mine turned into a
 * GIF, or the catalog's again. While a clip is worked on the sheet stays and shows how
 * far it is, because making a GIF on the phone takes some seconds.
 */
export const MediaSheet = forwardRef<BottomSheetModal, Props>(function MediaSheet(
  { own, work, onPhoto, onVideo, onRestore, onCancelWork, onDismiss },
  ref,
) {
  const colors = useThemeColors();
  const scheme = useScheme();
  const video = canReadVideo();
  const working = work !== null;

  const backdrop = useCallback(
    (props: BottomSheetBackdropProps) => (
      <BottomSheetBackdrop
        {...props}
        appearsOnIndex={0}
        disappearsOnIndex={-1}
        opacity={0.4}
        pressBehavior={working ? 'none' : 'close'}
      />
    ),
    [working],
  );

  return (
    <Sheet
      ref={ref}
      onDismiss={onDismiss}
      enablePanDownToClose={!working}
      backdropComponent={backdrop}
      backgroundStyle={{ backgroundColor: colors.surface, borderRadius: radius.lg }}
      handleIndicatorStyle={{ backgroundColor: colors.border }}
    >
      <BottomSheetView>
        {work ? (
          <View className="gap-5 px-5 pb-10 pt-2">
            <View className="gap-1">
              <Headline>{strings.session.gifTitle}</Headline>
              <Caption accessibilityLiveRegion="polite">{STEP_LABEL[work.step]}</Caption>
            </View>

            <AnimatedProgressBar
              progress={workProgress(work)}
              animationDuration={240}
              height={8}
              borderRadius={4}
              progressColor={colors.accent}
              trackColor={colors.surfaceMuted}
            />

            <Button
              label={strings.common.cancel}
              variant="secondary"
              disabled={work.step === 'sending'}
              onPress={onCancelWork}
            />
          </View>
        ) : (
          <View className="gap-3 px-5 pb-10 pt-2">
            <Headline>{strings.session.mediaTitle}</Headline>

            <List theme={scheme}>
              <List.Section>
                <List.Section.Content>
                  <List.Item onPress={onPhoto}>
                    <List.Item.Icon>
                      <RowIcon name="image-outline" />
                    </List.Item.Icon>
                    <List.Item.Content>
                      <List.Item.Title>{strings.session.mediaPhoto}</List.Item.Title>
                    </List.Item.Content>
                  </List.Item>

                  <List.Item onPress={onVideo} disabled={!video}>
                    <List.Item.Icon>
                      <RowIcon name="movie-open-outline" />
                    </List.Item.Icon>
                    <List.Item.Content>
                      <List.Item.Title>{strings.session.mediaVideo}</List.Item.Title>
                      <List.Item.Subtitle numberOfLines={3}>
                        {video ? strings.session.mediaVideoHint : strings.session.mediaVideoMissing}
                      </List.Item.Subtitle>
                    </List.Item.Content>
                  </List.Item>

                  {own ? (
                    <List.Item onPress={onRestore}>
                      <List.Item.Icon>
                        <RowIcon name="image-off-outline" />
                      </List.Item.Icon>
                      <List.Item.Content>
                        <List.Item.Title>{strings.session.restoreImage}</List.Item.Title>
                        <List.Item.Subtitle numberOfLines={2}>
                          {strings.session.mediaRestoreHint}
                        </List.Item.Subtitle>
                      </List.Item.Content>
                    </List.Item>
                  ) : null}
                </List.Section.Content>
              </List.Section>
            </List>
          </View>
        )}
      </BottomSheetView>
    </Sheet>
  );
});
