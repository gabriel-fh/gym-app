import { supabase } from '@/lib/supabase';

export const EXERCISE_BUCKET = 'exercise-media';

/** An hour outlives any session, and the screen refetches long before that. */
const SIGNED_URL_SECONDS = 60 * 60;

/**
 * The bucket is private, so every still needs a signed URL. They are asked for in one
 * batch, because a workout shows a dozen of them at once.
 */
export async function signExerciseImages(
  paths: readonly (string | null)[],
): Promise<Record<string, string>> {
  const wanted = Array.from(new Set(paths.filter((path): path is string => Boolean(path))));

  if (wanted.length === 0) {
    return {};
  }

  const { data, error } = await supabase.storage
    .from(EXERCISE_BUCKET)
    .createSignedUrls(wanted, SIGNED_URL_SECONDS);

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
