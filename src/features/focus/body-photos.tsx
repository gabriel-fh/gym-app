import type { BottomSheetModal } from '@gorhom/bottom-sheet';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useRef, useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';

import { Button } from '@/components/ui/button';
import { Caption, Headline, Label } from '@/components/ui/typography';
import { DietSheet } from '@/features/diet/diet-sheet';
import {
  readBodyPhotos,
  takeBodyPhoto,
  type BodyPhoto,
  type PhotoSource,
} from '@/features/diet/own-photo';
import { DietImage } from '@/features/diet/photos';
import { fill, monthName } from '@/features/diet/words';
import { localDateToday } from '@/lib/local-date';
import { strings } from '@/strings';

const WIDTH = 96;
const HEIGHT = 128;

function label(photo: BodyPhoto): string {
  return `${monthName(photo.month)} ${photo.month.slice(0, 4)}`;
}

/** One photo a month, side by side, so the change is read from one month to the next. */
export function BodyPhotos({ userId }: { userId: string }) {
  const client = useQueryClient();
  const sheet = useRef<BottomSheetModal | null>(null);
  const [open, setOpen] = useState<BodyPhoto | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const month = localDateToday().slice(0, 7);

  const key = ['body-photos', userId];
  const photos = useQuery({ queryKey: key, queryFn: () => readBodyPhotos(userId) });
  const taken = photos.data?.some((photo) => photo.month === month) ?? false;

  const take = async (source: PhotoSource) => {
    setSending(true);
    setNote(strings.diet.photoSending);
    const result = await takeBodyPhoto(userId, month, source);
    setSending(false);
    setNote(
      result.status === 'denied'
        ? strings.focus.photoDenied
        : result.status === 'failed'
          ? strings.diet.photoFailed
          : null,
    );

    if (result.status === 'done') {
      const { path } = result;
      client.setQueryData<BodyPhoto[]>(key, (now = []) => [
        ...now.filter((photo) => photo.month !== month),
        { month, path },
      ]);
    }
  };

  return (
    <View className="gap-4 rounded-lg bg-surface p-4">
      <View className="gap-0.5">
        <Label>{strings.focus.monthPhoto}</Label>
        <Caption>
          {photos.isError && !photos.data
            ? strings.focus.photosFailed
            : strings.focus.monthPhotoHint}
        </Caption>
      </View>

      {photos.data && photos.data.length > 0 ? (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={{ gap: 8 }}
        >
          {[...photos.data].reverse().map((photo) => (
            <Pressable
              key={photo.path}
              accessibilityRole="button"
              accessibilityLabel={fill(strings.focus.openPhoto, label(photo))}
              onPress={() => {
                setOpen(photo);
                sheet.current?.present();
              }}
              className="gap-1 active:opacity-80"
            >
              <View style={{ width: WIDTH, height: HEIGHT }} className="overflow-hidden rounded-sm">
                <DietImage path={photo.path} label={label(photo)} />
              </View>
              <Caption>{monthName(photo.month)}</Caption>
            </Pressable>
          ))}
        </ScrollView>
      ) : null}

      <View className="flex-row items-center gap-5">
        <Button
          label={taken ? strings.focus.retakePhoto : strings.focus.takePhoto}
          icon="camera-outline"
          variant="secondary"
          size="md"
          fullWidth={false}
          disabled={sending}
          onPress={() => void take('camera')}
        />
        <Button
          label={strings.focus.choosePhoto}
          variant="ghost"
          size="md"
          fullWidth={false}
          disabled={sending}
          onPress={() => void take('library')}
        />
      </View>

      {note ? <Caption>{note}</Caption> : null}

      <DietSheet ref={sheet}>
        {open ? (
          <View className="gap-4 px-5 pt-3">
            <Headline>{label(open)}</Headline>
            <View style={{ aspectRatio: 3 / 4 }} className="overflow-hidden rounded-md">
              <DietImage path={open.path} label={label(open)} />
            </View>
          </View>
        ) : null}
      </DietSheet>
    </View>
  );
}
