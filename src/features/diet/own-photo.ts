import { File } from 'expo-file-system';
import * as ImagePicker from 'expo-image-picker';

import { trackImageWork } from '@/features/exercises/exercise-image';
import { keepOnDisk } from '@/features/exercises/keep-on-disk';
import { locate } from '@/features/exercises/media-path';
import { supabase } from '@/lib/supabase';

import { USER_PHOTOS } from './photo-bucket';
import { shrinkPhoto } from './shrink-photo';

export type PhotoSource = 'camera' | 'library';
export type PhotoResult =
  { status: 'done'; path: string } | { status: 'cancelled' | 'denied' | 'failed' };

const OPTIONS: ImagePicker.ImagePickerOptions = {
  mediaTypes: ['images'],
  // Anything lower makes the picker write each photo again at its full size before handing it
  // over, which took longer than sending it. It is made smaller here, once.
  quality: 1,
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

/** What the storage takes. A photo of any other kind only goes once made into a JPEG. */
const EXTENSION: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
};

let lastStamp = 0;

/** The instant, moved along when two photos share one, so no name repeats and the order holds. */
function stamp(): string {
  lastStamp = Math.max(Date.now(), lastStamp + 1);
  return lastStamp.toString(36);
}

/** The picker hands over a copy at full size, which is not needed once it was sent. */
function discard(uri: string): void {
  try {
    const file = new File(uri);

    if (file.exists) {
      file.delete();
    }
  } catch {
    // The system empties the cache on its own.
  }
}

/**
 * Sends one photo, made smaller, to my own folder, the only one the storage lets this account write or
 * read. A new name every time: pictures are cached by path, so a reused one would never
 * change.
 */
async function send(
  userId: string,
  name: string,
  asset: ImagePicker.ImagePickerAsset,
): Promise<string | null> {
  // The name is taken before anything waits, so it follows the order of the choosing.
  const base = `${userId}/${name}-${stamp()}`;

  try {
    const small = await shrinkPhoto(asset.uri);
    const type = small ? 'image/jpeg' : (asset.mimeType ?? 'image/jpeg');
    const extension = EXTENSION[type];

    if (!extension) {
      return null;
    }

    const file = `${base}.${extension}`;
    const bytes = small ?? new Uint8Array(await (await fetch(asset.uri)).arrayBuffer());

    const { error } = await supabase.storage
      .from(USER_PHOTOS)
      .upload(file, bytes.buffer, { contentType: type });

    if (error) {
      return null;
    }

    await trackImageWork(keepOnDisk(`${USER_PHOTOS}:${file}`, bytes));
    return file;
  } catch {
    return null;
  } finally {
    discard(asset.uri);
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

/** Photos on their way at once: enough to fill the connection, few enough for the memory. */
const AT_ONCE = 3;

/**
 * Adds to the photos of the month, one from the camera or as many as were chosen. A few go
 * at a time, each named when its turn comes, so the names keep the order they were chosen in.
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

  const files: (string | null)[] = assets.map(() => null);
  let next = 0;
  let settled = 0;

  const work = async () => {
    while (next < assets.length) {
      const index = next;
      next += 1;
      files[index] = await send(userId, `body/${month}`, assets[index]);
      settled += 1;

      if (settled < assets.length) {
        onSending(settled + 1, assets.length);
      }
    }
  };

  onSending(1, assets.length);
  await Promise.all(Array.from({ length: Math.min(AT_ONCE, assets.length) }, work));

  const photos = files.flatMap((file) => (file ? [{ month, path: `${USER_PHOTOS}:${file}` }] : []));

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
