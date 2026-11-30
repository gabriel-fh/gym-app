/**
 * Drains the queue into Supabase. Every operation is an upsert keyed by the id the
 * device generated, so a flush that fails halfway and runs again changes nothing.
 */
import NetInfo from '@react-native-community/netinfo';
import { useEffect } from 'react';
import { AppState } from 'react-native';
import { create } from 'zustand';

import { supabase } from './supabase';
import {
  acknowledge,
  clearFailures,
  failedCount,
  groupByTable,
  markFailed,
  onEnqueue,
  ownQueue,
  pendingCount,
  queueOwner,
  readQueue,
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

type UpsertResult = { error: { message: string; code?: string | null } | null; status?: number };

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
  day_changes: 'id',
  profiles: 'id',
};

function upsert(table: SyncTable, operations: readonly SyncOperation[]): Promise<UpsertResult> {
  return Promise.resolve(
    supabase.from(table).upsert(operations.map((operation) => operation.payload) as never, {
      onConflict: CONFLICT_TARGET[table],
    }),
  ) as Promise<UpsertResult>;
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

        const whole = await upsert(group.table, group.operations);

        if (!whole.error) {
          acknowledge(revisionsOf(group.table, group.operations));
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

          const one = await upsert(group.table, [operation]);

          if (!one.error) {
            acknowledge(revisionsOf(group.table, [operation]));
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
