import type { LocalDate } from '@/lib/local-date';

import { queueOf, type FinishedSession, type Queue } from './queue';

/** What a day came to: trained, taken as a day off, or still to come. */
export type Outcome = 'day' | 'rest' | null;

type Input = Parameters<typeof queueOf>[0] & {
  /** Sessions with no program workout or occurrence, from before the queue. */
  finished: readonly FinishedSession[];
};

/**
 * What each day of a phase came to. Kept apart from the queue itself so the screens that
 * count days read one answer. Before the phase's first counted day, a day counts only if
 * something was done on it.
 */
export function tallyOf(input: Input): {
  queue: Queue;
  outcome: (date: LocalDate) => Outcome;
  /** Whether the day asks a workout of the phase, which is what the week counts. */
  asks: (date: LocalDate) => boolean;
} {
  const queue = queueOf(input);
  const from = input.program.queue_from ?? input.program.starts_on;
  const trained = new Set(input.finished.map((row) => row.localDate));
  const asked = new Map(queue.ahead.map((day) => [day.date, day]));

  const outcome = (date: LocalDate): Outcome => {
    if (date < from) {
      return trained.has(date) ? 'day' : null;
    }

    const spent = queue.past.get(date);
    return spent === undefined ? null : spent.state === 'done' ? 'day' : 'rest';
  };

  return {
    queue,
    outcome,
    asks: (date) =>
      trained.has(date) || outcome(date) === 'day' || asked.get(date)?.kind === 'workout',
  };
}
