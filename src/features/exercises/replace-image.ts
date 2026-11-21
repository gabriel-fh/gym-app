import * as ImagePicker from 'expo-image-picker';

import { enqueue } from '@/lib/sync-queue';
import { supabase } from '@/lib/supabase';

import { EXERCISE_BUCKET } from './media';

export type ReplaceResult =
  | { status: 'done'; path: string }
  | { status: 'cancelled' | 'denied' | 'failed' };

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
  const path = `user/${userId}/${exerciseId}.${extension}`;

  try {
    const response = await fetch(asset.uri);
    const bytes = await response.arrayBuffer();

    const { error } = await supabase.storage.from(EXERCISE_BUCKET).upload(path, bytes, {
      contentType: asset.mimeType ?? 'image/jpeg',
      upsert: true,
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
