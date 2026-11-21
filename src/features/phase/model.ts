/** One prescribed exercise of a workout, as the phase wrote it. */
export type PlanExercise = {
  id: string;
  programWorkoutId: string;
  sets: number | null;
};

/** What a given week changes in one prescribed exercise. */
export type PlanOverride = {
  programWorkoutExerciseId: string;
  weekNumber: number;
  sets: number | null;
  label: string | null;
};

export type PlanWeek = {
  number: number;
  /** Sets the week asks for, counting every time each workout runs. */
  sets: number;
  /** The word the phase put on the week, such as "leve". */
  label: string | null;
};

type Input = {
  weeks: number;
  exercises: readonly PlanExercise[];
  overrides: readonly PlanOverride[];
  /** How many days of the week each workout runs on. */
  runsPerWeek: Readonly<Record<string, number>>;
};

/**
 * The phase week by week, in sets. Volume is the one number that is comparable across
 * movements measured in reps, in seconds and in load, and it is what makes a week read
 * as heavier or lighter than the one before it.
 */
export function planWeeks({ weeks, exercises, overrides, runsPerWeek }: Input): PlanWeek[] {
  const byExercise = new Map<string, Map<number, PlanOverride>>();

  for (const override of overrides) {
    const forExercise = byExercise.get(override.programWorkoutExerciseId) ?? new Map();
    forExercise.set(override.weekNumber, override);
    byExercise.set(override.programWorkoutExerciseId, forExercise);
  }

  return Array.from({ length: weeks }, (_, index) => {
    const number = index + 1;
    let sets = 0;
    let label: string | null = null;

    for (const exercise of exercises) {
      const override = byExercise.get(exercise.id)?.get(number);
      const runs = runsPerWeek[exercise.programWorkoutId] ?? 0;

      sets += (override?.sets ?? exercise.sets ?? 0) * runs;
      label = label ?? override?.label ?? null;
    }

    return { number, sets, label };
  });
}

/**
 * The week in force, from the day and from the shift that repeating or skipping a week
 * left behind. It never leaves the phase: before the first day it is the first week,
 * and a phase that ran long stays on its last.
 */
export function weekInForce(input: {
  elapsedDays: number;
  weeks: number;
  weekOffset: number;
}): number {
  const natural = Math.floor(input.elapsedDays / 7) + 1 + input.weekOffset;

  return Math.min(input.weeks, Math.max(1, natural));
}

/**
 * The shift that makes next week run `target` again, or sooner. Repeating holds the
 * phase back a week, skipping ahead pushes it on, and both are the same move with a
 * different sign.
 */
export function shiftFor(input: {
  weekOffset: number;
  weeks: number;
  direction: 'repeat' | 'advance';
}): number | null {
  const next = input.weekOffset + (input.direction === 'repeat' ? -1 : 1);

  return next <= -input.weeks || next >= input.weeks ? null : next;
}
