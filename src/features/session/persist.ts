import { enqueue, enqueueMany, type Write } from '@/lib/sync-queue';

import { setsDone } from './model';
import type { SessionDraft, SetLog } from './model';

/**
 * The session as rows for the server. Nothing here talks to Supabase: it hands the
 * sync queue a row at a time, each with the id the device generated, so sending the
 * same workout twice is the same as sending it once.
 */

export type FinishStatus = 'completed' | 'partial' | 'discarded';

export type CheckIn = {
  effort: number | null;
  energy: number | null;
  sleep: number | null;
  notes: string | null;
};

function sessionWrite(draft: SessionDraft, finished?: { status: FinishStatus } & CheckIn): Write {
  return {
    table: 'sessions',
    rowId: draft.id,
    payload: {
      id: draft.id,
      user_id: draft.userId,
      program_id: draft.programId,
      program_workout_id: draft.programWorkoutId,
      kind: draft.kind,
      local_date: draft.localDate,
      week_number: draft.weekNumber,
      occurrence_date: draft.occurrenceDate ?? null,
      started_at: draft.startedAt,
      status: finished?.status ?? 'in_progress',
      finished_at: finished ? new Date().toISOString() : null,
      effort: finished?.effort ?? null,
      energy: finished?.energy ?? null,
      sleep: finished?.sleep ?? null,
      notes: finished?.notes ?? null,
    },
  };
}

export function queueSession(
  draft: SessionDraft,
  finished?: { status: FinishStatus } & CheckIn,
): void {
  enqueueMany([sessionWrite(draft, finished)]);
}

/** Only the exercises that were touched: an untouched one carries no information. */
function exerciseWrites(draft: SessionDraft): Write[] {
  const writes: Write[] = [];

  for (const exercise of draft.exercises) {
    if (exercise.status === 'pending' && setsDone(exercise) === 0) {
      continue;
    }

    writes.push({
      table: 'session_exercises',
      rowId: exercise.id,
      payload: {
        id: exercise.id,
        session_id: draft.id,
        exercise_id: exercise.exerciseId,
        program_workout_exercise_id: exercise.programWorkoutExerciseId,
        position: exercise.position,
        status: exercise.status,
        skip_reason: exercise.skipReason,
      },
    });

    for (const set of exercise.sets) {
      writes.push({ table: 'set_logs', rowId: set.id, payload: setRow(exercise.id, set) });
    }
  }

  return writes;
}

export function queueExercises(draft: SessionDraft): void {
  enqueueMany(exerciseWrites(draft));
}

function setRow(exerciseId: string, set: SetLog): Record<string, unknown> {
  return {
    id: set.id,
    session_exercise_id: exerciseId,
    set_number: set.setNumber,
    side: set.side,
    reps: set.reps,
    seconds: set.seconds,
    added_load_kg: set.addedLoadKg,
    rir: set.rir,
    rest_planned_seconds: set.restPlannedSeconds,
    completed_at: set.completedAt,
  };
}

/**
 * Marks an undone set as deleted on the server. The whole row travels with the mark,
 * so a set that never left the phone lands already deleted, and the mark takes the
 * queue slot of any copy still waiting, so nothing older can be sent after it. The
 * server keeps a mark once set, whatever arrives later.
 *
 * The mark also frees the set's position: the set logged in its place is queued after
 * it, so the server sees the old one leave before the new one arrives.
 */
export function queueUndoneSet(exerciseId: string, set: SetLog, at = new Date()): void {
  enqueue('set_logs', set.id, { ...setRow(exerciseId, set), deleted_at: at.toISOString() });
}

/**
 * The whole session as one write of the queue. The session row goes first, because the
 * flush sends a table at a time and the server never sees a set before its exercise.
 */
export function queueAll(draft: SessionDraft, finished?: { status: FinishStatus } & CheckIn): void {
  enqueueMany([sessionWrite(draft, finished), ...exerciseWrites(draft)]);
}
