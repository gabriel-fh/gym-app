import type { LocalDate } from '@/lib/local-date';

import { queueOf, type FinishedSession, type Queue } from './queue';

/** What came of a workout the plan put on a day: done that day, done later, or neither. */
export type Outcome = 'day' | 'later' | null;

type Input = Parameters<typeof queueOf>[0] & {
  /** Sessions with no program workout or occurrence, from before the queue. */
  finished: readonly FinishedSession[];
};

/**
 * The queue of a phase and, for each of its workout days, what came of the workout the
 * plan put there. Kept apart so adherence (done on the day) and recovery (done later)
 * are two numbers, and a workout done on another day never counts for both days.
 * Before the queue started a day counts only if something was done on it.
 */
export function tallyOf(input: Input): { queue: Queue; outcome: (date: LocalDate) => Outcome } {
  const queue = queueOf(input);
  const from = input.program.queue_from ?? input.program.starts_on;
  const trained = new Set(input.finished.map((row) => row.localDate));

  return {
    queue,
    outcome: (date) => {
      if (date < from) {
        return trained.has(date) ? 'day' : null;
      }

      const on = queue.done.get(date);
      return on === undefined ? null : on === date ? 'day' : 'later';
    },
  };
}
