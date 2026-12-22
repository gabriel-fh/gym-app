import { entryOn, phaseOn } from '@/features/phase/schedule';
import { queueFor, type TodayPlan } from '@/features/today/use-today';
import type { LocalDate } from '@/lib/local-date';

/** What a day of the menu trains, as the sequence of the phase has it. */
export type Training =
  | { kind: 'workout'; workoutId: string | null; code: string | null; done: boolean }
  | { kind: 'rest' };

/**
 * The workout of each date, read from the same queue the training tab reads. A date
 * outside every phase has no entry: nothing was asked of it, not even rest.
 */
export function trainingOn(
  plan: TodayPlan,
  dates: readonly LocalDate[],
  today: LocalDate,
): Map<LocalDate, Training> {
  const out = new Map<LocalDate, Training>();
  const queues = new Map<string, ReturnType<typeof queueFor>>();

  for (const date of dates) {
    const program = phaseOn(plan.programs, date);
    if (!program) {
      continue;
    }

    const queue = queues.get(program.id) ?? queueFor(plan, program, today);
    queues.set(program.id, queue);

    const past = queue.past.get(date);
    const done = plan.doneDates.some(
      (row) => row.programId === program.id && row.localDate === date,
    );
    const override = entryOn(
      date,
      plan.overrides.filter((row) => row.program_id === program.id),
    );
    const workoutId = done
      ? past?.state === 'done'
        ? past.workoutId
        : null
      : override
        ? override.program_workout_id
        : (queue.ahead.find((day) => day.date === date)?.workoutId ?? null);

    out.set(
      date,
      done || workoutId
        ? {
            kind: 'workout',
            workoutId,
            code: plan.workouts.find((row) => row.id === workoutId)?.code ?? null,
            done,
          }
        : { kind: 'rest' },
    );
  }

  return out;
}
