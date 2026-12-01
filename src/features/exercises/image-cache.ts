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

/** Writes still running for accounts left, which the emptying waits for. */
const waitingFor: Promise<void>[] = [];
/** The one emptying under way; a leaving that comes meanwhile joins it. */
let emptying: Promise<void> | null = null;
/** Leavings begun and not yet settled: while any is open the mark and the pause stay. */
let open = 0;

/** Clears the mark and resumes, once nothing is owed nor still to be decided. */
function settleIfClear() {
  if (open === 0 && !emptying && waitingFor.length === 0) {
    appStorage.remove(PENDING_KEY);
    resumeExerciseImages();
  }
}

/**
 * Empties the disk and memory caches once the old accounts' writes are done, trying
 * again until it works, and only then lets image work resume. Writes that join while it
 * runs are waited for and emptied too before it ends.
 */
function finish(settled: Promise<void>): Promise<void> {
  waitingFor.push(settled);

  emptying ??= (async () => {
    while (waitingFor.length > 0) {
      await Promise.all(waitingFor.splice(0));

      while (!(await emptyOnce())) {
        await nextChance();
      }
    }

    emptying = null;
    settleIfClear();
  })();

  return emptying;
}

/**
 * Called before the account is left: image work stops and the emptying is marked as
 * owed. What it returns finishes the leaving, or calls it off when the account stays.
 */
export function beginLeavingImages(): { done: () => void; cancel: () => void } {
  appStorage.set(PENDING_KEY, true);
  open += 1;
  const settled = resetExerciseImages();
  forgetPrefetched();
  let ended = false;

  const end = () => {
    if (ended) {
      return false;
    }
    ended = true;
    open -= 1;
    return true;
  };

  return {
    done: () => {
      if (end()) {
        void finish(settled);
      }
    },
    // An emptying still owed for an account left before keeps its mark and its pause.
    cancel: () => {
      if (end()) {
        settleIfClear();
      }
    },
  };
}

/** On start: an emptying the last run owed is finished before any picture is fetched. */
export function finishOwedEmptying() {
  if (appStorage.getBoolean(PENDING_KEY)) {
    void finish(resetExerciseImages());
  }
}

/** For tests. */
export function resetImageCacheForTests() {
  waitingFor.length = 0;
  emptying = null;
  open = 0;
}
