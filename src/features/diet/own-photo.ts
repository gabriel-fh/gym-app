import * as ImagePicker from 'expo-image-picker';

import { locate } from '@/features/exercises/media-path';
import { supabase } from '@/lib/supabase';

import { USER_PHOTOS } from './photo-bucket';

export type PhotoSource = 'camera' | 'library';
export type PhotoResult =
  { status: 'done'; path: string } | { status: 'cancelled' | 'denied' | 'failed' };

const OPTIONS: ImagePicker.ImagePickerOptions = {
  mediaTypes: ['images'],
  quality: 0.7,
  exif: false,
};

async function pick(
  source: PhotoSource,
): Promise<ImagePicker.ImagePickerAsset | 'cancelled' | 'denied'> {
  const permission =
    source === 'camera'
      ? await ImagePicker.requestCameraPermissionsAsync()
      : await ImagePicker.requestMediaLibraryPermissionsAsync();

  if (!permission.granted) {
    return 'denied';
  }

  const picked =
    source === 'camera'
      ? await ImagePicker.launchCameraAsync(OPTIONS)
      : await ImagePicker.launchImageLibraryAsync(OPTIONS);

  return picked.canceled || !picked.assets[0] ? 'cancelled' : picked.assets[0];
}

const EXTENSION: Record<string, string> = { 'image/png': 'png', 'image/webp': 'webp' };

/**
 * Sends one photo to my own folder, the only one the storage lets this account write or
 * read. A new name every time: pictures are cached by path, so a reused one would never
 * change.
 */
async function send(
  userId: string,
  name: string,
  asset: ImagePicker.ImagePickerAsset,
): Promise<string | null> {
  const type = asset.mimeType && EXTENSION[asset.mimeType] ? asset.mimeType : 'image/jpeg';
  const file = `${userId}/${name}-${Date.now().toString(36)}.${EXTENSION[type] ?? 'jpg'}`;

  try {
    const bytes = await (await fetch(asset.uri)).arrayBuffer();
    const { error } = await supabase.storage
      .from(USER_PHOTOS)
      .upload(file, bytes, { contentType: type });

    return error ? null : file;
  } catch {
    return null;
  }
}

/** A file left behind costs space and nothing else, so a failure here is let go. */
async function forget(files: readonly string[]): Promise<void> {
  if (files.length > 0) {
    try {
      await supabase.storage.from(USER_PHOTOS).remove([...files]);
    } catch {
      // Left for another time.
    }
  }
}

/** My photo of a dish, which becomes the picture of that meal in every week. */
export async function takeDishPhoto(
  userId: string,
  mealId: string,
  before: string | null,
): Promise<PhotoResult> {
  const asset = await pick('camera');

  if (typeof asset === 'string') {
    return { status: asset };
  }

  const file = await send(userId, `meals/${mealId}`, asset);

  if (!file) {
    return { status: 'failed' };
  }

  // The row comes back, so a write the policy let through on no row reads as a failure.
  const { data, error } = await supabase
    .from('meals')
    .update({ image_path: file })
    .eq('id', mealId)
    .select('id')
    .maybeSingle();

  if (error || !data) {
    await forget([file]);
    return { status: 'failed' };
  }

  await forget(before ? [locate(before).file] : []);
  return { status: 'done', path: `${USER_PHOTOS}:${file}` };
}

export type BodyPhoto = { month: string; path: string };

const BODY_FILE = /^(\d{4}-\d{2})-[a-z0-9]+\.(?:jpg|png|webp)$/;

async function bodyFiles(userId: string): Promise<{ month: string; name: string }[]> {
  const { data, error } = await supabase.storage
    .from(USER_PHOTOS)
    .list(`${userId}/body`, { limit: 1000, sortBy: { column: 'name', order: 'asc' } });

  if (error) {
    throw error;
  }

  return data.flatMap(({ name }) => {
    const month = name.match(BODY_FILE)?.[1];
    return month ? [{ month, name }] : [];
  });
}

/** One photo a month, the oldest first. The name of the file is the only record of it. */
export async function readBodyPhotos(userId: string): Promise<BodyPhoto[]> {
  const byMonth = new Map(
    (await bodyFiles(userId)).map(({ month, name }) => [
      month,
      `${USER_PHOTOS}:${userId}/body/${name}`,
    ]),
  );

  return Array.from(byMonth, ([month, path]) => ({ month, path }));
}

/** The photo of the month. Another one in the same month takes its place. */
export async function takeBodyPhoto(
  userId: string,
  month: string,
  source: PhotoSource,
): Promise<PhotoResult> {
  const asset = await pick(source);

  if (typeof asset === 'string') {
    return { status: asset };
  }

  const file = await send(userId, `body/${month}`, asset);

  if (!file) {
    return { status: 'failed' };
  }

  try {
    await forget(
      (await bodyFiles(userId))
        .filter((other) => other.month === month)
        .map((other) => `${userId}/body/${other.name}`)
        .filter((other) => other !== file),
    );
  } catch {
    // The month shows its newest file, so an older one left behind is not seen.
  }

  return { status: 'done', path: `${USER_PHOTOS}:${file}` };
}
