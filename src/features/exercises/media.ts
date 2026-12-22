import { supabase } from '@/lib/supabase';

import { EXERCISE_BUCKET, locate } from './media-path';

export { EXERCISE_BUCKET };

/** What a screen that refetches needs. */
const SIGNED_URL_SECONDS = 60 * 60;

const SIGNED_PREFIX = `/storage/v1/object/sign/${EXERCISE_BUCKET}/`;

/**
 * A signed URL carries a new token every time it is asked for, and the image cache keys
 * on the URL, so every screen downloaded every picture again. The file's path is what
 * stays: new files get new paths, and a picture of mine carries my account in its path.
 */
export function cacheKeyFor(url: string): string | undefined {
  const at = url.indexOf(SIGNED_PREFIX);

  if (at < 0) {
    return undefined;
  }

  const start = at + SIGNED_PREFIX.length;
  const end = url.indexOf('?', start);
  return `${EXERCISE_BUCKET}/${decodeURIComponent(url.slice(start, end < 0 ? undefined : end))}`;
}

/** What expo-image needs to read an exercise picture from its disk cache. */
export function imageSource(url: string): { uri: string; cacheKey?: string } {
  const cacheKey = cacheKeyFor(url);
  return cacheKey ? { uri: url, cacheKey } : { uri: url };
}

/**
 * The bucket is private, so every still needs a signed URL. They are asked for in one
 * batch, because a workout shows a dozen of them at once.
 */
export async function signExerciseImages(
  paths: readonly (string | null)[],
  expiresIn: number = SIGNED_URL_SECONDS,
): Promise<Record<string, string>> {
  const wanted = Array.from(new Set(paths.filter((path): path is string => Boolean(path))));

  if (wanted.length === 0) {
    return {};
  }

  const buckets = Array.from(new Set(wanted.map((path) => locate(path).bucket)));

  const pairs = await Promise.all(
    buckets.map(async (bucket): Promise<[string, string][]> => {
      const files = new Map(
        wanted
          .filter((path) => locate(path).bucket === bucket)
          .map((path) => [locate(path).file, path]),
      );
      const { data, error } = await supabase.storage
        .from(bucket)
        .createSignedUrls(Array.from(files.keys()), expiresIn);

      if (error || !data) {
        return [];
      }

      return data.flatMap((entry): [string, string][] => {
        const path = entry.path ? files.get(entry.path) : undefined;
        return path && entry.signedUrl ? [[path, entry.signedUrl]] : [];
      });
    }),
  );

  return Object.fromEntries(pairs.flat());
}

/**
 * The pictures I put in place of the catalog's, by movement. The policy shows each
 * account only its own rows, so no list of movements is needed and the read can run
 * beside the plan's rather than after it. A failed read leaves the catalog's pictures.
 */
export async function ownImagePaths(): Promise<Record<string, string>> {
  const { data } = await supabase.from('exercise_images').select('exercise_id, image_path');
  return Object.fromEntries((data ?? []).map((row) => [row.exercise_id, row.image_path]));
}

/** What I put in place of the catalog's picture of a movement. */
export type OwnMedia = {
  /** A photo of mine, or the opening frame of my GIF. */
  imagePath: string;
  /** The GIF made from a clip of mine, when that is what I sent. */
  animationPath: string | null;
};

/**
 * The same as `ownImagePaths`, with the GIF beside each still, for the screens that open
 * a movement and so play it.
 */
export async function ownMedia(): Promise<Record<string, OwnMedia>> {
  const { data } = await supabase
    .from('exercise_images')
    .select('exercise_id, image_path, animation_path');

  return Object.fromEntries(
    (data ?? []).map((row) => [
      row.exercise_id,
      { imagePath: row.image_path, animationPath: row.animation_path },
    ]),
  );
}

/**
 * What I put in place of one movement's picture, if anything. The override is a row of
 * its own, so the catalog is never written to and its picture is always there to fall
 * back on. A failed read leaves the catalog's.
 */
export async function ownMediaOf(exerciseId: string): Promise<OwnMedia | null> {
  const { data } = await supabase
    .from('exercise_images')
    .select('image_path, animation_path')
    .eq('exercise_id', exerciseId)
    .maybeSingle();

  return data ? { imagePath: data.image_path, animationPath: data.animation_path } : null;
}
