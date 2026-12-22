/**
 * Drains the queue into Supabase. Every operation is an upsert keyed by the id the
 * device generated, so a flush that fails halfway and runs again changes nothing. The
 * keyed tables go through `sync_keyed` instead, which answers per row whether the edit
 * was applied, was already there, or was made on a version the server has moved past.
 */
import NetInfo from '@react-native-community/netinfo';
import { useEffect } from 'react';
import { AppState } from 'react-native';
import { create } from 'zustand';
import { z } from 'zod';

import type { Json } from '@/types/database';

import { supabase } from './supabase';
import {
  acknowledge,
  clearFailures,
  failedCount,
  groupByTable,
  isKeyed,
  markConflicts,
  markFailed,
  onEnqueue,
  ownQueue,
  pendingCount,
  queueOwner,
  readQueue,
  rebaseWaiting,
  recordOwnStep,
  type SyncOperation,
  type SyncTable,
} from './sync-queue';

type SyncState = {
  /** Every row still on the phone, the refused ones included. */
  pending: number;
  /** Rows the server refused for good: on the phone, in sight, not holding up the rest. */
  failed: number;
  flushing: boolean;
  /** The last failure, kept so the interface can say what is holding the queue. */
  lastError: string | null;
  refresh: () => void;
  flush: (options?: { retryFailed?: boolean }) => Promise<void>;
};

const keyedAnswerSchema = z.array(
  z.object({
    key: z.string(),
    status: z.enum(['applied', 'duplicate', 'conflict']),
    version: z.number().int(),
    server: z.record(z.string(), z.unknown()).optional(),
  }),
);

type KeyedAnswer = z.infer<typeof keyedAnswerSchema>[number];

type UpsertResult = {
  error: { message: string; code?: string | null } | null;
  status?: number;
  /** For a keyed table, what became of each row. */
  answers?: KeyedAnswer[];
  /**
   * For a table the server may keep as it was or change on the way in, the rows it stored,
   * by row id, with the fields it stored them with. A row missing was kept as it was.
   */
  stored?: Map<string, Record<string, unknown>>;
};

/**
 * A refusal sending again cannot change: the row breaks a rule of the table. No
 * network, a server error, an expired token or a rate limit are only a bad moment, and
 * the row waits for the next flush.
 */
export function isPermanent(result: UpsertResult): boolean {
  const status = result.status ?? 0;

  return status >= 400 && status < 500 && status !== 401 && status !== 408 && status !== 429;
}

/** The column (or columns) an upsert resolves on, per table. */
const CONFLICT_TARGET: Record<SyncTable, string> = {
  sessions: 'id',
  session_exercises: 'id',
  set_logs: 'id',
  // One result per item of an assessment, so the item is the key.
  assessment_results: 'user_id,program_id,kind,item_key',
  // One count per habit per day, so the day is the key and there is no id to carry.
  habit_logs: 'user_id,habit_id,local_date',
  // One weighing per day, so the day is the key.
  body_metrics: 'user_id,local_date',
  issues: 'id',
  phase_notes: 'id',
  // One note per exercise, so the pair is the key and there is no id to carry.
  exercise_notes: 'user_id,exercise_id',
  // One picture per movement, the same key as the note beside it.
  exercise_images: 'user_id,exercise_id',
  // One change per occurrence, so a skip from two phones lands on one row.
  day_changes: 'user_id,program_id,local_date',
  // The menu is marked by day or by week, so none of its rows carries an id either.
  meal_logs: 'user_id,meal_id,local_date',
  shopping_logs: 'user_id,shopping_item_id,week_start',
  meal_reminders: 'user_id,slot',
  hard_days: 'user_id,local_date',
  weekly_checkins: 'user_id,week_start',
  profiles: 'id',
};

async function upsert(
  table: SyncTable,
  operations: readonly SyncOperation[],
): Promise<UpsertResult> {
  const request = supabase
    .from(table)
    .upsert(operations.map((operation) => operation.payload) as never, {
      onConflict: CONFLICT_TARGET[table],
    });

  if (table === 'sessions') {
    // The server lets go of an occurrence that no longer matches the plan: what the phone
    // lays over a read is the occurrence it stored, not the one sent.
    const result = (await Promise.resolve(request.select('id, occurrence_date'))) as {
      data: { id: string; occurrence_date: string | null }[] | null;
      error: UpsertResult['error'];
      status?: number;
    };

    return {
      error: result.error,
      status: result.status,
      stored: new Map(
        (result.data ?? []).map((row) => [row.id, { occurrence_date: row.occurrence_date }]),
      ),
    };
  }

  if (table === 'day_changes') {
    // The server keeps a skip as it is when the write carries an older decision, and says
    // nothing about it: only the rows it hands back were changed.
    const result = (await Promise.resolve(request.select('user_id, program_id, local_date'))) as {
      data: { user_id: string; program_id: string | null; local_date: string }[] | null;
      error: UpsertResult['error'];
      status?: number;
    };

    return {
      error: result.error,
      status: result.status,
      stored: new Map(
        (result.data ?? []).map((row) => [
          `${row.user_id}:${row.program_id}:${row.local_date}`,
          {},
        ]),
      ),
    };
  }

  return (await Promise.resolve(request)) as UpsertResult;
}

