import { useQuery } from '@tanstack/react-query';
import { useMemo } from 'react';

import { isWaiting } from '@/lib/is-waiting';
import { addDays, localDateToday } from '@/lib/local-date';
import { queryClient } from '@/lib/query-client';
import { supabase } from '@/lib/supabase';
import { writesSince } from '@/lib/sync-queue';
import { useScheduleWrites } from '@/lib/use-writes';

import {
  historyLineRow,
  historySessionRow,
  historySetRow,
  liveHistory,
  movementHistory,
  type History,
} from './history';

/** How far back it reads. The rows are one per movement of each workout. */
const HISTORY_DAYS = 365;
const HISTORY_ROWS = 1000;

async function fetchHistory(): Promise<History> {
  const readAt = Date.now();
  const { data, error } = await supabase
    .from('session_exercises')
    .select(
      'id, session_id, exercise_id, sessions!inner(id, local_date, started_at, status), set_logs(id, session_exercise_id, set_number, side, reps, seconds, added_load_kg, deleted_at)',
    )
    .in('sessions.status', ['completed', 'partial'])
    .gte('sessions.local_date', addDays(localDateToday(), -HISTORY_DAYS))
    .order('sessions(local_date)', { ascending: false })
    .limit(HISTORY_ROWS);

  if (error) {
    throw error;
  }

  const sessions = new Map(data.map((row) => [row.sessions.id, row.sessions]));

  return {
    sessions: Array.from(sessions.values(), (row) => historySessionRow.parse(row)),
    lines: data.map((row) => historyLineRow.parse(row)),
    sets: data
      .flatMap((row) => row.set_logs)
      .filter((set) => set.deleted_at === null)
      .map((set) => historySetRow.parse(set)),
    readAt,
  };
}

const historyKey = (userId: string | undefined) => ['history', userId] as const;

/** Kept ahead of the workout, so the last time still shows in a gym without signal. */
export function prefetchHistory(userId: string): void {
  void queryClient.prefetchQuery({
    queryKey: historyKey(userId),
    queryFn: fetchHistory,
    staleTime: 60 * 60 * 1000,
  });
}

/** True while no history is on the phone and one may still arrive. */
export function useHistoryWaiting(userId: string | undefined): boolean {
  const query = useQuery({
    queryKey: historyKey(userId),
    enabled: Boolean(userId),
    queryFn: fetchHistory,
  });

  return isWaiting(query);
}

/** What came of a movement each time, a workout finished without signal included. */
export function useMovementHistory(userId: string | undefined, exerciseId: string | undefined) {
  const writes = useScheduleWrites();
  const { data } = useQuery({
    queryKey: historyKey(userId),
    enabled: Boolean(userId),
    queryFn: fetchHistory,
  });

  return useMemo(
    () =>
      data && exerciseId
        ? movementHistory(liveHistory(data, writesSince(data.readAt, writes)), exerciseId)
        : null,
    [data, writes, exerciseId],
  );
}
