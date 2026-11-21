import { randomUUID } from 'expo-crypto';

import {
  resolveImagePaths,
  SESSION_URL_SECONDS,
  signExerciseImages,
} from '@/features/exercises/media';
import { supabase } from '@/lib/supabase';

import { buildDraft, type OverrideRow, type WorkoutExerciseRow } from './build-draft';
import type { SessionDraft } from './model';

/**
 * Reads the whole prescription of one workout and turns it into the session about to
 * be done. The screens that show the day only carry enough to render a card; a session
 * needs every number, the cues and the per-week exceptions.
 */

/**
 * The contract writes a warmup line either as plain text or as a reference to an
 * exercise with its own wording. Only the wording reaches the screen.
 */
function warmupLines(value: unknown): string[] {
  if (!Array.isArray(value)) {
    return [];
  }

  return value
    .map((entry) => {
      if (typeof entry === 'string') {
        return entry;
      }
      if (entry && typeof entry === 'object' && 'text' in entry) {
        const text = (entry as { text?: unknown }).text;
        return typeof text === 'string' ? text : null;
      }
      return null;
    })
    .filter((line): line is string => Boolean(line));
}

type Options = {
  userId: string;
  programId: string | null;
  programWorkoutId: string;
  workoutCode: string | null;
  workoutName: string | null;
  localDate: string;
  weekNumber: number | null;
};

export async function loadSessionDraft(options: Options): Promise<SessionDraft> {
  const { data, error } = await supabase
    .from('program_workout_exercises')
    .select(
      'id, exercise_id, position, sets, reps_min, reps_max, seconds_min, seconds_max, rest_seconds, rir_target, tempo, notes, exercise:exercises(id, name, cues, tracking, per_side, image_path)',
    )
    .eq('program_workout_id', options.programWorkoutId)
    .order('position', { ascending: true });

  if (error) {
    throw error;
  }

  const rows = (data ?? []) as unknown as (WorkoutExerciseRow & {
    exercise: WorkoutExerciseRow['exercise'] & { image_path: string | null };
  })[];

  if (rows.length === 0) {
    throw new Error('O treino não tem exercícios.');
  }

  const { data: overrideRows } = await supabase
    .from('program_week_overrides')
    .select(
      'program_workout_exercise_id, week_number, sets, reps_min, reps_max, seconds_min, seconds_max, rest_seconds, rir_target, tempo, notes, label',
    )
    .in(
      'program_workout_exercise_id',
      rows.map((row) => row.id),
    );

  const { data: workout } = await supabase
    .from('program_workouts')
    .select('warmup')
    .eq('id', options.programWorkoutId)
    .maybeSingle();

  const { data: noteRows } = await supabase
    .from('exercise_notes')
    .select('exercise_id, text')
    .in(
      'exercise_id',
      rows.map((row) => row.exercise_id),
    );

  const notes = Object.fromEntries((noteRows ?? []).map((row) => [row.exercise_id, row.text]));

  const paths = await resolveImagePaths(
    rows.map((row) => ({ exerciseId: row.exercise.id, imagePath: row.exercise.image_path })),
  );

  const signed = await signExerciseImages(
    rows.map((row) => paths[row.exercise.id] ?? null),
    SESSION_URL_SECONDS,
  );

  const imageUrls = Object.fromEntries(
    rows.map((row) => [
      row.exercise_id,
      paths[row.exercise.id] ? (signed[paths[row.exercise.id] as string] ?? null) : null,
    ]),
  );

  return buildDraft(rows, (overrideRows ?? []) as OverrideRow[], {
    sessionId: randomUUID(),
    userId: options.userId,
    programId: options.programId,
    programWorkoutId: options.programWorkoutId,
    workoutCode: options.workoutCode,
    workoutName: options.workoutName,
    localDate: options.localDate,
    weekNumber: options.weekNumber,
    startedAt: new Date().toISOString(),
    warmup: warmupLines(workout?.warmup),
    exerciseIds: rows.map(() => randomUUID()),
    imageUrls,
    notes,
  });
}
