import { useNetInfo } from '@react-native-community/netinfo';
import { useEffect, useState, useSyncExternalStore } from 'react';

import { imageSource, signExerciseImages } from './media';
import { locate } from './media-path';

/** A signed URL lives an hour; it is renewed a little before, never served dead. */
const SIGNED_SECONDS = 60 * 60;
const RENEW_MARGIN_MS = 5 * 60 * 1000;

const signed = new Map<string, { url: string; until: number }>();

type Batch = {
  waiting: Map<string, ((url: string | null) => void)[]>;
  timer: ReturnType<typeof setTimeout>;
};

let batch: Batch | null = null;
/** Signatures asked for and not answered yet, so a second ask waits for the first. */
const signing = new Map<string, Promise<string | null>>();

/**
 * Which account's work this is. Leaving the account moves it on, so a signature or a
 * download that answers late belongs to nobody and is dropped.
 */
let epoch = 0;
/** While an account is being left, no image work starts: it would belong to nobody. */
let paused = false;
const working = new Set<Promise<unknown>>();

/** What image work running now belongs to. */
export function imageEpoch(): number {
  return epoch;
}

const pauseListeners = new Set<() => void>();

function setPaused(value: boolean) {
  paused = value;
  pauseListeners.forEach((listener) => listener());
}

/** Whether image work may start now. */
export function imagesPaused(): boolean {
  return paused;
}

function onPauseChange(listener: () => void) {
  pauseListeners.add(listener);
  return () => {
    pauseListeners.delete(listener);
  };
}

/** For screens that start image work: true again once leaving an account is over. */
export function useImagesReady(): boolean {
  return !useSyncExternalStore(onPauseChange, imagesPaused);
}

/** Image work that writes to the disk cache, so leaving the account can wait for it. */
export function trackImageWork<T>(work: Promise<T>): Promise<T> {
  working.add(work);
  void work.finally(() => working.delete(work)).catch(() => undefined);
  return work;
}

function answerAll(waiting: Batch['waiting'], url: string | null) {
  waiting.forEach((callbacks) => callbacks.forEach((callback) => callback(url)));
}

/**
 * Called as the account is left: stops new image work, forgets every URL signed for it,
 * answers nothing to what was still waiting, and resolves once every download it started
 * has stopped writing. The disk is emptied then, and only after that does image work
 * resume, so nothing of the next account is fetched before the emptying.
 */
export function resetExerciseImages(): Promise<void> {
  epoch += 1;
  setPaused(true);
  signed.clear();
  signing.clear();

  if (batch) {
    clearTimeout(batch.timer);
    answerAll(batch.waiting, null);
    batch = null;
  }

  return Promise.allSettled(Array.from(working)).then(() => undefined);
}

/** Lets image work start again, once the account is gone. */
export function resumeExerciseImages() {
  setPaused(false);
}

const base = process.env.EXPO_PUBLIC_SUPABASE_URL ?? '';

/** Reads nothing by itself: it only gives a picture held on disk something to stand on. */
function unsignedUrl(path: string): string {
  const { bucket, file } = locate(path);
  return `${base}/storage/v1/object/authenticated/${bucket}/${file}`;
}

/** The key the picture is kept under on disk: its path, the same for every URL of it. */
export function cacheKeyOfPath(path: string): string {
  const { bucket, file } = locate(path);
  return `${bucket}/${file}`;
}

function flush(own: Batch) {
  if (batch !== own) {
    return;
  }

  batch = null;
  const paths = Array.from(own.waiting.keys());
  const owner = epoch;

  signExerciseImages(paths, SIGNED_SECONDS)
    .then((urls) => {
      if (owner !== epoch) {
        answerAll(own.waiting, null);
        return;
      }

      const until = Date.now() + SIGNED_SECONDS * 1000 - RENEW_MARGIN_MS;

      for (const [path, callbacks] of own.waiting) {
        const url = urls[path] ?? null;
        if (url) {
          signed.set(path, { url, until });
        }
        callbacks.forEach((callback) => callback(url));
      }
    })
    .catch(() => answerAll(own.waiting, null));
}

/** A URL signed earlier and still good, if there is one. */
export function signedUrlOf(path: string, now: number = Date.now()): string | null {
  const entry = signed.get(path);
  return entry && entry.until > now ? entry.url : null;
}

/**
 * A fresh URL for the picture. The pictures a screen asks for in the same moment go in
 * one request, because a workout shows a dozen of them at once.
 */
export function requestSignedUrl(path: string, renew = false): Promise<string | null> {
  if (paused) {
    return Promise.resolve(null);
  }

  const cached = renew ? null : signedUrlOf(path);

  if (cached) {
    return Promise.resolve(cached);
  }

  const underWay = signing.get(path);

  if (underWay) {
    return underWay;
  }

  if (renew) {
    signed.delete(path);
  }

  const asked = new Promise<string | null>((resolve) => {
    if (!batch) {
      const created: Batch = { waiting: new Map(), timer: setTimeout(() => flush(created), 0) };
      batch = created;
    }

    batch.waiting.set(path, [...(batch.waiting.get(path) ?? []), resolve]);
  });

  signing.set(path, asked);
  void asked.then(() => {
    if (signing.get(path) === asked) {
      signing.delete(path);
    }
  });
  return asked;
}

