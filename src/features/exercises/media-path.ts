export const EXERCISE_BUCKET = 'exercise-media';

/**
 * A file of another private bucket is named with the bucket in front, as in
 * `food-media:feijao.jpg`. One without it is an exercise picture.
 */
export function locate(path: string): { bucket: string; file: string } {
  const at = path.indexOf(':');
  return at < 0
    ? { bucket: EXERCISE_BUCKET, file: path }
    : { bucket: path.slice(0, at), file: path.slice(at + 1) };
}
