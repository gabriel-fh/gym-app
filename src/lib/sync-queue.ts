/**
 * Every write the app makes goes here first and reaches Supabase later. A workout
 * happens with the phone in flight mode as often as not, so the queue is the source
 * of truth until the server has acknowledged a row.
 *
 * Each row carries an id generated on the device, so sending the same operation twice
 * is the same as sending it once. A row that was edited while offline overwrites the
 * earlier version of itself in the queue rather than queueing behind it, and the
 * server resolves any remaining conflict by the most recent `updated_at`.
 */
import { z } from 'zod';

import { appStorage, readJson, writeJson } from './storage';

const QUEUE_KEY = 'sync.queue';

/** The tables the app is allowed to write. Program tables are read-only here. */
export const syncTableSchema = z.enum([
  'sessions',
  'session_exercises',
  'set_logs',
  'assessment_results',
  'habit_logs',
  'body_metrics',
  'issues',
  'phase_notes',
  'exercise_notes',
  'exercise_images',
  'day_changes',
  'profiles',
]);

export type SyncTable = z.infer<typeof syncTableSchema>;

export const operationSchema = z.object({
  /** The primary key of the row, generated on the device. */
  rowId: z.string(),
  table: syncTableSchema,
  payload: z.record(z.string(), z.unknown()),
  /** Milliseconds, for ordering and for the age shown in the interface. */
  queuedAt: z.number(),
});

export type SyncOperation = z.infer<typeof operationSchema>;

const queueSchema = z.array(operationSchema);

export function readQueue(): SyncOperation[] {
  return readJson(appStorage, QUEUE_KEY, queueSchema) ?? [];
}

function writeQueue(queue: SyncOperation[]): void {
  writeJson(appStorage, QUEUE_KEY, queue);
}

/**
 * Folds an operation into the queue. Writing the same row again replaces what was
 * waiting for it and keeps its place, because the newer version is the one that
 * matters and its position is where the reader expects it.
 */
export function merge(queue: readonly SyncOperation[], operation: SyncOperation): SyncOperation[] {
  const index = queue.findIndex(
    (queued) => queued.table === operation.table && queued.rowId === operation.rowId,
  );

  if (index === -1) {
    return [...queue, operation];
  }

  const next = [...queue];
  next[index] = {
    ...operation,
    payload: { ...next[index].payload, ...operation.payload },
    queuedAt: next[index].queuedAt,
  };

  return next;
}

export function enqueue(table: SyncTable, rowId: string, payload: Record<string, unknown>): void {
  writeQueue(merge(readQueue(), { table, rowId, payload, queuedAt: Date.now() }));
}

/** Drops the operations the server has accepted, by table and row. */
export function acknowledge(done: readonly { table: SyncTable; rowId: string }[]): void {
  if (done.length === 0) {
    return;
  }

  const accepted = new Set(done.map((entry) => `${entry.table}:${entry.rowId}`));

  writeQueue(readQueue().filter((queued) => !accepted.has(`${queued.table}:${queued.rowId}`)));
}

/** Operations of one table, in the order they were made. */
export function groupByTable(
  queue: readonly SyncOperation[],
): { table: SyncTable; operations: SyncOperation[] }[] {
  const groups = new Map<SyncTable, SyncOperation[]>();

  for (const operation of queue) {
    const current = groups.get(operation.table);
    if (current) {
      current.push(operation);
    } else {
      groups.set(operation.table, [operation]);
    }
  }

  return Array.from(groups, ([table, operations]) => ({ table, operations }));
}

export function pendingCount(): number {
  return readQueue().length;
}

export function clearQueue(): void {
  writeQueue([]);
}