/** PostgREST's answer for a function it does not have. */
const NO_FUNCTION = 'PGRST202';

/**
 * Sends rows of one table, by version when the table is keyed and the server can. The
 * server is asked every time: until the migration lands it has no `sync_keyed` and the
 * rows go as plain upserts, as before, and the moment it lands every row goes by version.
 * One more request per flush is the price; remembering the answer would let a write slip
 * past a version that already exists.
 */
export async function write(
  table: SyncTable,
  operations: readonly SyncOperation[],
): Promise<UpsertResult> {
  if (!isKeyed(table)) {
    return await upsert(table, operations);
  }

  // An edit made on a version it read can only go by version: the server that gave the
  // version has the function, and a plain upsert would overwrite whatever came after.
  const versioned = operations.some((operation) => typeof operation.base === 'number');

  const result = (await Promise.resolve(
    supabase.rpc('sync_keyed', {
      p_table: table,
      p_rows: operations.map((operation) => ({
        key: operation.rowId,
        base: operation.base ?? null,
        // Queued before versions existed: it goes out the way it always did.
        force: operation.base === undefined,
        values: operation.payload as Json,
      })),
    }),
  )) as { data: unknown; error: UpsertResult['error']; status?: number };

  if (result.error?.code === NO_FUNCTION) {
    // The function is there but the server has not caught up with it yet: wait for it.
    if (versioned) {
      return { error: { message: result.error.message, code: NO_FUNCTION }, status: 503 };
    }
    return await upsert(table, operations);
  }

  if (result.error) {
    return { error: result.error, status: result.status };
  }

  const answers = keyedAnswerSchema.safeParse(result.data);
  if (!answers.success) {
    // An answer that cannot be read settles nothing: the rows stay and go again.
    return { error: { message: 'unreadable answer', code: null }, status: 0 };
  }

  return { error: null, status: result.status, answers: answers.data };
}

/**
 * Takes what the server did with each row. Applied and already there leave the queue
 * and note the version; a conflict stays, set aside with what the server holds. A row
 * the answer does not name stays as it was.
 */
export function settle(
  table: SyncTable,
  operations: readonly SyncOperation[],
  result: UpsertResult,
): void {
  if (!result.answers) {
    acknowledge(revisionsOf(table, operations), { sent: operations, stored: result.stored });
    return;
  }

  const byKey = new Map(result.answers.map((answer) => [answer.key, answer]));
  const done: SyncOperation[] = [];
  const turnedDown: (ReturnType<typeof revisionsOf>[number] & {
    server: Record<string, unknown>;
    version: number;
  })[] = [];

  for (const operation of operations) {
    const answer = byKey.get(operation.rowId);
    if (!answer) {
      continue;
    }

    if (answer.status === 'conflict') {
      turnedDown.push({
        ...revisionsOf(table, [operation])[0],
        server: answer.server ?? {},
        version: answer.version,
      });
      continue;
    }

    done.push(operation);

    // Applied is the only proof the version is mine: a duplicate says the value matches,
    // not who wrote it, so it moves nothing and the next edit at worst asks me to choose.
    // Once mine, whatever I edit next on top of it stands there, the edit already waiting
    // included.
    if (answer.status === 'applied' && operation.base !== undefined) {
      recordOwnStep(table, operation.rowId, operation.owner, operation.base, answer.version);
      rebaseWaiting(table, operation.rowId, operation.owner, operation.base, answer.version);
    }
  }

  acknowledge(revisionsOf(table, done), { sent: done });
  markConflicts(turnedDown);
}

function revisionsOf(table: SyncTable, operations: readonly SyncOperation[]) {
  return operations.map((operation) => ({
    table,
    rowId: operation.rowId,
    revision: operation.revision,
    owner: operation.owner,
  }));
}

/** A write that lands while a flush runs is sent by one more round right after it. */
let again = false;

