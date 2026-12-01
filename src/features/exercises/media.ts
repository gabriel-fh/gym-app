import { supabase } from '@/lib/supabase';

export const EXERCISE_BUCKET = 'exercise-media';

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

  const { data, error } = await supabase.storage
    .from(EXERCISE_BUCKET)
    .createSignedUrls(wanted, expiresIn);

  if (error || !data) {
    return {};
  }

  const pairs: [string, string][] = [];

  for (const entry of data) {
    if (entry.path && entry.signedUrl) {
      pairs.push([entry.path, entry.signedUrl]);
    }
  }

  return Object.fromEntries(pairs);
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

/**
 * The path each movement's picture should actually be read from: mine when I replaced
 * it, the seeded one otherwise. The override is a row of its own, so the catalog is
 * never written to and the original picture is always there to fall back on.
 */
export async function resolveImagePaths(
  exercises: readonly { exerciseId: string; imagePath: string | null }[],
): Promise<Record<string, string | null>> {
  const ids = Array.from(new Set(exercises.map((entry) => entry.exerciseId)));
  const resolved: Record<string, string | null> = Object.fromEntries(
    exercises.map((entry) => [entry.exerciseId, entry.imagePath]),
  );

  if (ids.length === 0) {
    return resolved;
  }

  const { data } = await supabase
    .from('exercise_images')
    .select('exercise_id, image_path')
    .in('exercise_id', ids);

  for (const row of data ?? []) {
    resolved[row.exercise_id] = row.image_path;
  }

  return resolved;
}
