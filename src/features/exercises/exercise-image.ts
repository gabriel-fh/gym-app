import { useEffect, useRef, useState } from 'react';

import { EXERCISE_BUCKET, imageSource, signExerciseImages } from './media';

/** A signed URL lives an hour; it is renewed a little before, never served dead. */
const SIGNED_SECONDS = 60 * 60;
const RENEW_MARGIN_MS = 5 * 60 * 1000;

const signed = new Map<string, { url: string; until: number }>();
let batch: Map<string, ((url: string | null) => void)[]> | null = null;

const base = process.env.EXPO_PUBLIC_SUPABASE_URL ?? '';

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

  signExerciseImages(paths, SIGNED_SECONDS)
    .then((urls) => {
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
}

type Shown = {
  source: { uri: string; cacheKey?: string };
  onError: () => void;
};

/**
 * What an exercise picture is drawn from. The screen gets the picture's path with the
 * workout, so the workout never waits on the pictures. Until a URL is signed, or with no
 * signal at all, the picture is asked of the disk cache by its path; a picture the disk
 * does not hold, or whose URL has died, is signed again once before the frame gives up.
 *
 * A picture without a path is one an older build saved as a URL, and is drawn from it.
 */
export function useExerciseImage(
  path: string | null | undefined,
  legacyUrl?: string | null,
): Shown | null {
  const [state, setState] = useState<{ path: string | null; url: string | null; failed: boolean }>(
    () => ({ path: path ?? null, url: path ? signedUrlOf(path) : null, failed: false }),
  );
  const renewed = useRef<string | null>(null);

  // A new picture on the same frame starts over, decided while rendering so the old
  // picture's URL or failure is never shown for the new one.
  if (state.path !== (path ?? null)) {
    setState({ path: path ?? null, url: path ? signedUrlOf(path) : null, failed: false });
  }

  const current = state.path === (path ?? null) ? state : null;

  useEffect(() => {
    const key = path ?? null;

    if (!key || signedUrlOf(key)) {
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
  }, [path]);

  if (!path) {
    if (!legacyUrl || state.failed) {
      return null;
    }

    return {
      source: imageSource(legacyUrl),
      onError: () => setState((previous) => ({ ...previous, failed: true })),
    };
  }

  if (current?.failed) {
    return null;
  }

  const uri = current?.url ?? `${base}/storage/v1/object/authenticated/${EXERCISE_BUCKET}/${path}`;

  return {
    source: { uri, cacheKey: cacheKeyOfPath(path) },
    onError: () => {
      if (renewed.current === path) {
        setState((previous) => (previous.path === path ? { ...previous, failed: true } : previous));
        return;
      }

      renewed.current = path;
      void requestSignedUrl(path, true).then((url) => {
        setState((previous) =>
          previous.path !== path
            ? previous
            : url
              ? { ...previous, url }
              : { ...previous, failed: true },
        );
      });
    },
  };
}