type LandedListener = (tables: readonly SyncTable[]) => void;
const landedListeners = new Set<LandedListener>();

/**
 * Called with the tables whose rows the server just took. A row the server holds leaves
 * the phone's queue, so a screen that laid the queue over a saved read has to read again.
 */
export function onLanded(listener: LandedListener): () => void {
  landedListeners.add(listener);
  return () => {
    landedListeners.delete(listener);
  };
}

export const useSync = create<SyncState>((set, get) => ({
  pending: 0,
  failed: 0,
  flushing: false,
  lastError: null,

  refresh: () => set({ pending: pendingCount(), failed: failedCount() }),

  flush: async (options) => {
    if (get().flushing) {
      again = true;
      return;
    }

    if (options?.retryFailed) {
      clearFailures();
    }

    const queue = ownQueue(readQueue()).filter((operation) => !operation.failed);

    if (queue.length === 0) {
      set({ pending: pendingCount(), failed: failedCount(), lastError: null });
      return;
    }

    set({ flushing: true });
    again = false;
    const landed = new Set<SyncTable>();

    // The flush belongs to the account that started it. Once another signs in, the
    // client speaks with the new credentials, and a refusal of my rows under them says
    // nothing about the rows: the flush stops and the new account starts its own.
    const account = queueOwner();
    const switched = () => queueOwner() !== account;

    try {
      for (const group of groupByTable(queue)) {
        if (switched()) {
          again = true;
          break;
        }

        const whole = await write(group.table, group.operations);

        if (!whole.error) {
          settle(group.table, group.operations, whole);
          landed.add(group.table);
          set({ lastError: null });
          continue;
        }

        if (switched()) {
          again = true;
          break;
        }

        set({ lastError: whole.error.message });

        if (!isPermanent(whole) || group.operations.length === 0) {
          break;
        }

        // One row the table refuses must not take the others down with it, so the
        // batch is sent again a row at a time and only the refused ones are set aside.
        let interrupted = false;

        for (const operation of group.operations) {
          if (switched()) {
            again = true;
            interrupted = true;
            break;
          }

          const one = await write(group.table, [operation]);

          if (!one.error) {
            settle(group.table, [operation], one);
            landed.add(group.table);
            continue;
          }

          if (switched()) {
            again = true;
            interrupted = true;
            break;
          }

          if (!isPermanent(one)) {
            set({ lastError: one.error.message });
            interrupted = true;
            break;
          }

          // A row with no known owner may simply belong to the account that is not
          // signed in: it is left to be tried again, never set aside.
          if (operation.owner === undefined) {
            continue;
          }

          markFailed([
            {
              table: group.table,
              rowId: operation.rowId,
              revision: operation.revision,
              owner: operation.owner,
              message: one.error.message,
              code: one.error.code ?? null,
            },
          ]);
        }

        if (interrupted) {
          break;
        }
      }
    } finally {
      // An account that signed in during the last answer has rows of its own waiting.
      if (switched()) {
        again = true;
      }
      set({ flushing: false, pending: pendingCount(), failed: failedCount() });

      if (landed.size > 0) {
        for (const listener of landedListeners) {
          listener([...landed]);
        }
      }
    }

    if (again) {
      again = false;
      await get().flush();
    }
  },
}));

/** Close enough to the tap to feel immediate, far enough that a burst of sets goes as one. */
const SEND_DELAY_MS = 1500;

/**
 * Flushes shortly after every write, when the connection comes back and when the app
 * returns to the front. A workout finished in flight mode lands the moment the phone
 * sees the network.
 */
export function useFlushOnReconnect(enabled: boolean): void {
  const flush = useSync((state) => state.flush);
  const refresh = useSync((state) => state.refresh);

  useEffect(() => {
    refresh();

    if (!enabled) {
      return;
    }

    void flush();

    let timer: ReturnType<typeof setTimeout> | null = null;

    const stopListening = onEnqueue(() => {
      refresh();

      if (timer) {
        clearTimeout(timer);
      }

      timer = setTimeout(() => {
        timer = null;
        void flush();
      }, SEND_DELAY_MS);
    });

    const network = NetInfo.addEventListener((state) => {
      if (state.isConnected && state.isInternetReachable !== false) {
        void flush();
      }
    });

    const app = AppState.addEventListener('change', (status) => {
      if (status === 'active') {
        void flush();
      }
    });

    return () => {
      stopListening();
      if (timer) {
        clearTimeout(timer);
      }
      network();
      app.remove();
    };
  }, [enabled, flush, refresh]);
}
