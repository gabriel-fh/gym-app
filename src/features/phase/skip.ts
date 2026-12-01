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
  const now = new Date().toISOString();

  // One row per occurrence: the phase and the date it was planned for.
  enqueue('day_changes', `${target.userId}:${target.programId}:${target.date}`, {
    user_id: target.userId,
    program_id: target.programId,
    local_date: target.date,
    kind: 'skipped',
    moved_to: null,
    reason: null,
    cancelled_at: cancelled ? now : null,
    // Between phones, the later decision stands, whichever is sent last.
    decided_at: now,
  });
}

export function skipWorkout(target: Target): void {
  write(target, false);
}

export function unskipWorkout(target: Target): void {
  write(target, true);
}

/** One decision about an occurrence: skipped, or the skip taken back, and when it was made. */
export type SkipDecision = {
  programId: string;
  date: LocalDate;
  cancelled: boolean;
  decidedAt: string | null;
};

/** A moment as milliseconds, whether it came from the server or was written on the phone. */
function timeOf(value: string): number {
  const iso = value.replace(' ', 'T').replace(/([+-]\d\d)$/, '$1:00');
  const time = Date.parse(iso);
  return Number.isNaN(time) ? 0 : time;
}

/**
 * The skips in force: the read's decisions with the phone's laid over them in the order
 * they were written, by the rule the server keeps. A decision gives way only to one made
 * at the same time or later, and one with no time never replaces one that has it, so a
 * write that landed late, or one still waiting, never brings back a decision since
 * overturned.
 */
export function skipsInForce(
  read: readonly SkipDecision[],
  phone: readonly SkipDecision[],
): { programId: string; date: LocalDate }[] {
  const decided = new Map(read.map((row) => [`${row.programId}:${row.date}`, row]));

  for (const row of phone) {
    const key = `${row.programId}:${row.date}`;
    const known = decided.get(key);
    const kept =
      known?.decidedAt != null &&
      (row.decidedAt == null || timeOf(row.decidedAt) < timeOf(known.decidedAt));
    if (!kept) {
      decided.set(key, row);
    }
  }

  return [...decided.values()]
    .filter((row) => !row.cancelled)
    .map((row) => ({ programId: row.programId, date: row.date }));
}

/** Skips written on this phone that a read may not hold yet, in the order written. */
export function pendingSkips(queue: readonly SyncOperation[] = readQueue()): SkipDecision[] {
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
      {
        programId: row.program_id,
        date: row.local_date,
        cancelled: row.cancelled_at != null,
        decidedAt: typeof row.decided_at === 'string' ? row.decided_at : null,
      },
    ];
  });
}

export function withPendingSkips(plan: TodayPlan, pending: readonly SkipDecision[]): TodayPlan {
  if (pending.length === 0) {
    return plan;
  }

  // An older saved plan kept only the skips in force, with no time on them.
  const read =
    plan.decisions ??
    (plan.skips ?? []).map((row) => ({ ...row, cancelled: false, decidedAt: null }));

  return { ...plan, skips: skipsInForce(read, pending) };
}
