import * as FileSystem from 'expo-file-system';
import { Image } from 'expo-image';

import {
  cacheKeyOfPath,
  imageEpoch,
  imagesPaused,
  requestSignedUrl,
  trackImageWork,
} from './exercise-image';

/** The pictures of one or two workouts: enough for the gym, not the whole catalog. */
export const PREFETCH_LIMIT = 16;

/** Paths on disk or on their way there; a failed one leaves, to be tried another time. */
const handled = new Set<string>();

async function prefetchOne(path: string, owner: number): Promise<void> {
  const key = cacheKeyOfPath(path);

  if (await Image.getCachePathAsync(key)) {
    return;
  }

  const url = await requestSignedUrl(path);

  if (!url || owner !== imageEpoch()) {
    throw new Error('not signed');
  }

  // Prefetching by URL would store the file under the URL, which changes every time it
  // is signed; the file is written under the path, the key the screens read it by.
  const file = new FileSystem.File(FileSystem.Paths.cache, `prefetch-${key.replace(/\W/g, '_')}`);

  try {
    await FileSystem.File.downloadFileAsync(url, file, { idempotent: true });

    // The account may have been left while the file came down: it is not written then.
    if (owner !== imageEpoch()) {
      return;
    }

    await Image.writeToCacheAsync(file.uri, key);
  } finally {
    if (file.exists) {
      file.delete();
    }
  }
}

/**
 * Puts the pictures of the workouts ahead on disk while there is signal, so the gym's
 * missing one is not missing them. A picture that could not be fetched is tried again
 * the next time this is called, after the signal comes back for instance.
 */
export function prefetchExerciseImages(paths: readonly (string | null | undefined)[]): void {
  // Nothing starts while an account is being left.
  if (imagesPaused()) {
    return;
  }

  const owner = imageEpoch();
  const wanted = Array.from(
    new Set(paths.filter((path): path is string => Boolean(path) && !handled.has(path as string))),
  ).slice(0, PREFETCH_LIMIT);

  for (const path of wanted) {
    handled.add(path);
    void trackImageWork(prefetchOne(path, owner)).catch(() => handled.delete(path));
  }
}

/** On leaving the account the next one starts with nothing counted as fetched. */
export function forgetPrefetched() {
  handled.clear();
}
