/**
 * Every write the app makes goes here first and reaches Supabase later. A workout
 * happens with the phone in flight mode as often as not, so the queue is the source
 * of truth until the server has acknowledged a row.
 *
 * Each row carries an id generated on the device, so sending the same operation twice
 * is the same as sending it once. A row that was edited while offline overwrites the
 * earlier version of itself in the queue rather than queueing behind it.
 *
 * The rows kept one per natural key (a weighing, a habit count, an assessment result)
 * can be written by two phones for the same key. Those carry the server version the
 * edit was made on, and one made on an older version comes back as a conflict for me
 * to settle instead of overwriting what the other phone wrote. See docs/spec.md.
 */
import { z } from 'zod';

import { appStorage, readJson, writeJson } from './storage';

const QUEUE_KEY = 'sync.queue';
const LANDED_KEY = 'sync.landed';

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
  'meal_logs',
  'shopping_logs',
  'meal_reminders',
  'hard_days',
  'weekly_checkins',
  'profiles',
]);

export type SyncTable = z.infer<typeof syncTableSchema>;

/** The tables written by natural key and by version, through `sync_keyed`. */
export const KEYED_TABLES: readonly SyncTable[] = [
  'body_metrics',
  'habit_logs',
  'assessment_results',
];

export function isKeyed(table: SyncTable): boolean {
  return KEYED_TABLES.includes(table);
}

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
  /**
   * For a keyed table, the server version the edit was made on, or null when the phone
   * never saw a row for the key. Absent on writes queued before versions existed, which
   * go out the way they always did.
   */
  base: z.number().int().nullable().optional(),
  /** What the server held when it turned this edit down as made on an older version. */
  conflict: z
    .object({ server: z.record(z.string(), z.unknown()), version: z.number().int() })
    .optional(),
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

/**
 * A stored list, parsed once per text it holds. Parsing and validating it again on every
 * read is what made a tap slow: one write reads the queue five times. Comparing the text
 * keeps the storage as the truth, whoever wrote or cleared it.
 */
function remembered<T>(key: string, parse: () => T): () => T {
  let last: { raw: string | undefined; value: T } | null = null;

  return () => {
    const raw = appStorage.getString(key);
    if (!last || last.raw !== raw) {
      const value = parse();
      // A value that did not fit was dropped on the way, so the text is read again.
      last = { raw: appStorage.getString(key), value };
    }
    return last.value;
  };
}

const parsedQueue = remembered(QUEUE_KEY, () =>
  withKnownOwners(readJson(appStorage, QUEUE_KEY, queueSchema) ?? []),
);

