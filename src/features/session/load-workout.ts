import NetInfo from '@react-native-community/netinfo';
import { randomUUID } from 'expo-crypto';
import { z } from 'zod';

import { ownMedia } from '@/features/exercises/media';
import { queryClient } from '@/lib/query-client';
import { supabase } from '@/lib/supabase';

import { buildDraft } from './build-draft';
import { trackingSchema, type SessionDraft } from './model';

/**
 * Reads the whole prescription of one workout and turns it into the session about to
 * be done. The screens that show the day only carry enough to render a card; a session
 * needs every number, the cues and the per-week exceptions.
 *
 * The prescription is kept on the phone once read, so a workout starts in flight mode
 * from the copy saved the last time the app saw the network.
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

const nullableInt = z.number().nullable();

const exerciseRowSchema = z.object({
  id: z.string(),
  exercise_id: z.string(),
  position: z.number(),
  sets: nullableInt,
  reps_min: nullableInt,
  reps_max: nullableInt,
  seconds_min: nullableInt,
  seconds_max: nullableInt,
  rest_seconds: nullableInt,
  rir_target: nullableInt,
  tempo: z.string().nullable(),
  notes: z.string().nullable(),
  exercise: z.object({
    id: z.string(),
    name: z.string(),
    cues: z.array(z.string()),
    tracking: trackingSchema,
    per_side: z.boolean(),
    image_path: z.string().nullable(),
    // Absent from a prescription an older build saved.
    animation_path: z.string().nullable().default(null),
    video_url: z.string().nullable().default(null),
  }),
});

const overrideRowSchema = z.object({
  program_workout_exercise_id: z.string(),
  week_number: z.number(),
  sets: nullableInt,
  reps_min: nullableInt,
  reps_max: nullableInt,
  seconds_min: nullableInt,
  seconds_max: nullableInt,
  rest_seconds: nullableInt,
  rir_target: nullableInt,
  tempo: z.string().nullable(),
  notes: z.string().nullable(),
  label: z.string().nullable(),
});

export const prescriptionSchema = z.object({
  rows: z.array(exerciseRowSchema).min(1),
  overrides: z.array(overrideRowSchema),
  warmup: z.array(z.string()),
  notes: z.record(z.string(), z.string()),
  /** The storage path of each movement's picture, mine when I replaced it. */
  imagePaths: z.record(z.string(), z.string().nullable()),
  /** What moves, by movement. Absent from a prescription an older build saved. */
  media: z
    .record(
      z.string(),
      z.object({
        animationPath: z.string().nullable(),
        ownAnimationPath: z.string().nullable(),
        ownImage: z.boolean(),
      }),
    )
    .default({}),
});

export type Prescription = z.infer<typeof prescriptionSchema>;

export function prescriptionKey(userId: string, programWorkoutId: string) {
  return ['prescription', userId, programWorkoutId] as const;
}

/** Thrown when there is neither a network nor a saved copy to start from. */
export class PrescriptionUnavailableError extends Error {
  constructor() {
    super('No network and no saved prescription');
    this.name = 'PrescriptionUnavailableError';
  }
}

/** Long enough for a slow gym connection, short enough that a dead one falls back fast. */
const NETWORK_WAIT_MS = 8000;

