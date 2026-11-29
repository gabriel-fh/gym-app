/**
 * Drains the queue into Supabase. Every operation is an upsert keyed by the id the
 * device generated, so a flush that fails halfway and runs again changes nothing.
 */
import NetInfo from '@react-native-community/netinfo';
import { useEffect } from 'react';
import { AppState } from 'react-native';
import { create } from 'zustand';

import { supabase } from './supabase';
import { acknowledge, groupByTable, pendingCount, readQueue, type SyncTable } from './sync-queue';

type SyncState = {
  pending: number;
  flushing: boolean;
  /** The last failure, kept so the interface can say what is holding the queue. */
  lastError: string | null;
  refresh: () => void;
  flush: () => Promise<void>;
};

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

export const useSync = create<SyncState>((set, get) => ({
  pending: 0,
  flushing: false,
  lastError: null,

  refresh: () => set({ pending: pendingCount() }),

  flush: async () => {
    if (get().flushing) {
      return;
    }

    const queue = readQueue();

    if (queue.length === 0) {
      set({ pending: 0, lastError: null });
      return;
    }

    set({ flushing: true });

    try {
      for (const group of groupByTable(queue)) {
        const rows = group.operations.map((operation) => operation.payload);

        const { error } = await supabase
          .from(group.table)
          .upsert(rows as never, { onConflict: CONFLICT_TARGET[group.table] });

        if (error) {
          set({ lastError: error.message });
          break;
        }

        acknowledge(
          group.operations.map((operation) => ({
            table: group.table,
            rowId: operation.rowId,
            revision: operation.revision,
          })),
        );
        set({ lastError: null });
      }
    } finally {
      set({ flushing: false, pending: pendingCount() });
    }
  },
}));

/**
 * Flushes when the connection comes back and when the app returns to the front. A
 * workout finished in flight mode lands the moment the phone sees the network.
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
      network();
      app.remove();
    };
  }, [enabled, flush, refresh]);
}
