import { useQuery } from '@tanstack/react-query';

import { supabase } from '@/lib/supabase';

import { resolveImagePaths, signExerciseImages } from './media';

export type Movement = {
  id: string;
  name: string;
  description: string | null;
  cues: string[];
  equipment: string[];
  videoUrl: string | null;
  imageUrl: string | null;
  /** What this line of the workout adds to the movement, when the screen came from one. */
  line: { restSeconds: number | null; tempo: string | null; notes: string | null } | null;
  note: string | null;
};

/**
 * A movement read on its own, outside a workout: the catalog entry, the line of the
 * workout it was opened from and my note on it. Kept in the saved query cache, so a
 * movement opened once opens again without signal.
 */
export function useMovement(userId: string | undefined, exerciseId: string, lineId?: string) {
  return useQuery({
    queryKey: ['movement', userId, exerciseId, lineId ?? null],
    enabled: Boolean(userId && exerciseId),
    queryFn: async (): Promise<Movement> => {
      const [exercise, line, note] = await Promise.all([
        supabase
          .from('exercises')
          .select('id, name, description, cues, equipment, video_url, image_path')
          .eq('id', exerciseId)
          .single(),
        lineId
          ? supabase
              .from('program_workout_exercises')
              .select('rest_seconds, tempo, notes')
              .eq('id', lineId)
              .maybeSingle()
          : Promise.resolve({ data: null, error: null }),
        supabase
          .from('exercise_notes')
          .select('text')
          .eq('user_id', userId as string)
          .eq('exercise_id', exerciseId)
          .maybeSingle(),
      ]);

      if (exercise.error) {
        throw exercise.error;
      }
      if (line.error) {
        throw line.error;
      }
      if (note.error) {
        throw note.error;
      }

      const row = exercise.data;
      const paths = await resolveImagePaths([{ exerciseId: row.id, imagePath: row.image_path }]);
      const path = paths[row.id] ?? null;
      const signed = path ? await signExerciseImages([path]) : {};

      return {
        id: row.id,
        name: row.name,
        description: row.description,
        cues: row.cues,
        equipment: row.equipment,
        videoUrl: row.video_url,
        imageUrl: path ? (signed[path] ?? null) : null,
        line: line.data
          ? {
              restSeconds: line.data.rest_seconds,
              tempo: line.data.tempo,
              notes: line.data.notes,
            }
          : null,
        note: note.data?.text ?? null,
      };
    },
  });
}
