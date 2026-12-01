import type { LocalDate } from '@/lib/local-date';
import { ownQueue, readQueue, type SyncOperation } from '@/lib/sync-queue';
import type { Enums } from '@/types/database';

export type PendingSession = {
  id: string;
  local_date: LocalDate;
  status: Enums<'session_status'>;
  started_at: string;
  finished_at: string | null;
  effort: number | null;
  notes: string | null;
  program_id: string | null;
  program_workout_id: string | null;
  occurrence_date: LocalDate | null;
};

const text = (value: unknown) => (typeof value === 'string' ? value : null);

/**
 * Sessions written on the phone and not yet on the server, as a read would return them.
 * Without them a day marked as trained offline reads as missed until it is sent, and
 * offers to be marked again.
 */
export function pendingSessions(
  from: LocalDate,
  to: LocalDate,
  queue: readonly SyncOperation[] = readQueue(),
): PendingSession[] {
  return ownQueue(queue).flatMap((operation) => {
    const row = operation.payload;
    const date = text(row.local_date);
    const status = text(row.status) as Enums<'session_status'> | null;
    const started = text(row.started_at);

    if (
      operation.table !== 'sessions' ||
      operation.failed ||
      !date ||
      date < from ||
      date > to ||
      !status ||
      !started
    ) {
      return [];
    }

    return [
      {
        id: operation.rowId,
        local_date: date,
        status,
        started_at: started,
        finished_at: text(row.finished_at),
        effort: typeof row.effort === 'number' ? row.effort : null,
        notes: text(row.notes),
        program_id: text(row.program_id),
        program_workout_id: text(row.program_workout_id),
        occurrence_date: text(row.occurrence_date),
      },
    ];
  });
}

/** The server's rows with the phone's on top: a row on both is the phone's newer write. */
export function withPending<T extends { id: string }>(
  server: readonly T[],
  pending: readonly T[],
): T[] {
  const mine = new Set(pending.map((row) => row.id));
  return [...server.filter((row) => !mine.has(row.id)), ...pending];
}
