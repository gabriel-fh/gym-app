import { z } from 'zod';

import type { LocalDate } from '@/lib/local-date';
import type { SyncOperation, SyncTable } from '@/lib/sync-queue';
import { strings } from '@/strings';

import { recordsOf, type Record_ } from './model';

/** The same shape for a row of the server and for one still in the phone's queue. */
export const historySessionRow = z
  .object({
    id: z.string(),
    local_date: z.string(),
    started_at: z.string(),
    status: z.string(),
  })
  .transform((row) => ({
    id: row.id,
    date: row.local_date,
    startedAt: row.started_at,
    finished: row.status === 'completed' || row.status === 'partial',
  }));

export const historyLineRow = z
  .object({ id: z.string(), session_id: z.string(), exercise_id: z.string() })
  .transform((row) => ({ id: row.id, sessionId: row.session_id, exerciseId: row.exercise_id }));

export const historySetRow = z
  .object({
    id: z.string(),
    session_exercise_id: z.string(),
    set_number: z.number(),
    side: z.string().nullable(),
    reps: z.number().nullable(),
    seconds: z.number().nullable(),
    added_load_kg: z.coerce.number().nullable(),
    deleted_at: z.string().nullish(),
  })
  .transform((row) => ({
    id: row.id,
    lineId: row.session_exercise_id,
    order: row.set_number,
    side: row.side,
    reps: row.reps,
    seconds: row.seconds,
    addedLoadKg: row.added_load_kg,
    deleted: Boolean(row.deleted_at),
  }));

/** What was lifted, flat: each finished session, its movements and their sets. */
export type History = {
  sessions: z.infer<typeof historySessionRow>[];
  lines: z.infer<typeof historyLineRow>[];
  sets: z.infer<typeof historySetRow>[];
  /** When the read began, in milliseconds. Writes that landed later are not in it. */
  readAt: number;
};

function lay<T extends { id: string }>(
  saved: readonly T[],
  writes: readonly SyncOperation[],
  table: SyncTable,
  schema: z.ZodType<T>,
): T[] {
  const all = new Map(saved.map((row) => [row.id, row]));

  for (const write of writes) {
    const parsed = write.table === table ? schema.safeParse(write.payload) : null;
    if (parsed?.success) {
      all.set(parsed.data.id, parsed.data);
    }
  }

  return Array.from(all.values());
}

/** The history with the workouts this phone wrote and the read does not hold yet. */
export function liveHistory(history: History, writes: readonly SyncOperation[]): History {
  return {
    ...history,
    sessions: lay(history.sessions, writes, 'sessions', historySessionRow),
    lines: lay(history.lines, writes, 'session_exercises', historyLineRow),
    sets: lay(history.sets, writes, 'set_logs', historySetRow),
  };
}

/** A movement on one finished workout. */
export type Outing = {
  sessionId: string;
  date: LocalDate;
  unit: Record_['unit'];
  values: number[];
  /** The loads its sets carried, zero for none. */
  loads: number[];
};

/** A movement workout by workout, newest first, and the best set among them. */
export function movementHistory(
  history: History,
  exerciseId: string,
): { best: Record_ | null; outings: Outing[] } {
  const sessions = new Map(
    history.sessions.filter((row) => row.finished).map((row) => [row.id, row]),
  );
  const found = history.lines
    .flatMap((line) => {
      const session = line.exerciseId === exerciseId ? sessions.get(line.sessionId) : undefined;
      const sets = history.sets
        .filter((set) => set.lineId === line.id && !set.deleted)
        .filter((set) => (set.reps ?? set.seconds ?? set.addedLoadKg) !== null)
        .sort((a, b) => a.order - b.order || (a.side ?? '').localeCompare(b.side ?? ''));

      return session && sets.length > 0 ? [{ session, sets }] : [];
    })
    .sort(
      (a, b) =>
        b.session.date.localeCompare(a.session.date) ||
        b.session.startedAt.localeCompare(a.session.startedAt),
    );

  return {
    best:
      recordsOf(
        found.flatMap(({ session, sets }) =>
          sets.map((set) => ({ ...set, exerciseId, name: '', at: session.date })),
        ),
      )[0] ?? null,
    outings: found.map(({ session, sets }) => ({
      sessionId: session.id,
      date: session.date,
      unit: sets[0].reps !== null ? 'reps' : sets[0].seconds !== null ? 'seconds' : 'kg',
      values: sets.map((set) => set.reps ?? set.seconds ?? set.addedLoadKg ?? 0),
      loads: sets.map((set) => set.addedLoadKg ?? 0),
    })),
  };
}

export const RECORD_UNIT: Record<Record_['unit'], string> = {
  reps: strings.assessment.unitReps,
  seconds: strings.assessment.unitSeconds,
  kg: strings.assessment.unitKg,
};
