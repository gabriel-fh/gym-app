import { File, Paths } from 'expo-file-system';
import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';

import { enqueue } from '@/lib/sync-queue';
import { supabase } from '@/lib/supabase';

import { cacheKeyOfPath, imageEpoch, imagesPaused, trackImageWork } from './exercise-image';
import { encodeGif, type GifFrame } from './gif-encode';
import { EXERCISE_BUCKET } from './media';
import { readVideoFrames, VideoUnreadableError } from './video-frames';

/**
 * The bucket takes twelve megabytes a file; a GIF is kept under ten, which a clip shot
 * with the phone standing still stays far below.
 */
const MAX_GIF_BYTES = 10 * 1024 * 1024;

export type ReplaceResult =
  { status: 'done'; path: string } | { status: 'cancelled' | 'denied' | 'failed' };

/** A new name every time: pictures are cached by path, so a reused one would never change. */
function ownPath(userId: string, exerciseId: string, extension: string, stamp: string): string {
  return `user/${userId}/${exerciseId}-${stamp}.${extension}`;
}

/** The files the movement's row names now, to be removed once a new row replaces it. */
async function filesInUse(userId: string, exerciseId: string): Promise<string[]> {
  try {
    const { data } = await supabase
      .from('exercise_images')
      .select('image_path, animation_path')
      .eq('user_id', userId)
      .eq('exercise_id', exerciseId)
      .maybeSingle();

    return [data?.image_path, data?.animation_path].filter((path): path is string => Boolean(path));
  } catch {
    return [];
  }
}

/** A file left behind costs space and nothing else, so a failure here is let go. */
async function forget(paths: readonly string[]): Promise<void> {
  if (paths.length === 0) {
    return;
  }

  try {
    await supabase.storage.from(EXERCISE_BUCKET).remove([...paths]);
  } catch {
    // Left for another time.
  }
}

/**
 * The still that ships with the catalog shows a stranger on a different bar. Replacing
 * it writes an override beside the catalog rather than into it, so the seeded picture
 * stays and mine takes precedence while it exists.
 *
 * The file goes under `user/<id>/`, which is the only prefix the storage policy lets
 * the app write, and the upload happens before the row is queued: a row pointing at a
 * file that never arrived would show a black frame forever.
 */
export async function replaceExerciseImage(
  userId: string,
  exerciseId: string,
): Promise<ReplaceResult> {
  const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();

  if (!permission.granted) {
    return { status: 'denied' };
  }

  const picked = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: ['images'],
    allowsEditing: true,
    quality: 0.8,
  });

  if (picked.canceled || !picked.assets[0]) {
    return { status: 'cancelled' };
  }

  const asset = picked.assets[0];
  const extension = asset.mimeType === 'image/png' ? 'png' : 'jpg';
  const path = ownPath(userId, exerciseId, extension, Date.now().toString(36));

  try {
    const response = await fetch(asset.uri);
    const bytes = await response.arrayBuffer();

    const { error } = await supabase.storage.from(EXERCISE_BUCKET).upload(path, bytes, {
      contentType: asset.mimeType ?? 'image/jpeg',
    });

    if (error) {
      return { status: 'failed' };
    }
  } catch {
    return { status: 'failed' };
  }

  const before = await filesInUse(userId, exerciseId);

  enqueue('exercise_images', `${userId}:${exerciseId}`, {
    user_id: userId,
    exercise_id: exerciseId,
    image_path: path,
    // A photo takes the place of a GIF of mine too.
    animation_path: null,
  });

  await forget(before);

  return { status: 'done', path };
}

export type PickedVideo =
  { status: 'picked'; uri: string; durationMs: number } | { status: 'cancelled' | 'denied' };

/** Lets me choose the clip. Its length comes with it, so a long one can be asked about. */
export async function pickExerciseVideo(): Promise<PickedVideo> {
  const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();

  if (!permission.granted) {
    return { status: 'denied' };
  }

  const picked = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['videos'] });

  if (picked.canceled || !picked.assets[0]) {
    return { status: 'cancelled' };
  }

  return {
    status: 'picked',
    uri: picked.assets[0].uri,
    durationMs: picked.assets[0].duration ?? 0,
  };
}

/** The picker hands over a copy of the clip in the cache; it is not needed afterwards. */
export function discardPickedVideo(uri: string): void {
  try {
    const file = new File(uri);

    if (file.exists) {
      file.delete();
    }
  } catch {
    // The system empties the cache on its own.
  }
}

export type VideoStep = 'reading' | 'encoding' | 'sending';

export type VideoHooks = {
  /** How far along each step is, from 0 to 1. Sending has no measure and reports 0. */
  progress: (step: VideoStep, fraction: number) => void;
  /** Asked between frames. Once the files are being sent there is no turning back. */
  cancelled: () => boolean;
};

export type VideoResult =
  | { status: 'done'; path: string; animationPath: string }
  | { status: 'cancelled' | 'unreadable' | 'tooBig' | 'failed' };

