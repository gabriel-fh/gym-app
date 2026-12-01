import * as ImagePicker from 'expo-image-picker';

import { enqueue } from '@/lib/sync-queue';
import { supabase } from '@/lib/supabase';

import { EXERCISE_BUCKET } from './media';

export type ReplaceResult =
  { status: 'done'; path: string } | { status: 'cancelled' | 'denied' | 'failed' };

/**
 * The still that ships with the catalog shows a stranger on a different bar. Replacing
 * it writes an override beside the catalog rather than into it, so the seeded picture
 * stays and mine takes precedence while it exists.
 *
 * The file goes under `user/<id>/`, which is the only prefix the storage policy lets
 * the app write, and the upload happens before the row is queued: a row pointing at a
 * file that never arrived would show a black frame forever.
 */
export async function replaceExerciseImage(
  userId: string,
  exerciseId: string,
): Promise<ReplaceResult> {
  const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();

  if (!permission.granted) {
    return { status: 'denied' };
  }

  const picked = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: ['images'],
    allowsEditing: true,
    quality: 0.8,
  });

  if (picked.canceled || !picked.assets[0]) {
    return { status: 'cancelled' };
  }

  const asset = picked.assets[0];
  const extension = asset.mimeType === 'image/png' ? 'png' : 'jpg';
  // A new path every time: pictures are cached by path, so overwriting the old file
  // would leave every phone showing it. The old file stays; the row no longer names it.
  const path = `user/${userId}/${exerciseId}-${Date.now().toString(36)}.${extension}`;

  try {
    const response = await fetch(asset.uri);
    const bytes = await response.arrayBuffer();

    const { error } = await supabase.storage.from(EXERCISE_BUCKET).upload(path, bytes, {
      contentType: asset.mimeType ?? 'image/jpeg',
    });

    if (error) {
      return { status: 'failed' };
    }
  } catch {
    return { status: 'failed' };
  }

  enqueue('exercise_images', `${userId}:${exerciseId}`, {
    user_id: userId,
    exercise_id: exerciseId,
    image_path: path,
  });

  return { status: 'done', path };
}

/**
 * Gives the movement its catalog picture back. The override is a row and a file of
 * mine, so undoing it is deleting both: the seeded image was never touched and is
 * waiting underneath.
 */
export async function restoreExerciseImage(
  userId: string,
  exerciseId: string,
): Promise<{ status: 'done'; path: string | null } | { status: 'failed' }> {
  try {
    const { data: own } = await supabase
      .from('exercise_images')
      .select('image_path')
      .eq('user_id', userId)
      .eq('exercise_id', exerciseId)
      .maybeSingle();

    if (own?.image_path) {
      await supabase.storage.from(EXERCISE_BUCKET).remove([own.image_path]);
    }

    const { error } = await supabase
      .from('exercise_images')
      .delete()
      .eq('user_id', userId)
      .eq('exercise_id', exerciseId);

    if (error) {
      return { status: 'failed' };
    }

    const { data: catalog } = await supabase
      .from('exercises')
      .select('image_path')
      .eq('id', exerciseId)
      .maybeSingle();

    return { status: 'done', path: catalog?.image_path ?? null };
  } catch {
    return { status: 'failed' };
  }
}

/** Whether this movement is showing my picture rather than the catalog's. */
export async function hasOwnImage(userId: string, exerciseId: string): Promise<boolean> {
  const { data } = await supabase
    .from('exercise_images')
    .select('exercise_id')
    .eq('user_id', userId)
    .eq('exercise_id', exerciseId)
    .maybeSingle();

  return Boolean(data);
}
