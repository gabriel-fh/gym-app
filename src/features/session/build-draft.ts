import type { SessionDraft, SessionExercise, Target } from './model';

/**
 * Turns the phase's prescription into the workout as it will be done today. The
 * phase stores one prescription per exercise plus a table of per-week exceptions,
 * so a week that is lighter on purpose, or heavier, is a row in
 * `program_week_overrides` rather than a second copy of the workout.
 */

export type ExerciseRow = {
  id: string;
  name: string;
  cues: string[];
  tracking: SessionExercise['tracking'];
  per_side: boolean;
  // Absent from a prescription an older build saved.
  video_url?: string | null;
};

export type WorkoutExerciseRow = {
  id: string;
  exercise_id: string;
  position: number;
  sets: number | null;
  reps_min: number | null;
  reps_max: number | null;
  seconds_min: number | null;
  seconds_max: number | null;
  rest_seconds: number | null;
  rir_target: number | null;
  tempo: string | null;
  notes: string | null;
  exercise: ExerciseRow;
};

export type OverrideRow = {
  program_workout_exercise_id: string;
  week_number: number;
  sets: number | null;
  reps_min: number | null;
  reps_max: number | null;
  seconds_min: number | null;
  seconds_max: number | null;
  rest_seconds: number | null;
  rir_target: number | null;
  tempo: string | null;
  notes: string | null;
  label: string | null;
};

export type DraftContext = {
  sessionId: string;
  userId: string;
  programId: string | null;
  programWorkoutId: string | null;
  workoutCode: string | null;
  workoutName: string | null;
  localDate: string;
  weekNumber: number | null;
  occurrenceDate?: string | null;
  startedAt: string;
  warmup?: string[];
  /** One id per workout exercise, in the same order, generated on the device. */
  exerciseIds: string[];
  /** The storage path of each movement's picture, by movement. */
  imagePaths?: Record<string, string | null>;
  /** What moves, by movement: the catalog's drawing, my GIF, and whether the still is mine. */
  media?: Record<
    string,
    { animationPath: string | null; ownAnimationPath: string | null; ownImage: boolean }
  >;
  notes?: Record<string, string>;
};

/**
 * An override only replaces the fields it names. A week that changes the number of
 * sets and nothing else leaves the rest of the prescription alone, so `null` in the
 * override means "unchanged", not "cleared".
 */
function applyOverride(base: WorkoutExerciseRow, override: OverrideRow | undefined): Target {
  const pick = <K extends keyof OverrideRow & keyof WorkoutExerciseRow>(key: K) =>
    (override?.[key] ?? base[key]) as WorkoutExerciseRow[K];

  return {
    sets: pick('sets'),
    repsMin: pick('reps_min'),
    repsMax: pick('reps_max'),
    secondsMin: pick('seconds_min'),
    secondsMax: pick('seconds_max'),
    restSeconds: pick('rest_seconds'),
    rirTarget: pick('rir_target'),
    tempo: pick('tempo'),
    notes: pick('notes'),
  };
}

export function buildDraft(
  rows: readonly WorkoutExerciseRow[],
  overrides: readonly OverrideRow[],
  context: DraftContext,
): SessionDraft {
  const ordered = [...rows].sort((a, b) => a.position - b.position);

  const exercises: SessionExercise[] = ordered.map((row, index) => {
    const override =
      context.weekNumber === null
        ? undefined
        : overrides.find(
            (entry) =>
              entry.program_workout_exercise_id === row.id &&
              entry.week_number === context.weekNumber,
          );

    return {
      id: context.exerciseIds[index],
      exerciseId: row.exercise_id,
      programWorkoutExerciseId: row.id,
      name: row.exercise.name,
      cues: row.exercise.cues,
      videoUrl: row.exercise.video_url ?? null,
      imagePath: context.imagePaths?.[row.exercise_id] ?? null,
      imageUrl: null,
      animationPath: context.media?.[row.exercise_id]?.animationPath ?? null,
      ownAnimationPath: context.media?.[row.exercise_id]?.ownAnimationPath ?? null,
      ownImage: context.media?.[row.exercise_id]?.ownImage ?? false,
      tracking: row.exercise.tracking,
      perSide: row.exercise.per_side,
      position: index,
      status: 'pending',
      skipReason: null,
      target: applyOverride(row, override),
      note: context.notes?.[row.exercise_id] ?? '',
      sets: [],
    };
  });

  return {
    id: context.sessionId,
    userId: context.userId,
    programId: context.programId,
    programWorkoutId: context.programWorkoutId,
    kind: 'workout',
    localDate: context.localDate,
    weekNumber: context.weekNumber,
    occurrenceDate: context.occurrenceDate ?? null,
    startedAt: context.startedAt,
    workoutCode: context.workoutCode,
    workoutName: context.workoutName,
    warmup: context.warmup ?? [],
    warmupDone: false,
    exercises,
    rest: { status: 'idle' },
    currentIndex: 0,
  };
}
