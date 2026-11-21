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
