import { supabase } from '@/lib/supabase';

export const EXERCISE_BUCKET = 'exercise-media';

/** What a screen that refetches needs. */
const SIGNED_URL_SECONDS = 60 * 60;

/**
 * A session holds the URLs it was given for as long as the workout lasts, and it does
 * not refetch: it has to keep working in flight mode. An hour is not enough for a
 * workout that is interrupted and picked up later, and a dead URL means a black frame
 * where the movement should be.
 */
export const SESSION_URL_SECONDS = 60 * 60 * 12;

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
