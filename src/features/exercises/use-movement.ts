import { useQuery } from '@tanstack/react-query';

import { supabase } from '@/lib/supabase';

import { ownMediaOf } from './media';

export type Movement = {
  exerciseId: string;
  name: string;
  description: string | null;
  cues: string[];
  equipment: string[];
  videoUrl: string | null;
  // The paths are absent from a movement an older build saved in the query cache, which
  // holds a signed URL instead.
  imagePath?: string | null;
  animationPath?: string | null;
  /** The GIF I made of the movement from a clip of mine. */
  ownAnimationPath?: string | null;
  /** The still is mine, in place of the catalog's: a photo, or the opening of my GIF. */
  ownImage?: boolean;
  imageUrl?: string | null;
  /** Who drew or shot each picture, as their licences ask; none for a photo of mine. */
  credits?: { kind: 'animation' | 'image'; text: string; url: string | null }[];
  /** The base rest of the line; the plan holds the one of each week. */
  restSeconds: number | null;
  tempo: string | null;
  notes: string | null;
  note: string | null;
};

/**
 * A movement read on its own, outside a workout, from the line of the workout it was
 * opened from: the catalog entry, what the line adds and my note on it. The line is the
 * key because every list has it, a plan saved by an older build included. Kept in the
 * saved query cache, so a movement opened once opens again without signal.
 */
export function useMovement(userId: string | undefined, lineId: string) {
  return useQuery({
    queryKey: ['movement', userId, lineId],
    enabled: Boolean(userId && lineId),
    queryFn: async (): Promise<Movement> => {
      const line = await supabase
        .from('program_workout_exercises')
        .select(
          'rest_seconds, tempo, notes, exercises(id, name, description, cues, equipment, video_url, image_path, image_credit, image_source_url, animation_path, animation_credit, animation_source_url)',
        )
        .eq('id', lineId)
        .single();

      if (line.error) {
        throw line.error;
      }

      const exercise = line.data.exercises;

      if (!exercise) {
        throw new Error('line without a movement');
      }

      const [note, own] = await Promise.all([
        supabase
          .from('exercise_notes')
          .select('text')
          .eq('user_id', userId as string)
          .eq('exercise_id', exercise.id)
          .maybeSingle(),
        ownMediaOf(exercise.id),
      ]);

      if (note.error) {
        throw note.error;
      }

      const path = own?.imagePath ?? exercise.image_path;
      const mine = Boolean(own);
      const credits: NonNullable<Movement['credits']> = [];

      if (exercise.animation_path && exercise.animation_credit) {
        credits.push({
          kind: 'animation',
          text: exercise.animation_credit,
          url: exercise.animation_source_url,
        });
      }

      if (path && !mine && exercise.image_credit) {
        credits.push({
          kind: 'image',
          text: exercise.image_credit,
          url: exercise.image_source_url,
        });
      }

      return {
        exerciseId: exercise.id,
        name: exercise.name,
        description: exercise.description,
        cues: exercise.cues,
        equipment: exercise.equipment,
        videoUrl: exercise.video_url,
        imagePath: path,
        animationPath: exercise.animation_path,
        ownAnimationPath: own?.animationPath ?? null,
        ownImage: mine,
        credits,
        restSeconds: line.data.rest_seconds,
        tempo: line.data.tempo,
        notes: line.data.notes,
        note: note.data?.text ?? null,
      };
    },
  });
}
