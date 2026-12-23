import { File, Paths } from 'expo-file-system';
import { Image } from 'expo-image';

import { cacheKeyOfPath, imageEpoch, imagesPaused } from './exercise-image';

/**
 * The picture was just made here, so it goes into the picture cache under its path and the
 * screen does not download what the phone sent a moment ago.
 */
export async function keepOnDisk(path: string, bytes: Uint8Array): Promise<void> {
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
