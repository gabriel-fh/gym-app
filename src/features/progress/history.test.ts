import type { SyncOperation, SyncTable } from '@/lib/sync-queue';

import { liveHistory, movementHistory, type History } from './history';
import { outingText } from './outing-text';

const set = (
  id: string,
  lineId: string,
  order: number,
  reps: number,
  load: number | null = null,
) => ({
  id,
  lineId,
  order,
  side: null,
  reps,
  seconds: null,
  addedLoadKg: load,
  deleted: false,
});

const history: History = {
  sessions: [
    { id: 's1', date: '2026-12-10', startedAt: '2026-12-10T10:00:00Z', finished: true },
    { id: 's2', date: '2026-12-16', startedAt: '2026-12-16T10:00:00Z', finished: true },
  ],
  lines: [
    { id: 'l1', sessionId: 's1', exerciseId: 'bar' },
    { id: 'l2', sessionId: 's2', exerciseId: 'bar' },
    { id: 'l3', sessionId: 's2', exerciseId: 'dip' },
  ],
  sets: [set('a', 'l1', 1, 3), set('b', 'l2', 2, 1), set('c', 'l2', 1, 2), set('d', 'l3', 1, 9)],
  readAt: 0,
};

const write = (table: SyncTable, payload: Record<string, unknown>): SyncOperation => ({
  table,
  rowId: String(payload.id),
  payload,
  queuedAt: 1,
  revision: 0,
});

const session = (status: string) =>
  write('sessions', {
    id: 's3',
    local_date: '2026-12-20',
    started_at: '2026-12-20T10:00:00Z',
    status,
  });
const line = write('session_exercises', { id: 'l4', session_id: 's3', exercise_id: 'bar' });
const log = write('set_logs', {
  id: 'e',
  session_exercise_id: 'l4',
  set_number: 1,
  side: null,
  reps: 4,
  seconds: null,
  added_load_kg: null,
});

it('reads a movement newest first, its sets in order, and its best set', () => {
  const { best, outings } = movementHistory(history, 'bar');

  expect(outings.map((outing) => [outing.date, outing.values])).toEqual([
    ['2026-12-16', [2, 1]],
    ['2026-12-10', [3]],
  ]);
  expect(best).toMatchObject({ best: 3, unit: 'reps' });
});

it('has nothing to say of a movement never done', () => {
  expect(movementHistory(history, 'row')).toEqual({ best: null, outings: [] });
});

it('counts a workout finished without signal, and not the one still running', () => {
  const done = liveHistory(history, [session('completed'), line, log]);
  expect(movementHistory(done, 'bar').outings[0]).toMatchObject({ sessionId: 's3', values: [4] });

  const running = liveHistory(history, [session('in_progress'), line, log]);
  expect(movementHistory(running, 'bar').outings).toHaveLength(2);
});

it('leaves out a set taken back', () => {
  const undone = write('set_logs', { ...log.payload, deleted_at: '2026-12-20T10:05:00Z' });
  const live = liveHistory(history, [session('completed'), line, undone]);

  expect(movementHistory(live, 'bar').outings).toHaveLength(2);
});

it('writes the sets in a line, with the load when there was one', () => {
  const base = { sessionId: 's', date: '2026-12-16', unit: 'reps' as const, values: [5, 4] };

  expect(outingText({ ...base, loads: [0, 0] })).toBe('5, 4 reps');
  expect(outingText({ ...base, loads: [2.5, 2.5] })).toBe('5, 4 reps com 2,5 kg');
  expect(outingText({ ...base, loads: [5, 2.5] })).toBe('5, 4 reps com até 5 kg');
});
