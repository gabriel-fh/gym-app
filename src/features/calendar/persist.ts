import { randomUUID } from 'expo-crypto';

import { enqueue } from '@/lib/sync-queue';
import type { LocalDate } from '@/lib/local-date';

import { pendingSessions } from './pending';

type PastWorkout = {
  userId: string;
  programId: string | null;
  programWorkoutId: string | null;
  date: LocalDate;
  occurrenceDate?: LocalDate | null;
};

/**
 * A workout that happened and was never logged, written after the fact. There are no
 * sets to go with it, because there is nothing honest to put in them: it records that
 * the day was trained, not what was lifted.
 *
 * Midday on the date stands for both ends of it. The column only insists that the end
 * is not before the start, and inventing a duration would be inventing data.
 */
export function logPastWorkout(input: PastWorkout): string {
  // A second tap, or a tap before the first one reached the server, is the same workout.
  const already = pendingSessions(input.date, input.date).find(
    (row) => row.status === 'completed' || row.status === 'partial',
  );
  if (already) {
    return already.id;
  }

  const id = randomUUID();
  const at = new Date(`${input.date}T12:00:00`).toISOString();

  enqueue('sessions', id, {
    id,
    user_id: input.userId,
    program_id: input.programId,
    program_workout_id: input.programWorkoutId,
    kind: 'workout',
    local_date: input.date,
    week_number: null,
    occurrence_date: input.occurrenceDate ?? null,
    started_at: at,
    finished_at: at,
    status: 'completed',
    effort: null,
    energy: null,
    sleep: null,
    notes: null,
  });

  return id;
}

/**
 * How many times a habit was done on a date. The row is keyed by the habit and the
 * day, not by an id, so marking it again replaces the count instead of stacking a
 * second row for the same day.
 */
export function queueHabit(input: {
  userId: string;
  habitId: string;
  date: LocalDate;
  count: number;
  /** The version of the count the edit was made on. */
  shown: number | null;
}): void {
  enqueue(
    'habit_logs',
    `${input.habitId}:${input.date}`,
    {
      user_id: input.userId,
      habit_id: input.habitId,
      local_date: input.date,
      count: input.count,
    },
    input.shown,
  );
}

/**
 * What the scale said on a date. One row per day, replaced rather than stacked, so
 * stepping on the scale twice in a morning leaves one number and not an average of
 * two moods.
 */
export function queueWeight(input: {
  userId: string;
  date: LocalDate;
  weightKg: number | null;
  /** The version of the weighing the edit was made on. */
  shown: number | null;
}): void {
  enqueue(
    'body_metrics',
    input.date,
    { user_id: input.userId, local_date: input.date, weight_kg: input.weightKg },
    input.shown,
  );
}