/** For tests. */
export function forgetSignedUrls() {
  signed.clear();
  signing.clear();
  if (batch) {
    clearTimeout(batch.timer);
  }
  batch = null;
  working.clear();
  setPaused(false);
}

type Shown = {
  source: { uri: string; cacheKey?: string };
  onLoad: () => void;
  onError: () => void;
};

/**
 * What an exercise picture is drawn from. The screen gets the picture's path with the
 * workout, so the workout never waits on the pictures. Until a URL is signed, or with no
 * signal at all, the picture is asked of the disk cache by its path; a picture the disk
 * does not hold, or whose URL has died, is signed again once before the frame gives up;
 * the signal coming back gives it one more round.
 *
 * A picture without a path is one an older build saved as a URL, and is drawn from it.
 */
type ImageState = {
  path: string | null;
  url: string | null;
  failed: boolean;
  /** On the screen already: an address signed later has nothing to add and is not swapped in. */
  loaded: boolean;
  /** Signed again after an error already, in this round. */
  renewed: boolean;
  /**
   * Each return of the signal opens a new round; an answer to a request of an earlier
   * round (one sent without signal, say) arrives too late to count.
   */
  round: number;
};

function fresh(path: string | null): ImageState {
  return {
    path,
    url: path ? signedUrlOf(path) : null,
    failed: false,
    loaded: false,
    renewed: false,
    round: 0,
  };
}

/** The same picture, in the same round, as when the request went out. */
function sameAsked(state: ImageState, key: string, round: number): boolean {
  return state.path === key && state.round === round;
}

export function useExerciseImage(
  path: string | null | undefined,
  legacyUrl?: string | null,
): Shown | null {
  const key = path ?? null;
  const [state, setState] = useState<ImageState>(() => fresh(key));
  const net = useNetInfo();
  const ready = useImagesReady();
  const online = ready && net.isConnected === true && net.isInternetReachable !== false;
  const [wasOnline, setWasOnline] = useState(online);

  // A new picture on the same frame starts over, decided while rendering so the old
  // picture's URL or failure is never shown for the new one.
  if (state.path !== key) {
    setState(fresh(key));
  }

  // The signal coming back opens a new round, and a picture given up on gets one more go.
  if (online !== wasOnline) {
    setWasOnline(online);
    if (online) {
      setState((previous) => ({
        ...previous,
        failed: false,
        renewed: false,
        round: previous.round + 1,
      }));
    }
  }

  const current = state.path === key ? state : null;
  const round = current?.round ?? 0;

  useEffect(() => {
    if (!key || !online || signedUrlOf(key)) {
      return;
    }

    let live = true;

    void requestSignedUrl(key).then((url) => {
      if (live && url) {
        // A valid URL wins over a failure answered meanwhile for the same round.
        setState((previous) =>
          sameAsked(previous, key, round) && !previous.loaded
            ? { ...previous, url, failed: false }
            : previous,
        );
      }
    });

    return () => {
      live = false;
    };
  }, [key, online, round]);

  if (!key) {
    if (!legacyUrl || state.failed) {
      return null;
    }

    return {
      source: imageSource(legacyUrl),
      onLoad: () => undefined,
      onError: () => setState((previous) => ({ ...previous, failed: true })),
    };
  }

  if (!current || current.failed) {
    return current
      ? null
      : {
          source: { uri: unsignedUrl(key), cacheKey: cacheKeyOfPath(key) },
          onLoad: () => undefined,
          onError: () => undefined,
        };
  }

  return {
    source: { uri: current.url ?? unsignedUrl(key), cacheKey: cacheKeyOfPath(key) },
    onLoad: () =>
      setState((previous) =>
        previous.path === key && !previous.loaded ? { ...previous, loaded: true } : previous,
      ),
    onError: () => {
      const asked = current.round;
      // The URL that failed: a failure only counts while it is still the one shown.
      const broken = current.url;
      const stillBroken = (previous: ImageState) =>
        sameAsked(previous, key, asked) && previous.url === broken;

      if (current.renewed) {
        setState((previous) => (stillBroken(previous) ? { ...previous, failed: true } : previous));
        return;
      }

      // Without an address yet, the disk just does not hold it: the signature already asked
      // for is the answer, and asking for another would download the picture twice.
      const renew = broken !== null;

      if (renew) {
        setState((previous) => (stillBroken(previous) ? { ...previous, renewed: true } : previous));
      }
      void requestSignedUrl(key, renew).then((url) => {
        setState((previous) =>
          !stillBroken(previous)
            ? previous
            : url
              ? { ...previous, url }
              : { ...previous, failed: true },
        );
      });
    },
  };
}
