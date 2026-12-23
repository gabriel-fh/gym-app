import type { BottomSheetModal } from '@gorhom/bottom-sheet';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useRef, useState } from 'react';
import { Alert, Pressable, ScrollView, View } from 'react-native';

import { BlockHeader } from '@/components/ui/block-header';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Skeleton, SkeletonScreen } from '@/components/ui/skeleton';
import { TextAction } from '@/components/ui/text-action';
import { Caption, Headline } from '@/components/ui/typography';
import { DietSheet } from '@/features/diet/diet-sheet';
import {
  readBodyPhotos,
  removeBodyPhoto,
  takeBodyPhotos,
  type BodyPhoto,
  type PhotoSource,
} from '@/features/diet/own-photo';
import { DietImage } from '@/features/diet/photos';
import { fill, monthName } from '@/features/diet/words';
import { TextBone } from '@/features/progress/text-bone';
import { isWaiting } from '@/lib/is-waiting';
import { localDateToday } from '@/lib/local-date';
import { strings } from '@/strings';
import { radius } from '@/theme/tokens';

const WIDTH = 96;
const HEIGHT = 128;

/** This month and the one before it: the comparison the card is opened for. */
const SHOWN = 2;

type Month = { month: string; photos: BodyPhoto[] };

/** The newest month first, each with its photos in the order they were sent. */
function monthsOf(photos: readonly BodyPhoto[]): Month[] {
  const months = new Map<string, BodyPhoto[]>();

  for (const photo of photos) {
    months.set(photo.month, [...(months.get(photo.month) ?? []), photo]);
  }

  return Array.from(months, ([month, own]) => ({ month, photos: own })).sort((a, b) =>
    b.month.localeCompare(a.month),
  );
}

function label(month: string): string {
  return `${monthName(month)} ${month.slice(0, 4)}`;
}

/**
 * The photos of each month in a row of their own, so the same angle, sent in the same order,
 * stands under itself from one month to the next.
 */
export function BodyPhotos({ userId }: { userId: string }) {
  const client = useQueryClient();
  const sheet = useRef<BottomSheetModal | null>(null);
  const [open, setOpen] = useState<BodyPhoto | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [deleteFailed, setDeleteFailed] = useState(false);
  const [older, setOlder] = useState(false);
  const month = localDateToday().slice(0, 7);

  const key = ['body-photos', userId];
  const photos = useQuery({ queryKey: key, queryFn: () => readBodyPhotos(userId) });
  const waiting = isWaiting(photos);
  const months = monthsOf(photos.data ?? []);

  /** What changed here is drawn at once, and the folder is read again to settle it. */
  const change = (next: (now: BodyPhoto[]) => BodyPhoto[]) => {
    client.setQueryData<BodyPhoto[]>(key, (now) => (now ? next(now) : now));
    void client.invalidateQueries({ queryKey: key });
  };

  const take = async (source: PhotoSource) => {
    setSending(true);
    setNote(null);
    const result = await takeBodyPhotos(userId, month, source, (index, total) =>
      setNote(
        total === 1 ? strings.diet.photoSending : fill(strings.focus.photosSending, index, total),
      ),
    );
    setSending(false);

    if (result.status === 'done') {
      const { photos: sent, failed } = result;
      setNote(failed > 0 ? fill(strings.focus.photosPartial, failed, failed + sent.length) : null);
      change((now) => [...now, ...sent]);
      return;
    }

    setNote(
      result.status === 'denied'
        ? strings.focus.photoDenied
        : result.status === 'failed'
          ? strings.diet.photoFailed
          : null,
    );
  };

  const remove = async (photo: BodyPhoto) => {
    setDeleting(true);
    setDeleteFailed(false);
    const gone = await removeBodyPhoto(photo.path);
    setDeleting(false);
    setDeleteFailed(!gone);

    if (gone) {
      change((now) => now.filter((other) => other.path !== photo.path));
      sheet.current?.dismiss();
    }
  };

  const askToRemove = (photo: BodyPhoto) =>
    Alert.alert(strings.focus.deletePhoto, strings.focus.deletePhotoConfirm, [
      { text: strings.common.cancel, style: 'cancel' },
      {
        text: strings.focus.deletePhotoYes,
        style: 'destructive',
        onPress: () => void remove(photo),
      },
    ]);

  return (
    <Card>
      <BlockHeader
        title={strings.focus.monthPhoto}
        hint={!photos.data && !waiting ? strings.focus.photosFailed : strings.focus.monthPhotoHint}
      />

      {waiting ? (
        <SkeletonScreen>
          <View className="gap-4">
            <View className="gap-1.5">
              <TextBone width={110} step="caption" />
              <View className="flex-row gap-2">
                {[0, 1, 2].map((photo) => (
                  <Skeleton key={photo} width={WIDTH} height={HEIGHT} tone="muted" />
                ))}
              </View>
            </View>
            <View className="flex-row items-center justify-between gap-4">
              <TextBone width={130} />
              <Skeleton width={128} height={48} radius={radius.md} tone="muted" />
            </View>
          </View>
        </SkeletonScreen>
      ) : null}

      {(older ? months : months.slice(0, SHOWN)).map((row) => (
        <View key={row.month} className="gap-1.5">
          <Caption>{label(row.month)}</Caption>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            className="-mr-4"
            contentContainerStyle={{ gap: 8, paddingRight: 16 }}
          >
            {row.photos.map((photo, index) => (
              <Pressable
                key={photo.path}
                accessibilityRole="button"
                accessibilityLabel={fill(strings.focus.openPhoto, index + 1, label(row.month))}
                onPress={() => {
                  setOpen(photo);
                  setDeleteFailed(false);
                  sheet.current?.present();
                }}
                style={{ width: WIDTH, height: HEIGHT }}
                className="overflow-hidden rounded-sm active:opacity-80"
              >
                <DietImage path={photo.path} label={label(row.month)} mark="image-outline" />
              </Pressable>
            ))}
          </ScrollView>
        </View>
      ))}

      {months.length > SHOWN && !older ? (
        <View className="flex-row">
          <TextAction
            label={strings.focus.olderPhotos}
            tone="muted"
            onPress={() => setOlder(true)}
          />
        </View>
      ) : null}

      {waiting ? null : (
        <View className="flex-row items-center justify-between gap-4">
          <TextAction
            label={strings.focus.choosePhoto}
            disabled={sending}
            onPress={() => void take('library')}
          />
          <Button
            label={strings.focus.takePhoto}
            variant="secondary"
            size="md"
            fullWidth={false}
            disabled={sending}
            onPress={() => void take('camera')}
          />
        </View>
      )}

      {note ? <Caption accessibilityLiveRegion="polite">{note}</Caption> : null}

      <DietSheet ref={sheet}>
        {open ? (
          <View className="gap-4 px-5 pt-3">
            <Headline>{label(open.month)}</Headline>
            <View style={{ aspectRatio: 3 / 4 }} className="overflow-hidden rounded-md">
              <DietImage path={open.path} label={label(open.month)} mark="image-outline" />
            </View>
            <View>
              <View className="flex-row">
                <TextAction
                  label={strings.focus.deletePhoto}
                  tone="danger"
                  disabled={deleting}
                  onPress={() => askToRemove(open)}
                />
              </View>
              {deleteFailed ? (
                <Caption accessibilityLiveRegion="polite" className="text-danger">
                  {strings.focus.deletePhotoFailed}
                </Caption>
              ) : null}
            </View>
          </View>
        ) : null}
      </DietSheet>
    </Card>
  );
}
