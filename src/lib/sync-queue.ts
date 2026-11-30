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

/**
 * The tables the app is allowed to write. Program tables are read-only here. The order
 * is the order of a flush: a row goes after the rows it points to, so the server never
 * sees a set before the exercise it belongs to.
 */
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
  /**
   * Goes up every time the row is written again. A flush acknowledges the revision it
   * sent, so an edit that lands while the older version is in flight stays queued.
   * Operations queued before this field existed read as 0.
   */
  revision: z.number().int().nonnegative().default(0),
});

export type SyncOperation = z.infer<typeof operationSchema>;

/** One bad entry drops itself: losing the whole queue to it would lose a workout. */
const queueSchema = z.array(z.unknown()).transform((entries) =>
  entries.flatMap((entry) => {
    const parsed = operationSchema.safeParse(entry);
    return parsed.success ? [parsed.data] : [];
  }),
);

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
  const payload = { ...next[index].payload, ...operation.payload };

  // A deletion mark is final, here as on the server: a later write of the same row
  // keeps it, whatever it says.
  if (next[index].payload.deleted_at != null) {
    payload.deleted_at = next[index].payload.deleted_at;
  }

  next[index] = {
    ...operation,
    payload,
    queuedAt: next[index].queuedAt,
    revision: next[index].revision + 1,
  };

  return next;
}

export function enqueue(table: SyncTable, rowId: string, payload: Record<string, unknown>): void {
  writeQueue(merge(readQueue(), { table, rowId, payload, queuedAt: Date.now(), revision: 1 }));
}

/**
 * Drops the operations the server has accepted, by table, row and revision. A row
 * written again after it was sent has a newer revision and waits for the next flush.
 */
export function acknowledge(
  done: readonly { table: SyncTable; rowId: string; revision: number }[],
): void {
  if (done.length === 0) {
    return;
  }

  const accepted = new Set(done.map((entry) => `${entry.table}:${entry.rowId}:${entry.revision}`));

  writeQueue(
    readQueue().filter(
      (queued) => !accepted.has(`${queued.table}:${queued.rowId}:${queued.revision}`),
    ),
  );
}

/**
 * Operations of one table, in the order they were made, and the tables parents first.
 * Ordering by the first operation of each table instead would let a set queued ahead
 * of its exercise (an undo mark is) go out first; the server refuses it, the flush
 * stops there, and the exercise it waits for never leaves.
 */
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

  const order = syncTableSchema.options;

  return Array.from(groups, ([table, operations]) => ({ table, operations })).sort(
    (a, b) => order.indexOf(a.table) - order.indexOf(b.table),
  );
}

export function pendingCount(): number {
  return readQueue().length;
}

export function clearQueue(): void {
  writeQueue([]);
}
