import type { TodayPlan } from '@/features/today/use-today';
import type { LocalDate } from '@/lib/local-date';
import { ownQueue, readQueue, enqueue, type SyncOperation } from '@/lib/sync-queue';

/**
 * Skipping a workout of the queue on purpose, and taking the skip back. A skip is the day
 * change of the date the plan put the workout on, written by account and date, so two
 * phones skipping the same one write the same row and a skip taken back is still a row.
 */

type Target = { userId: string; programId: string; date: LocalDate };

function write(target: Target, cancelled: boolean): void {
  enqueue('day_changes', `${target.userId}:${target.date}`, {
    user_id: target.userId,
    program_id: target.programId,
    local_date: target.date,
    kind: 'skipped',
    moved_to: null,
    reason: null,
    cancelled_at: cancelled ? new Date().toISOString() : null,
  });
}

export function skipWorkout(target: Target): void {
  write(target, false);
}

export function unskipWorkout(target: Target): void {
  write(target, true);
}

type PendingSkip = { programId: string; date: LocalDate; cancelled: boolean };

/** Skips written on this phone and not yet sent, the last word for their dates. */
export function pendingSkips(queue: readonly SyncOperation[] = readQueue()): PendingSkip[] {
  return ownQueue(queue).flatMap((operation) => {
    const row = operation.payload;

    if (
      operation.table !== 'day_changes' ||
      operation.failed ||
      row.kind !== 'skipped' ||
      typeof row.program_id !== 'string' ||
      typeof row.local_date !== 'string'
    ) {
      return [];
    }

    return [
      { programId: row.program_id, date: row.local_date, cancelled: row.cancelled_at != null },
    ];
  });
}

export function withPendingSkips(plan: TodayPlan, pending: readonly PendingSkip[]): TodayPlan {
  if (pending.length === 0) {
    return plan;
  }

  const touched = new Set(pending.map((row) => `${row.programId}:${row.date}`));

  return {
    ...plan,
    skips: [
      ...(plan.skips ?? []).filter((row) => !touched.has(`${row.programId}:${row.date}`)),
      ...pending
        .filter((row) => !row.cancelled)
        .map((row) => ({ programId: row.programId, date: row.date })),
    ],
  };
}
