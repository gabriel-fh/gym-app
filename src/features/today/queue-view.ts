import { phaseOn } from '@/features/phase/schedule';
import type { LocalDate } from '@/lib/local-date';

import { queueFor, type TodayPlan } from './use-today';

export type QueuedWorkout = {
  workoutId: string;
  code: string;
  name: string;
  estimatedMinutes: number | null;
  exercises: number;
  /** The day the plan put it on, earlier than the day it is offered on when it was carried. */
  occurrenceDate: LocalDate;
};

/** Where the workout the plan put on a past day stands now. */
export type OwnOccurrence =
  | { state: 'skipped' }
  | { state: 'waiting'; on: LocalDate | null }
  | { state: 'doneLater'; on: LocalDate };

export type QueueDay = {
  programId: string | null;
  /** What the queue offers on the day, from today on. */
  offer: QueuedWorkout | null;
  /** For a past workout day not trained on its own date. */
  own: OwnOccurrence | null;
};

/**
 * What the queue offers on each day ahead, by date, for the month grid, and whether the
 * plan covers a date at all: a covered workout day with no offer has nothing left to do.
 */
export function offeredCodes(
  plan: TodayPlan,
  today: LocalDate,
): { codes: Map<LocalDate, string>; covers: (date: LocalDate) => boolean } {
  const codes = new Map<LocalDate, string>();

  for (const program of plan.programs) {
    const queue = queueFor(plan, program, today);
    for (const offer of queue.offers) {
      const code = plan.workouts.find((row) => row.id === offer.workoutId)?.code;
      if (code && !codes.has(offer.on)) {
        codes.set(offer.on, code);
      }
    }
  }

  return { codes, covers: (date) => phaseOn(plan.programs, date) !== null };
}

/** One day as the queue sees it, for the day sheet. */
export function queueDay(plan: TodayPlan, date: LocalDate, today: LocalDate): QueueDay {
  const program = phaseOn(plan.programs, date);

  if (!program) {
    return { programId: null, offer: null, own: null };
  }

  const queue = queueFor(plan, program, today);
  const found = queue.offers.find((row) => row.on === date);
  const workout = found ? plan.workouts.find((row) => row.id === found.workoutId) : undefined;
  const offer =
    found && workout
      ? {
          workoutId: workout.id,
          code: workout.code,
          name: workout.name,
          estimatedMinutes: workout.estimatedMinutes,
          exercises: workout.exercises.length,
          occurrenceDate: found.date,
        }
      : null;

  let own: OwnOccurrence | null = null;
  const doneOn = queue.done.get(date);
  const skipped = (plan.skips ?? []).some(
    (row) => row.programId === program.id && row.date === date,
  );

  // Today's own workout can be skipped too, and the skip taken back the same day.
  if (date <= today && skipped && !doneOn) {
    own = { state: 'skipped' };
  } else if (date < today) {
    if (doneOn && doneOn !== date) {
      own = { state: 'doneLater', on: doneOn };
    } else if (queue.pending.some((row) => row.date === date)) {
      own = { state: 'waiting', on: queue.offers.find((row) => row.date === date)?.on ?? null };
    }
  }

  return { programId: program.id, offer, own };
}
