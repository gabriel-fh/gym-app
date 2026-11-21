import { groupByTable, merge, type SyncOperation } from './sync-queue';

function operation(
  table: SyncOperation['table'],
  rowId: string,
  payload: Record<string, unknown>,
  queuedAt = 1,
): SyncOperation {
  return { table, rowId, payload, queuedAt };
}

describe('sync queue', () => {
  it('keeps operations in the order they were made', () => {
    const queue = [operation('sessions', 'a', { status: 'in_progress' })];

    const next = merge(queue, operation('set_logs', 'b', { reps: 2 }, 2));

    expect(next.map((entry) => entry.rowId)).toEqual(['a', 'b']);
  });

  it('writing the same row again replaces it instead of queueing twice', () => {
    const queue = merge([], operation('set_logs', 'a', { reps: 2 }, 1));

    const next = merge(queue, operation('set_logs', 'a', { reps: 3 }, 5));

    expect(next).toHaveLength(1);
    expect(next[0].payload.reps).toBe(3);
  });

  it('a replacement merges fields instead of dropping the ones it does not mention', () => {
    const queue = merge([], operation('sessions', 'a', { id: 'a', local_date: '2026-11-23' }));

    const next = merge(queue, operation('sessions', 'a', { status: 'completed' }, 9));

    expect(next[0].payload).toEqual({
      id: 'a',
      local_date: '2026-11-23',
      status: 'completed',
    });
  });

  it('a replacement keeps the place the row already had', () => {
    const queue = [
      operation('sessions', 'a', { status: 'in_progress' }, 1),
      operation('set_logs', 'b', { reps: 2 }, 2),
    ];

    const next = merge(queue, operation('sessions', 'a', { status: 'completed' }, 3));

    expect(next.map((entry) => entry.rowId)).toEqual(['a', 'b']);
    expect(next[0].queuedAt).toBe(1);
  });

  it('the same row id in two tables is two different rows', () => {
    const queue = merge([], operation('sessions', 'shared', { a: 1 }));

    const next = merge(queue, operation('set_logs', 'shared', { b: 2 }));

    expect(next).toHaveLength(2);
  });

  it('groups by table for one upsert per table', () => {
    const queue = [
      operation('sessions', 'a', {}),
      operation('set_logs', 'b', {}),
      operation('set_logs', 'c', {}),
    ];

    const groups = groupByTable(queue);

    expect(groups).toHaveLength(2);
    expect(groups[0].table).toBe('sessions');
    expect(groups[1].operations.map((entry) => entry.rowId)).toEqual(['b', 'c']);
  });
});
