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
  /**
   * Set when the server refused this revision for good, for a reason sending it again
   * will not change. The row stays on the phone and in sight, but no longer holds up
   * the rows behind it. Writing the row again clears it.
   */
  failed: z.object({ message: z.string(), code: z.string().nullable(), at: z.number() }).optional(),
  /**
   * The account that made the write. Only that account sends it, so a row of mine never
   * goes out under someone else's credentials. Operations from before this field have
   * none and go with whoever is signed in, as they always did.
   */
  owner: z.string().optional(),
});

export type SyncOperation = z.infer<typeof operationSchema>;

/** One bad entry drops itself: losing the whole queue to it would lose a workout. */
const queueSchema = z.array(z.unknown()).transform((entries) =>
  entries.flatMap((entry) => {
    const parsed = operationSchema.safeParse(entry);
    return parsed.success ? [parsed.data] : [];
  }),
);

/**
 * A write from before owners were recorded names its account in the row itself, or
 * hangs from a parent that does: an exercise from its session, a set from its exercise.
 * That is who it belongs to, whoever is signed in now. A row whose parent already left
 * the queue stays without an owner: no account takes it, and a refusal of it is never
 * written down as final, so the account it belongs to still sends it.
 */
function withKnownOwners(queue: SyncOperation[]): SyncOperation[] {
  const owners = new Map<string, string>();
  const named = (queued: SyncOperation) =>
    typeof queued.payload.user_id === 'string' ? queued.payload.user_id : undefined;
  const parent = (queued: SyncOperation) => {
    const id =
      queued.table === 'session_exercises'
        ? queued.payload.session_id
        : queued.table === 'set_logs'
          ? queued.payload.session_exercise_id
          : undefined;
    return typeof id === 'string' ? owners.get(id) : undefined;
  };

  // Parents come first in the order of the tables, but a pass per level is cheap and
  // does not rely on it.
  let resolved = queue;
  for (let pass = 0; pass < 3; pass += 1) {
    for (const queued of resolved) {
      const known = queued.owner ?? named(queued);
      if (known) {
        owners.set(queued.rowId, known);
      }
    }
    resolved = resolved.map((queued) => {
      if (queued.owner !== undefined) {
        return queued;
      }
      const known = named(queued) ?? parent(queued);
      return known ? { ...queued, owner: known } : queued;
    });
  }

  return resolved;
}

export function readQueue(): SyncOperation[] {
  return withKnownOwners(readJson(appStorage, QUEUE_KEY, queueSchema) ?? []);
}

let owner: string | null = null;

/** Who is signed in. Set by the session, read by every write and every flush. */
export function setQueueOwner(userId: string | null): void {
  owner = userId;
}

export function queueOwner(): string | null {
  return owner;
}

/** The operations the signed-in account may send and should see counted. */
export function ownQueue(queue: readonly SyncOperation[] = readQueue()): SyncOperation[] {
  return queue.filter((queued) => queued.owner === undefined || queued.owner === owner);
}

/** Two writes are of the same row only within one account. A day is a key for each of us. */
function sameRow(a: SyncOperation, b: SyncOperation): boolean {
  return (
    a.table === b.table &&
    a.rowId === b.rowId &&
    (a.owner === undefined || b.owner === undefined || a.owner === b.owner)
  );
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
  const index = queue.findIndex((queued) => sameRow(queued, operation));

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
    owner: operation.owner ?? next[index].owner,
    payload,
    queuedAt: next[index].queuedAt,
    revision: next[index].revision + 1,
  };

  return next;
}

type Listener = () => void;

const listeners = new Set<Listener>();

/** Called after every write to the queue, so whoever sends it can send it now. */
export function onEnqueue(listener: Listener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function enqueue(table: SyncTable, rowId: string, payload: Record<string, unknown>): void {
  writeQueue(
    merge(readQueue(), {
      table,
      rowId,
      payload,
      queuedAt: Date.now(),
      revision: 1,
      ...(owner ? { owner } : {}),
    }),
  );

  for (const listener of listeners) {
    listener();
  }
}

type Revision = { table: SyncTable; rowId: string; revision: number; owner?: string };

function revisionKey(entry: Revision): string {
  return `${entry.owner ?? ''}:${entry.table}:${entry.rowId}:${entry.revision}`;
}

/**
 * Sets aside the revisions the server refused for good. A newer revision of the same
 * row is an edit made after the refusal and is left to be sent.
 */
export function markFailed(
  refused: readonly (Revision & { message: string; code: string | null })[],
  at = Date.now(),
): void {
  if (refused.length === 0) {
    return;
  }

  const byKey = new Map(refused.map((entry) => [revisionKey(entry), entry]));

  writeQueue(
    readQueue().map((queued) => {
      const entry = byKey.get(revisionKey(queued));
      return entry
        ? { ...queued, failed: { message: entry.message, code: entry.code, at } }
        : queued;
    }),
  );
}

/** Puts every refused row back in line, for when I ask to try again. */
export function clearFailures(): void {
  writeQueue(readQueue().map(({ failed: _failed, ...queued }) => queued));
}

export function failedCount(): number {
  return ownQueue().filter((queued) => queued.failed).length;
}

/**
 * Drops the operations the server has accepted, by table, row and revision. A row
 * written again after it was sent has a newer revision and waits for the next flush.
 */
export function acknowledge(done: readonly Revision[]): void {
  if (done.length === 0) {
    return;
  }

  const accepted = new Set(done.map(revisionKey));

  writeQueue(readQueue().filter((queued) => !accepted.has(revisionKey(queued))));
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
  return ownQueue().length;
}

export function clearQueue(): void {
  writeQueue([]);
}
