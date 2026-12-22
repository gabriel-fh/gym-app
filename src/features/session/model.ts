import { z } from 'zod';

import { restStateSchema } from './rest-state-schema';

/**
 * The workout as it is being done. It lives on the device first and reaches the
 * server through the sync queue, so every id here is generated on the phone.
 */

export const trackingSchema = z.enum(['reps', 'time', 'max_reps', 'max_time']);

export const sideSchema = z.enum(['left', 'right']);

export const setLogSchema = z.object({
  id: z.string(),
  setNumber: z.number().int().min(1),
  side: sideSchema.nullable().default(null),
  reps: z.number().int().min(0).nullable().default(null),
  seconds: z.number().int().min(0).nullable().default(null),
  addedLoadKg: z.number().min(0).nullable().default(null),
  rir: z.number().int().min(0).max(10).nullable().default(null),
  restPlannedSeconds: z.number().int().min(0).nullable().default(null),
  completedAt: z.string(),
});

export type SetLog = z.infer<typeof setLogSchema>;

export const targetSchema = z.object({
  sets: z.number().int().min(1).nullable(),
  repsMin: z.number().int().nullable(),
  repsMax: z.number().int().nullable(),
  secondsMin: z.number().int().nullable(),
  secondsMax: z.number().int().nullable(),
  restSeconds: z.number().int().nullable(),
  rirTarget: z.number().int().nullable(),
  tempo: z.string().nullable(),
  notes: z.string().nullable(),
});

export type Target = z.infer<typeof targetSchema>;

export const sessionExerciseSchema = z.object({
  id: z.string(),
  exerciseId: z.string(),
  programWorkoutExerciseId: z.string().nullable(),
  name: z.string(),
  cues: z.array(z.string()).default([]),
  /** The catalog's clip of the movement, opened in the browser. */
  videoUrl: z.string().nullable().default(null),
  /** The picture's path in the bucket, signed when it is drawn. */
  imagePath: z.string().nullable().default(null),
  /** What a session saved by an older build holds instead of a path. */
  imageUrl: z.string().nullable().default(null),
  /** The catalog's drawing of the movement in motion. */
  animationPath: z.string().nullable().default(null),
  /** The GIF I made of the movement from a clip of mine. */
  ownAnimationPath: z.string().nullable().default(null),
  /** The still is mine, in place of the catalog's. */
  ownImage: z.boolean().default(false),
  tracking: trackingSchema,
  perSide: z.boolean(),
  position: z.number().int(),
  status: z.enum(['pending', 'done', 'skipped']).default('pending'),
  skipReason: z.string().nullable().default(null),
  target: targetSchema,
  /** What I wrote about this movement, kept against the movement across phases. */
  note: z.string().default(''),
  sets: z.array(setLogSchema).default([]),
});

export type SessionExercise = z.infer<typeof sessionExerciseSchema>;

export const sessionDraftSchema = z.object({
  id: z.string(),
  userId: z.string(),
  programId: z.string().nullable(),
  programWorkoutId: z.string().nullable(),
  kind: z.enum(['workout', 'active_recovery', 'rest', 'assessment']).default('workout'),
  localDate: z.string(),
  weekNumber: z.number().int().nullable(),
  /** The day the plan put this workout on, when it was started from the queue. */
  occurrenceDate: z.string().nullable().default(null),
  startedAt: z.string(),
  workoutCode: z.string().nullable(),
  workoutName: z.string().nullable(),
  /** The warmup of the workout, already flattened to the lines it shows. */
  warmup: z.array(z.string()).default([]),
  warmupDone: z.boolean().default(false),
  exercises: z.array(sessionExerciseSchema),
  rest: restStateSchema,
  /** Index into `exercises` of the one being worked on. */
  currentIndex: z.number().int().min(0).default(0),
});

export type SessionDraft = z.infer<typeof sessionDraftSchema>;

/** What the next set asks for, written the way the session screen shows it. */
export function describeTarget(exercise: SessionExercise): string {
  const { target } = exercise;

  const range = (low: number | null, high: number | null, unit: string) => {
    if (low === null && high === null) {
      return null;
    }
    if (low !== null && high !== null && low !== high) {
      return `${low} a ${high} ${unit}`;
    }
    return `${low ?? high} ${unit}`;
  };

  if (exercise.tracking === 'max_reps') {
    return 'o máximo de reps';
  }

  if (exercise.tracking === 'max_time') {
    return 'o máximo de tempo';
  }

  return (
    range(target.repsMin, target.repsMax, 'reps') ??
    range(target.secondsMin, target.secondsMax, 's') ??
    (target.rirTarget !== null ? `até RIR ${target.rirTarget}` : 'o que sair')
  );
}

/**
 * The whole prescription on one line, the way the list shows it: "5x 2", "3x 8 a 12",
 * "3x 30 a 60 s". It is the line the gym apps print under the exercise's name, and it
 * answers the only question the list has to answer.
 */
export function prescriptionOf(exercise: SessionExercise): string {
  const sets = exercise.target.sets;
  const prefix = sets ? `${sets}x ` : '';

  return `${prefix}${describeTarget(exercise)}`;
}

/** The value the stepper opens on, so the common case needs no adjustment. */
export function defaultValue(exercise: SessionExercise): number {
  const { target } = exercise;

  if (exercise.tracking === 'time' || exercise.tracking === 'max_time') {
    return target.secondsMin ?? target.secondsMax ?? 30;
  }

  return target.repsMin ?? target.repsMax ?? 8;
}

/**
 * How many sets are in, counting a per-side set as one. A set number with only the
 * left side logged is a set half done, so it does not count: otherwise the exercise
 * would close with one arm still owing its last set.
 */
export function setsDone(exercise: SessionExercise): number {
  if (!exercise.perSide) {
    return exercise.sets.length;
  }

  const sides = new Map<number, Set<string>>();

  for (const set of exercise.sets) {
    const current = sides.get(set.setNumber) ?? new Set<string>();
    current.add(set.side ?? 'both');
    sides.set(set.setNumber, current);
  }

  return Array.from(sides.values()).filter((entry) => entry.size >= 2).length;
}

export function isComplete(exercise: SessionExercise): boolean {
  if (exercise.status !== 'pending') {
    return true;
  }

  if (exercise.target.sets === null) {
    return false;
  }

  return setsDone(exercise) >= exercise.target.sets;
}
