import { enqueue } from '@/lib/sync-queue';

import { setsDone } from './model';
import type { SessionDraft } from './model';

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

export function queueSession(draft: SessionDraft, finished?: { status: FinishStatus } & CheckIn) {
  enqueue('sessions', draft.id, {
    id: draft.id,
    user_id: draft.userId,
    program_id: draft.programId,
    program_workout_id: draft.programWorkoutId,
    kind: draft.kind,
    local_date: draft.localDate,
    week_number: draft.weekNumber,
    started_at: draft.startedAt,
    status: finished?.status ?? 'in_progress',
    finished_at: finished ? new Date().toISOString() : null,
    effort: finished?.effort ?? null,
    energy: finished?.energy ?? null,
    sleep: finished?.sleep ?? null,
    notes: finished?.notes ?? null,
  });
}

/** Only the exercises that were touched: an untouched one carries no information. */
export function queueExercises(draft: SessionDraft): void {
  for (const exercise of draft.exercises) {
    if (exercise.status === 'pending' && setsDone(exercise) === 0) {
      continue;
    }

    enqueue('session_exercises', exercise.id, {
      id: exercise.id,
      session_id: draft.id,
      exercise_id: exercise.exerciseId,
      program_workout_exercise_id: exercise.programWorkoutExerciseId,
      position: exercise.position,
      status: exercise.status,
      skip_reason: exercise.skipReason,
    });

    for (const set of exercise.sets) {
      enqueue('set_logs', set.id, {
        id: set.id,
        session_exercise_id: exercise.id,
        set_number: set.setNumber,
        side: set.side,
        reps: set.reps,
        seconds: set.seconds,
        added_load_kg: set.addedLoadKg,
        rir: set.rir,
        rest_planned_seconds: set.restPlannedSeconds,
        completed_at: set.completedAt,
      });
    }
  }
}

export function queueAll(draft: SessionDraft, finished?: { status: FinishStatus } & CheckIn): void {
  queueSession(draft, finished);
  queueExercises(draft);
}