async function fetchPrescription(programWorkoutId: string): Promise<Prescription> {
  const { data, error } = await supabase
    .from('program_workout_exercises')
    .select(
      'id, exercise_id, position, sets, reps_min, reps_max, seconds_min, seconds_max, rest_seconds, rir_target, tempo, notes, exercise:exercises(id, name, cues, tracking, per_side, image_path, animation_path, video_url)',
    )
    .eq('program_workout_id', programWorkoutId)
    .order('position', { ascending: true });

  if (error) {
    throw error;
  }

  const rows = z.array(exerciseRowSchema).parse(data ?? []);

  if (rows.length === 0) {
    throw new Error('O treino não tem exercícios.');
  }

  const [overrides, workout, noteRows, ownImages] = await Promise.all([
    supabase
      .from('program_week_overrides')
      .select(
        'program_workout_exercise_id, week_number, sets, reps_min, reps_max, seconds_min, seconds_max, rest_seconds, rir_target, tempo, notes, label',
      )
      .in(
        'program_workout_exercise_id',
        rows.map((row) => row.id),
      ),
    supabase.from('program_workouts').select('warmup').eq('id', programWorkoutId).maybeSingle(),
    supabase
      .from('exercise_notes')
      .select('exercise_id, text')
      .in(
        'exercise_id',
        rows.map((row) => row.exercise_id),
      ),
    ownMedia(),
  ]);

  // A copy missing the week's exceptions would be saved as if it were whole.
  const failed = overrides.error ?? workout.error ?? noteRows.error;
  if (failed) {
    throw failed;
  }

  const imagePaths = Object.fromEntries(
    rows.map((row) => [
      row.exercise.id,
      ownImages[row.exercise.id]?.imagePath ?? row.exercise.image_path,
    ]),
  );
  const media = Object.fromEntries(
    rows.map((row) => [
      row.exercise.id,
      {
        animationPath: row.exercise.animation_path,
        ownAnimationPath: ownImages[row.exercise.id]?.animationPath ?? null,
        ownImage: Boolean(ownImages[row.exercise.id]),
      },
    ]),
  );

  return {
    rows,
    overrides: z.array(overrideRowSchema).parse(overrides.data ?? []),
    warmup: warmupLines(workout.data?.warmup),
    notes: Object.fromEntries((noteRows.data ?? []).map((row) => [row.exercise_id, row.text])),
    imagePaths,
    media,
  };
}

function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('Timed out')), ms);
    promise.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      (error: unknown) => {
        clearTimeout(timer);
        reject(error);
      },
    );
  });
}

/**
 * Saves the workouts of the week ahead of time, so the next one starts without a
 * network too. A copy younger than an hour is left as it is.
 */
export function prefetchPrescriptions(userId: string, programWorkoutIds: readonly string[]): void {
  for (const id of programWorkoutIds) {
    void queryClient.prefetchQuery({
      queryKey: prescriptionKey(userId, id),
      queryFn: () => fetchPrescription(id),
      staleTime: 60 * 60 * 1000,
    });
  }
}

/** The freshest prescription there is: the server when it answers, the saved copy when not. */
export async function loadPrescription(
  userId: string,
  programWorkoutId: string,
): Promise<Prescription> {
  const key = prescriptionKey(userId, programWorkoutId);
  const network = await NetInfo.fetch();

  if (network.isConnected && network.isInternetReachable !== false) {
    try {
      return await withTimeout(
        queryClient.fetchQuery({
          queryKey: key,
          queryFn: () => fetchPrescription(programWorkoutId),
          staleTime: 0,
          retry: 0,
          networkMode: 'always',
        }),
        NETWORK_WAIT_MS,
      );
    } catch {
      // Falls through to the saved copy: a weak signal should not cost the workout.
    }
  }

  const saved = prescriptionSchema.safeParse(queryClient.getQueryData(key));

  if (saved.success) {
    return saved.data;
  }

  throw new PrescriptionUnavailableError();
}

type Options = {
  userId: string;
  programId: string | null;
  programWorkoutId: string;
  workoutCode: string | null;
  workoutName: string | null;
  localDate: string;
  weekNumber: number | null;
  /** The occurrence of the queue it is started for. */
  occurrenceDate: string | null;
};

export async function loadSessionDraft(options: Options): Promise<SessionDraft> {
  const prescription = await loadPrescription(options.userId, options.programWorkoutId);
  const { rows } = prescription;

  return buildDraft(rows, prescription.overrides, {
    sessionId: randomUUID(),
    userId: options.userId,
    programId: options.programId,
    programWorkoutId: options.programWorkoutId,
    workoutCode: options.workoutCode,
    workoutName: options.workoutName,
    localDate: options.localDate,
    weekNumber: options.weekNumber,
    occurrenceDate: options.occurrenceDate,
    startedAt: new Date().toISOString(),
    warmup: prescription.warmup,
    exerciseIds: rows.map(() => randomUUID()),
    imagePaths: prescription.imagePaths,
    media: prescription.media,
    notes: prescription.notes,
  });
}
