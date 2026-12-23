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
  many = false,
): Promise<ImagePicker.ImagePickerAsset[] | 'cancelled' | 'denied'> {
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
      : await ImagePicker.launchImageLibraryAsync({ ...OPTIONS, allowsMultipleSelection: many });

  return picked.canceled || picked.assets.length === 0 ? 'cancelled' : picked.assets;
}

const EXTENSION: Record<string, string> = { 'image/png': 'png', 'image/webp': 'webp' };

let lastStamp = 0;

/** The instant, moved along when two photos share one, so no name repeats and the order holds. */
function stamp(): string {
  lastStamp = Math.max(Date.now(), lastStamp + 1);
  return lastStamp.toString(36);
}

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
  const file = `${userId}/${name}-${stamp()}.${EXTENSION[type] ?? 'jpg'}`;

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
  const assets = await pick('camera');

  if (typeof assets === 'string') {
    return { status: assets };
  }

  const file = await send(userId, `meals/${mealId}`, assets[0]);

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
export type BodyPhotosResult =
  | { status: 'done'; photos: BodyPhoto[]; failed: number }
  | { status: 'cancelled' | 'denied' | 'failed' };

const BODY_FILE = /^(\d{4}-\d{2})-[a-z0-9]+\.(?:jpg|png|webp)$/;

/**
 * Every photo of my body, the oldest first and, inside a month, in the order they were
 * sent. The name of the file is the only record of it: the month, then the instant.
 */
export async function readBodyPhotos(userId: string): Promise<BodyPhoto[]> {
  const { data, error } = await supabase.storage
    .from(USER_PHOTOS)
    .list(`${userId}/body`, { limit: 1000, sortBy: { column: 'name', order: 'asc' } });

  if (error) {
    throw error;
  }

  return data.flatMap(({ name }) => {
    const month = name.match(BODY_FILE)?.[1];
    return month ? [{ month, path: `${USER_PHOTOS}:${userId}/body/${name}` }] : [];
  });
}

/**
 * Adds to the photos of the month, one from the camera or as many as were chosen. They go
 * one after the other, so the names keep the order and a phone never holds them all at once.
 */
export async function takeBodyPhotos(
  userId: string,
  month: string,
  source: PhotoSource,
  onSending: (index: number, total: number) => void,
): Promise<BodyPhotosResult> {
  const assets = await pick(source, true);

  if (typeof assets === 'string') {
    return { status: assets };
  }

  const photos: BodyPhoto[] = [];

  for (const [index, asset] of assets.entries()) {
    onSending(index + 1, assets.length);
    const file = await send(userId, `body/${month}`, asset);

    if (file) {
      photos.push({ month, path: `${USER_PHOTOS}:${file}` });
    }
  }

  return photos.length === 0
    ? { status: 'failed' }
    : { status: 'done', photos, failed: assets.length - photos.length };
}

/** True once the file is gone. One the storage would not touch comes back as no file. */
export async function removeBodyPhoto(path: string): Promise<boolean> {
  try {
    const { data, error } = await supabase.storage.from(USER_PHOTOS).remove([locate(path).file]);
    return !error && data.length > 0;
  } catch {
    return false;
  }
}
