import { phaseOn } from '@/features/phase/schedule';
import type { LocalDate } from '@/lib/local-date';

import { queueFor, type TodayPlan } from './use-today';

export type QueuedWorkout = {
  workoutId: string;
  code: string;
  name: string;
  estimatedMinutes: number | null;
  exercises: number;
};

/** What a day of the phase that has passed came to. */
export type OwnOccurrence =
  /** Struck off on purpose. */
  | { state: 'skipped' }
  /** Nothing was marked, so the day was a day off. */
  | { state: 'rested' };

export type QueueDay = {
  programId: string | null;
  /** The workout the rhythm asks for on the day, from today on. */
  offer: QueuedWorkout | null;
  /** The workout the rhythm would have asked of a day that has passed, for marking it. */
  wouldAsk: QueuedWorkout | null;
  /** For a day that has passed. */
  own: OwnOccurrence | null;
};

/**
 * Which workout the cycle asks for on each day ahead, by date, for the month grid, and
 * whether the plan covers a date at all.
 */
export function offeredCodes(
  plan: TodayPlan,
  today: LocalDate,
): { codes: Map<LocalDate, string>; covers: (date: LocalDate) => boolean } {
  const codes = new Map<LocalDate, string>();

  for (const program of plan.programs) {
    const queue = queueFor(plan, program, today);
    for (const day of queue.ahead) {
      const code = plan.workouts.find((row) => row.id === day.workoutId)?.code;
      if (code && !codes.has(day.date)) {
        codes.set(day.date, code);
      }
    }
  }

  return { codes, covers: (date) => phaseOn(plan.programs, date) !== null };
}

/** The workout a day asks for, reading the phase as of that day. */
function asksOn(plan: TodayPlan, program: Parameters<typeof queueFor>[1], date: LocalDate) {
  const asked = queueFor(plan, program, date).ahead.find((row) => row.date === date);
  const workout = asked ? plan.workouts.find((row) => row.id === asked.workoutId) : undefined;

  return workout
    ? {
        workoutId: workout.id,
        code: workout.code,
        name: workout.name,
        estimatedMinutes: workout.estimatedMinutes,
        exercises: workout.exercises.length,
      }
    : null;
}

/** One day as the rhythm sees it, for the day sheet. */
export function queueDay(plan: TodayPlan, date: LocalDate, today: LocalDate): QueueDay {
  const program = phaseOn(plan.programs, date);

  if (!program) {
    return { programId: null, offer: null, wouldAsk: null, own: null };
  }

  const queue = queueFor(plan, program, today);
  const offer = date >= today ? asksOn(plan, program, date) : null;
  // A day that has passed is marked with the workout the sequence was on at the time.
  const wouldAsk = date < today ? asksOn(plan, program, date) : null;

  const skipped = (plan.skips ?? []).some(
    (row) => row.programId === program.id && row.date === date,
  );
  const spent = queue.past.get(date);
  let own: OwnOccurrence | null = null;

  // Today can be struck off too, and the strike taken back the same day.
  if (date <= today && skipped && spent?.state !== 'done') {
    own = { state: 'skipped' };
  } else if (date < today && spent?.state === 'rest') {
    own = { state: 'rested' };
  }

  return { programId: program.id, offer, wouldAsk, own };
}
