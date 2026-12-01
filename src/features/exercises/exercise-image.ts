import { useNetInfo } from '@react-native-community/netinfo';
import { useEffect, useState } from 'react';

import { EXERCISE_BUCKET, imageSource, signExerciseImages } from './media';

/** A signed URL lives an hour; it is renewed a little before, never served dead. */
const SIGNED_SECONDS = 60 * 60;
const RENEW_MARGIN_MS = 5 * 60 * 1000;

const signed = new Map<string, { url: string; until: number }>();
let batch: Map<string, ((url: string | null) => void)[]> | null = null;

/**
 * Which account's work this is. Leaving the account moves it on, so a signature or a
 * download that answers late belongs to nobody and is dropped.
 */
let epoch = 0;
const working = new Set<Promise<unknown>>();

/** What image work running now belongs to. */
export function imageEpoch(): number {
  return epoch;
}

/** Image work that writes to the disk cache, so leaving the account can wait for it. */
export function trackImageWork<T>(work: Promise<T>): Promise<T> {
  working.add(work);
  void work.finally(() => working.delete(work)).catch(() => undefined);
  return work;
}

/** Long enough for a picture halfway down, short enough that leaving never hangs. */
const SETTLE_MS = 10_000;

/**
 * Called on leaving the account: forgets every URL signed for it, drops whatever still
 * answers for it, and resolves once the downloads it started have stopped writing, so
 * the disk cache can then be emptied for good.
 */
export function resetExerciseImages(): Promise<void> {
  epoch += 1;
  signed.clear();
  batch = null;
  const running = Promise.allSettled(Array.from(working)).then(() => undefined);
  const cap = new Promise<void>((resolve) => setTimeout(resolve, SETTLE_MS));
  return Promise.race([running, cap]);
}

const base = process.env.EXPO_PUBLIC_SUPABASE_URL ?? '';

/** Reads nothing by itself: it only gives a picture held on disk something to stand on. */
function unsignedUrl(path: string): string {
  return `${base}/storage/v1/object/authenticated/${EXERCISE_BUCKET}/${path}`;
}

/** The key the picture is kept under on disk: its path, the same for every URL of it. */
export function cacheKeyOfPath(path: string): string {
  return `${EXERCISE_BUCKET}/${path}`;
}

function flush() {
  const waiting = batch;
  batch = null;

  if (!waiting) {
    return;
  }

  const paths = Array.from(waiting.keys());
  const owner = epoch;

  signExerciseImages(paths, SIGNED_SECONDS)
    .then((urls) => {
      if (owner !== epoch) {
        waiting.forEach((callbacks) => callbacks.forEach((callback) => callback(null)));
        return;
      }

      const until = Date.now() + SIGNED_SECONDS * 1000 - RENEW_MARGIN_MS;

      for (const [path, callbacks] of waiting) {
        const url = urls[path] ?? null;
        if (url) {
          signed.set(path, { url, until });
        }
        callbacks.forEach((callback) => callback(url));
      }
    })
    .catch(() => {
      waiting.forEach((callbacks) => callbacks.forEach((callback) => callback(null)));
    });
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
  const cached = renew ? null : signedUrlOf(path);

  if (cached) {
    return Promise.resolve(cached);
  }

  if (renew) {
    signed.delete(path);
  }

  return new Promise((resolve) => {
    if (!batch) {
      batch = new Map();
      setTimeout(flush, 0);
    }

    batch.set(path, [...(batch.get(path) ?? []), resolve]);
  });
}

/** For tests. */
export function forgetSignedUrls() {
  signed.clear();
  batch = null;
  working.clear();
}

type Shown = {
  source: { uri: string; cacheKey?: string };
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
  /** Signed again after an error already, in this round. */
  renewed: boolean;
};

function fresh(path: string | null): ImageState {
  return { path, url: path ? signedUrlOf(path) : null, failed: false, renewed: false };
}

export function useExerciseImage(
  path: string | null | undefined,
  legacyUrl?: string | null,
): Shown | null {
  const key = path ?? null;
  const [state, setState] = useState<ImageState>(() => fresh(key));
  const net = useNetInfo();
  const online = net.isConnected === true && net.isInternetReachable !== false;
  const [wasOnline, setWasOnline] = useState(online);

  // A new picture on the same frame starts over, decided while rendering so the old
  // picture's URL or failure is never shown for the new one.
  if (state.path !== key) {
    setState(fresh(key));
  }

  // A picture given up on without signal gets a new round once the signal is back.
  if (online !== wasOnline) {
    setWasOnline(online);
    if (online && state.failed) {
      setState((previous) => ({ ...previous, failed: false, renewed: false }));
    }
  }

  const current = state.path === key ? state : null;

  useEffect(() => {
    if (!key || !online || signedUrlOf(key)) {
      return;
    }

    let live = true;

    void requestSignedUrl(key).then((url) => {
      if (live && url) {
        setState((previous) => (previous.path === key ? { ...previous, url } : previous));
      }
    });

    return () => {
      live = false;
    };
  }, [key, online]);

  if (!key) {
    if (!legacyUrl || state.failed) {
      return null;
    }

    return {
      source: imageSource(legacyUrl),
      onError: () => setState((previous) => ({ ...previous, failed: true })),
    };
  }

  if (!current || current.failed) {
    return current
      ? null
      : {
          source: { uri: unsignedUrl(key), cacheKey: cacheKeyOfPath(key) },
          onError: () => undefined,
        };
  }

  return {
    source: { uri: current.url ?? unsignedUrl(key), cacheKey: cacheKeyOfPath(key) },
    onError: () => {
      if (current.renewed) {
        setState((previous) => (previous.path === key ? { ...previous, failed: true } : previous));
        return;
      }

      setState((previous) => (previous.path === key ? { ...previous, renewed: true } : previous));
      void requestSignedUrl(key, true).then((url) => {
        setState((previous) =>
          previous.path !== key
            ? previous
            : url
              ? { ...previous, url }
              : { ...previous, failed: true },
        );
      });
    },
  };
}