export function readQueue(): SyncOperation[] {
  return parsedQueue();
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
  changed();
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

  // The server has not seen the waiting edit, so the version it was made on is still
  // the one this edit stands on too.
  const base = next[index].base !== undefined ? next[index].base : operation.base;

  next[index] = {
    ...operation,
    owner: operation.owner ?? next[index].owner,
    payload,
    queuedAt: next[index].queuedAt,
    revision: next[index].revision + 1,
    ...(base !== undefined ? { base } : {}),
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

export type Write = {
  table: SyncTable;
  rowId: string;
  payload: Record<string, unknown>;
  /**
   * For a keyed table, the version of the value the edit was made on, as the screen had
   * it when it took the value: null when the screen had no row.
   */
  shown?: number | null;
};

/**
 * Several writes folded in at once: the queue is read and written a single time, and
 * whoever sends it is told a single time.
 *
 * A finished set used to queue the session, every exercise and every set one by one,
 * and each of those read, validated and rewrote the whole queue. By the end of a
 * workout that was thirty reads and thirty writes of a growing file behind one tap,
 * which is the tap feeling slow.
 */
export function enqueueMany(writes: readonly Write[]): void {
  if (writes.length === 0) {
    return;
  }

  const account = owner ?? undefined;
  const at = Date.now();
  let queue = readQueue();

  for (const write of writes) {
    const operation: SyncOperation = {
      table: write.table,
      rowId: write.rowId,
      payload: write.payload,
      queuedAt: at,
      revision: 1,
      ...(owner ? { owner } : {}),
      ...(isKeyed(write.table)
        ? { base: standingOn(write.table, write.rowId, account, write.shown ?? null) }
        : {}),
    };

    // A row already waiting with this exact content has nothing to say again. Every
    // finished set re-queues the sets before it, and resending them costs the flush
    // what it costs the tap.
    const waiting = queue.find((queued) => sameRow(queued, operation));

    if (waiting && same(waiting.payload, write.payload)) {
      continue;
    }

    queue = merge(queue, operation);
  }

  writeQueue(queue);

  for (const listener of listeners) {
    listener();
  }
}

/** Whether a row would be written again as it already stands. Payloads are flat rows. */
function same(a: Record<string, unknown>, b: Record<string, unknown>): boolean {
  const keys = Object.keys(b);

  if (keys.length !== Object.keys(a).length) {
    return false;
  }

  return keys.every((key) => Object.is(a[key], b[key]));
}

/**
 * `shown` is, for a keyed table, the version of the value the edit was made on, as the
 * screen had it when it took the value: null when the screen had no row.
 */
export function enqueue(
  table: SyncTable,
  rowId: string,
  payload: Record<string, unknown>,
  shown: number | null = null,
): void {
  enqueueMany([{ table, rowId, payload, shown }]);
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

/**
 * Puts every refused row back in line, for when I ask to try again. A conflict stays:
 * sending it again would only be turned down again, it waits for me to choose.
 */
export function clearFailures(): void {
  writeQueue(
    readQueue().map((queued) => {
      if (queued.conflict) {
        return queued;
      }
      const { failed: _failed, ...rest } = queued;
      return rest;
    }),
  );
}

/** Sets aside edits the server turned down as made on an older version, with what it holds. */
export function markConflicts(
  entries: readonly (Revision & { server: Record<string, unknown>; version: number })[],
  at = Date.now(),
): void {
  if (entries.length === 0) {
    return;
  }

  const byKey = new Map(entries.map((entry) => [revisionKey(entry), entry]));

  writeQueue(
    readQueue().map((queued) => {
      const entry = byKey.get(revisionKey(queued));
      return entry
        ? {
            ...queued,
            failed: { message: 'conflict', code: 'conflict', at },
            conflict: { server: entry.server, version: entry.version },
          }
        : queued;
    }),
  );
}

/** The conflicts waiting for me, oldest first. */
export function conflicts(): SyncOperation[] {
  return ownQueue().filter((queued) => queued.conflict);
}

/**
 * Settles a conflict. Keeping mine sends it again on the version the server holds now,
 * so it lands unless the other phone moved the row once more. Keeping the server's
 * drops my edit; the screens read the row again and show what the server holds.
 */
export function resolveConflict(target: SyncOperation, keep: 'mine' | 'server'): void {
  const conflict = target.conflict;
  if (!conflict) {
    return;
  }

  const queue = readQueue();
  const index = queue.findIndex((queued) => sameRow(queued, target));
  if (index === -1) {
    return;
  }

  if (keep === 'server') {
    writeQueue(queue.filter((_, at) => at !== index));
    return;
  }

  const { failed: _failed, conflict: _conflict, ...rest } = queue[index];
  const next = [...queue];
  next[index] = { ...rest, base: conflict.version };
  writeQueue(next);

  for (const listener of listeners) {
    listener();
  }
}

export function failedCount(): number {
  return ownQueue().filter((queued) => queued.failed).length;
}

/**
 * Drops the operations the server has accepted, by table, row and revision. A row
 * written again after it was sent has a newer revision and waits for the next flush.
 */
export function acknowledge(
  done: readonly Revision[],
  landed?: {
    /** What was sent, as sent: a revision written over since is no longer in the queue. */
    sent: readonly SyncOperation[];
    /**
     * The rows the server stored, when it said, with the fields it stored them with: one
     * it kept as it was did not land, and one it changed on the way in landed changed.
     */
    stored?: ReadonlyMap<string, Record<string, unknown>>;
  },
): void {
  if (done.length === 0) {
    return;
  }

  const accepted = new Set(done.map(revisionKey));
  const queue = readQueue();
  const source = landed?.sent ?? queue;

  keepLanded(
    source.flatMap((operation) => {
      if (!accepted.has(revisionKey(operation))) {
        return [];
      }
      if (!landed?.stored) {
        return [operation];
      }
      const stored = landed.stored.get(operation.rowId);
      return stored ? [{ ...operation, payload: { ...operation.payload, ...stored } }] : [];
    }),
  );
  writeQueue(queue.filter((queued) => !accepted.has(revisionKey(queued))));
}

/** The writes a saved read has to be told about until it is read again: the schedule's and the menu's. */
const LANDED_TABLES: readonly SyncTable[] = [
  'sessions',
  'habit_logs',
  'day_changes',
  'meal_logs',
  'shopping_logs',
  'meal_reminders',
  'hard_days',
  'weekly_checkins',
];
/**
 * As long as a saved read can live (the screens' cache keeps one 30 days) and a day more,
 * so a write is never dropped before every read that could miss it is gone.
 */
const LANDED_KEEP_MS = 31 * 24 * 60 * 60 * 1000;
const LANDED_MAX = 1000;

const landedSchema = z.array(z.unknown()).transform((entries) =>
  entries.flatMap((entry) => {
    const parsed = operationSchema.extend({ landedAt: z.number() }).safeParse(entry);
    return parsed.success ? [parsed.data] : [];
  }),
);

type LandedOperation = SyncOperation & { landedAt: number };

const readLanded = remembered<LandedOperation[]>(
  LANDED_KEY,
  () => readJson(appStorage, LANDED_KEY, landedSchema) ?? [],
);

/**
 * Only the last write of each row, when it says everything the earlier ones said: laid
 * over a read, the later one wins anyway. A list ticked every week kept a copy per tick
 * for a month, and every write of the app went through all of them.
 */
function latestPerRow(entries: readonly LandedOperation[]): LandedOperation[] {
  const later = new Map<string, LandedOperation[]>();
  const kept: LandedOperation[] = [];

  for (let index = entries.length - 1; index >= 0; index -= 1) {
    const entry = entries[index];
    const key = `${entry.table}:${entry.rowId}`;
    const after = later.get(key) ?? [];
    const said = after.some(
      (next) =>
        next.owner === entry.owner &&
        Object.keys(entry.payload).every((column) => column in next.payload),
    );

    if (!said) {
      kept.push(entry);
      later.set(key, [...after, entry]);
    }
  }

  return kept.reverse();
}

function keepLanded(accepted: readonly SyncOperation[]): void {
  const now = Date.now();
  const fresh = accepted
    .filter((operation) => LANDED_TABLES.includes(operation.table))
    .map((operation) => ({ ...operation, landedAt: now }));

  if (fresh.length === 0) {
    return;
  }

  writeJson(
    appStorage,
    LANDED_KEY,
    latestPerRow([
      ...readLanded().filter((entry) => now - entry.landedAt < LANDED_KEEP_MS),
      ...fresh,
    ]).slice(-LANDED_MAX),
  );
  changed();
}

/** What the phone wrote that a saved read may not hold: what landed, and what still waits. */
export type Writes = {
  landed: readonly LandedOperation[];
  queue: readonly SyncOperation[];
};

let writes: Writes | null = null;
const changeListeners = new Set<Listener>();

function changed(): void {
  writes = null;
  for (const listener of changeListeners) {
    listener();
  }
}

/** Called whenever the queue or what landed from it changes, for screens that lay it over a read. */
export function onWritesChange(listener: Listener): () => void {
  changeListeners.add(listener);
  return () => {
    changeListeners.delete(listener);
  };
}

/** The same object until something changes, so a screen can subscribe to it. */
export function currentWrites(): Writes {
  writes ??= { landed: readLanded(), queue: readQueue() };
  return writes;
}

function sameEntries(a: readonly SyncOperation[], b: readonly SyncOperation[]): boolean {
  return (
    a.length === b.length &&
    a.every((entry, index) => {
      const other = b[index];
      return (
        entry === other ||
        (entry.rowId === other.rowId &&
          entry.table === other.table &&
          entry.owner === other.owner &&
          entry.revision === other.revision &&
          Boolean(entry.failed) === Boolean(other.failed) &&
          (entry as Partial<LandedOperation>).landedAt ===
            (other as Partial<LandedOperation>).landedAt &&
          same(entry.payload, other.payload))
      );
    })
  );
}

/**
 * The writes of some tables only, the same object until one of them changes. A screen
 * that reads the schedule has no reason to work again because a shopping item was ticked.
 */
export function writesOf(tables: readonly SyncTable[]): () => Writes {
  let from: Writes | null = null;
  let own: Writes = { landed: [], queue: [] };

  return () => {
    const all = currentWrites();
    if (all !== from) {
      from = all;
      const next = {
        landed: all.landed.filter((entry) => tables.includes(entry.table)),
        queue: all.queue.filter((entry) => tables.includes(entry.table)),
      };
      if (!sameEntries(own.landed, next.landed) || !sameEntries(own.queue, next.queue)) {
        own = next;
      }
    }
    return own;
  };
}

/**
 * Writes of this account a read that began at a given moment does not hold, oldest first:
 * what the server took after it, then what still waits. Laid over the read, they show what
 * the phone did without waiting for the next one.
 */
export function writesSince(time: number, from: Writes = currentWrites()): SyncOperation[] {
  return ownQueue([
    ...from.landed
      .filter((entry) => entry.landedAt > time)
      .map(({ landedAt: _landedAt, ...operation }) => operation),
    ...from.queue,
  ]);
}

/** Writes of this account the server took after a given moment, oldest first. */
export function landedSince(time: number): SyncOperation[] {
  return ownQueue(
    readLanded()
      .filter((entry) => entry.landedAt > time)
      .map(({ landedAt: _landedAt, ...operation }) => operation),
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
  return ownQueue().length;
}

const STEPS_KEY = 'sync.steps';

const stepsSchema = z.record(z.string(), z.record(z.string(), z.number().int()));

function stepKey(table: SyncTable, rowId: string, account: string | undefined): string {
  return `${account ?? ''}:${table}:${rowId}`;
}

/** How many of my own steps a row keeps: enough for any burst of edits, not a history. */
const STEPS_KEPT = 20;

/**
 * Notes that this phone took a row from one version to the next. A screen still showing
 * the version from before (its read has not come back yet) stands, in fact, on mine.
 * Only my own writes are noted: a version another phone made never is.
 */
export function recordOwnStep(
  table: SyncTable,
  rowId: string,
  account: string | undefined,
  from: number | null,
  to: number,
): void {
  if (from === to) {
    return;
  }

  const steps = readJson(appStorage, STEPS_KEY, stepsSchema) ?? {};
  const key = stepKey(table, rowId, account);
  const entries = Object.entries({ ...steps[key], [String(from)]: to }).slice(-STEPS_KEPT);
  steps[key] = Object.fromEntries(entries);
  writeJson(appStorage, STEPS_KEY, steps);
}

/**
 * The version an edit stands on: the one the screen showed when the value was taken,
 * carried forward through the steps this phone took itself since.
 */
export function standingOn(
  table: SyncTable,
  rowId: string,
  account: string | undefined,
  shown: number | null,
): number | null {
  const steps = (readJson(appStorage, STEPS_KEY, stepsSchema) ?? {})[
    stepKey(table, rowId, account)
  ];
  let version = shown;

  for (let hop = 0; steps && hop < STEPS_KEPT; hop += 1) {
    const next: number | undefined = steps[String(version)];
    if (next === undefined || next === version) {
      break;
    }
    version = next;
  }

  return version;
}

/**
 * Moves an edit still waiting onto the version my last write just made. It was made on
 * top of that write, so it stands on its version and not on the one before it.
 */
export function rebaseWaiting(
  table: SyncTable,
  rowId: string,
  account: string | undefined,
  from: number | null,
  to: number,
): void {
  const queue = readQueue();
  let moved = false;

  const next = queue.map((queued) => {
    if (
      queued.table === table &&
      queued.rowId === rowId &&
      queued.owner === account &&
      queued.base === from &&
      !queued.conflict
    ) {
      moved = true;
      return { ...queued, base: to };
    }
    return queued;
  });

  if (moved) {
    writeQueue(next);
  }
}

/** A version on a row read from the server, when the server has them. */
export function versionOf(row: object): number | null {
  const value = (row as { version?: unknown }).version;
  return typeof value === 'number' ? value : null;
}

export function clearQueue(): void {
  writeQueue([]);
}
