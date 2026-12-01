import * as FileSystem from 'expo-file-system';
import { Image } from 'expo-image';

import { cacheKeyOfPath, requestSignedUrl } from './exercise-image';

/** The pictures of one or two workouts: enough for the gym, not the whole catalog. */
export const PREFETCH_LIMIT = 16;

const started = new Set<string>();

async function prefetchOne(path: string): Promise<void> {
  const key = cacheKeyOfPath(path);

  if (await Image.getCachePathAsync(key)) {
    return;
  }

  const url = await requestSignedUrl(path);

  if (!url) {
    return;
  }

  // Prefetching by URL would store the file under the URL, which changes every time it
  // is signed; the file is written under the path, the key the screens read it by.
  const file = new FileSystem.File(FileSystem.Paths.cache, `prefetch-${key.replace(/\W/g, '_')}`);

  try {
    await FileSystem.File.downloadFileAsync(url, file, { idempotent: true });
    await Image.writeToCacheAsync(file.uri, key);
  } finally {
    if (file.exists) {
      file.delete();
    }
  }
}

/**
 * Puts the pictures of the workouts ahead on disk while there is signal, so the gym's
 * missing one is not missing them. Each path is tried once per launch; a failure is left
 * to the screen, which signs and loads the picture itself.
 */
export function prefetchExerciseImages(paths: readonly (string | null | undefined)[]): void {
  const wanted = Array.from(
    new Set(paths.filter((path): path is string => Boolean(path) && !started.has(path as string))),
  ).slice(0, PREFETCH_LIMIT);

  for (const path of wanted) {
    started.add(path);
    void prefetchOne(path).catch(() => undefined);
  }
}