class Cancelled extends Error {}

/**
 * The GIF was just made here, so it goes into the picture cache under its path and the
 * screen does not download what the phone sent a moment ago.
 */
async function keepOnDisk(path: string, bytes: Uint8Array): Promise<void> {
  if (imagesPaused()) {
    return;
  }

  const owner = imageEpoch();
  const key = cacheKeyOfPath(path);
  const file = new File(Paths.cache, `made-${key.replace(/\W/g, '_')}`);

  try {
    file.write(bytes);

    if (owner === imageEpoch()) {
      await Image.writeToCacheAsync(file.uri, key);
    }
  } catch {
    // It is fetched like any other picture then.
  } finally {
    if (file.exists) {
      file.delete();
    }
  }
}

/**
 * Turns a clip of mine into the movement's picture: a GIF that loops in the open
 * movement, and its opening frame as the still that lists draw. Both are made on the
 * phone and sent before the row is queued, for the same reason as a photo.
 */
export async function replaceExerciseVideo(
  userId: string,
  exerciseId: string,
  uri: string,
  hooks: VideoHooks,
): Promise<VideoResult> {
  const breathe = async () => {
    await new Promise<void>((resolve) => setTimeout(resolve, 0));

    if (hooks.cancelled()) {
      throw new Cancelled();
    }
  };

  let gif: Uint8Array;
  let poster: Uint8Array;

  try {
    const frames: GifFrame[] = [];
    const read = await readVideoFrames(uri, {
      frame: (pixels, timeMs) => frames.push({ timeMs, pixels }),
      progress: (readMs, endMs) => hooks.progress('reading', endMs > 0 ? readMs / endMs : 0),
      breathe,
    });
    const encode = (every: number) =>
      encodeGif(frames, read.plan, {
        every,
        progress: (done, total) => hooks.progress('encoding', done / total),
        breathe,
      });

    gif = await encode(1);

    // A clip filmed walking around changes every pixel of every frame. Half the frames
    // is half the file, and a movement still reads at that pace.
    if (gif.length > MAX_GIF_BYTES) {
      gif = await encode(2);
    }

    if (gif.length > MAX_GIF_BYTES) {
      return { status: 'tooBig' };
    }

    poster = read.poster;
  } catch (error) {
    if (error instanceof Cancelled) {
      return { status: 'cancelled' };
    }

    return { status: error instanceof VideoUnreadableError ? 'unreadable' : 'failed' };
  }

  hooks.progress('sending', 0);

  const stamp = Date.now().toString(36);
  const path = ownPath(userId, exerciseId, 'jpg', stamp);
  const animationPath = ownPath(userId, exerciseId, 'gif', stamp);
  const bucket = supabase.storage.from(EXERCISE_BUCKET);

  try {
    const still = await bucket.upload(path, poster.slice().buffer, { contentType: 'image/jpeg' });

    if (still.error) {
      return { status: 'failed' };
    }

    const moving = await bucket.upload(animationPath, gif.slice().buffer, {
      contentType: 'image/gif',
    });

    if (moving.error) {
      await forget([path]);
      return { status: 'failed' };
    }
  } catch {
    await forget([path, animationPath]);
    return { status: 'failed' };
  }

  const before = await filesInUse(userId, exerciseId);

  enqueue('exercise_images', `${userId}:${exerciseId}`, {
    user_id: userId,
    exercise_id: exerciseId,
    image_path: path,
    animation_path: animationPath,
  });

  await Promise.all([
    forget(before),
    trackImageWork(Promise.all([keepOnDisk(path, poster), keepOnDisk(animationPath, gif)])),
  ]);

  return { status: 'done', path, animationPath };
}

/**
 * Gives the movement its catalog picture back. The override is a row and files of mine,
 * so undoing it is deleting them: the seeded image was never touched and is waiting
 * underneath.
 */
export async function restoreExerciseImage(
  userId: string,
  exerciseId: string,
): Promise<{ status: 'done'; path: string | null } | { status: 'failed' }> {
  try {
    await forget(await filesInUse(userId, exerciseId));

    const { error } = await supabase
      .from('exercise_images')
      .delete()
      .eq('user_id', userId)
      .eq('exercise_id', exerciseId);

    if (error) {
      return { status: 'failed' };
    }

    const { data: catalog } = await supabase
      .from('exercises')
      .select('image_path')
      .eq('id', exerciseId)
      .maybeSingle();

    return { status: 'done', path: catalog?.image_path ?? null };
  } catch {
    return { status: 'failed' };
  }
}

/** Whether this movement is showing my picture rather than the catalog's. */
export async function hasOwnImage(userId: string, exerciseId: string): Promise<boolean> {
  const { data } = await supabase
    .from('exercise_images')
    .select('exercise_id')
    .eq('user_id', userId)
    .eq('exercise_id', exerciseId)
    .maybeSingle();

  return Boolean(data);
}
