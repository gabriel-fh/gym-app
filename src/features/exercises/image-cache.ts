import { Image } from 'expo-image';
import { AppState } from 'react-native';

import { appStorage } from '@/lib/storage';

import { resetExerciseImages, resumeExerciseImages } from './exercise-image';
import { forgetPrefetched } from './prefetch-images';

/**
 * Set while the pictures of an account that was left are still on disk. It is kept in
 * storage so an app closed before the emptying finishes it on the next start.
 */
const PENDING_KEY = 'images.emptyPending';
const RETRY_MS = 1000;

async function emptyOnce(): Promise<boolean> {
  try {
    const [disk, memory] = await Promise.all([Image.clearDiskCache(), Image.clearMemoryCache()]);
    // Android answers false when there is no activity to clear through.
    return disk !== false && memory !== false;
  } catch {
    return false;
  }
}

function nextChance(): Promise<void> {
  if (AppState.currentState === 'active') {
    return new Promise((resolve) => setTimeout(resolve, RETRY_MS));
  }

  return new Promise((resolve) => {
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') {
        subscription.remove();
        resolve();
      }
    });
  });
}

/**
 * Empties the disk and memory caches once the old account's writes are done, trying
 * again until it works, and only then lets image work resume.
 */
async function finish(settled: Promise<void>): Promise<void> {
  await settled;

  while (!(await emptyOnce())) {
    await nextChance();
  }

  appStorage.remove(PENDING_KEY);
  resumeExerciseImages();
}

/**
 * Called before the account is left: image work stops and the emptying is marked as
 * owed. What it returns finishes the leaving, or calls it off when the account stays.
 */
export function beginLeavingImages(): { done: () => void; cancel: () => void } {
  appStorage.set(PENDING_KEY, true);
  const settled = resetExerciseImages();
  forgetPrefetched();

  return {
    done: () => void finish(settled),
    cancel: () => {
      appStorage.remove(PENDING_KEY);
      resumeExerciseImages();
    },
  };
}

/** On start: an emptying the last run owed is finished before any picture is fetched. */
export function finishOwedEmptying() {
  if (appStorage.getBoolean(PENDING_KEY)) {
    void finish(resetExerciseImages());
  }
}
