import { appStorage } from './storage';
import {
  acknowledge,
  clearQueue,
  enqueue,
  groupByTable,
  landedSince,
  merge,
  readQueue,
  type SyncOperation,
  writesOf,
} from './sync-queue';

function operation(
  table: SyncOperation['table'],
  rowId: string,
  payload: Record<string, unknown>,
  queuedAt = 1,
  revision = 1,
): SyncOperation {
  return { table, rowId, payload, queuedAt, revision };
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

  it('sends parents first, whatever table was queued first', () => {
    const queue = [
      operation('set_logs', 'mark', { deleted_at: 't' }),
      operation('sessions', 's', {}),
      operation('session_exercises', 'e', {}),
      operation('set_logs', 'new', {}),
    ];

    const groups = groupByTable(queue);

    expect(groups.map((group) => group.table)).toEqual([
      'sessions',
      'session_exercises',
      'set_logs',
    ]);
    expect(groups[2].operations.map((entry) => entry.rowId)).toEqual(['mark', 'new']);
  });

  it('a deletion mark survives a later write of the same row', () => {
    const marked = merge(
      [operation('set_logs', 'a', { reps: 5, deleted_at: 't' })],
      operation('set_logs', 'a', { reps: 6 }),
    );
    const cleared = merge(marked, operation('set_logs', 'a', { deleted_at: null }));

    expect(cleared[0].payload).toEqual({ reps: 6, deleted_at: 't' });
  });

  it('a replacement gets a newer revision than the one it replaces', () => {
    const queue = merge([], operation('sessions', 'a', { status: 'in_progress' }, 1, 1));

    const next = merge(queue, operation('sessions', 'a', { status: 'completed' }, 2, 1));

    expect(next[0].revision).toBe(2);
  });
});

describe('acknowledging a flush', () => {
  beforeEach(() => clearQueue());

  it('drops the revision the server accepted', () => {
    enqueue('sessions', 'a', { status: 'in_progress' });
    const [sent] = readQueue();

    acknowledge([{ table: 'sessions', rowId: 'a', revision: sent.revision }]);

    expect(readQueue()).toHaveLength(0);
  });

  it('keeps an edit made while the older version was in flight', () => {
    enqueue('sessions', 'a', { status: 'in_progress' });
    const [sent] = readQueue();

    // The workout is finished while the in-progress version is still being sent.
    enqueue('sessions', 'a', { status: 'completed' });
    acknowledge([{ table: 'sessions', rowId: 'a', revision: sent.revision }]);

    const left = readQueue();
    expect(left).toHaveLength(1);
    expect(left[0].payload.status).toBe('completed');
  });
});

describe('the cost of a write', () => {
  const tick = (item: string, checked: boolean) => {
    enqueue('shopping_logs', item, { shopping_item_id: item, checked });
    const [sent] = readQueue();
    acknowledge([{ table: 'shopping_logs', rowId: item, revision: sent.revision }]);
  };

  beforeEach(() => {
    clearQueue();
    appStorage.remove('sync.landed');
  });

  it('keeps one landed copy of a row ticked many times, the last', () => {
    const before = Date.now() - 1;
    tick('rice', true);
    tick('beans', true);
    tick('rice', false);

    expect(landedSince(before).map((entry) => [entry.rowId, entry.payload.checked])).toEqual([
      ['beans', true],
      ['rice', false],
    ]);
  });

  it('keeps an earlier write that says more than the later one', () => {
    const before = Date.now() - 1;
    for (const payload of [{ status: 'completed', effort: 7 }, { deleted_at: 'x' }]) {
      enqueue('sessions', 'a', payload);
      const [sent] = readQueue();
      acknowledge([{ table: 'sessions', rowId: 'a', revision: sent.revision }]);
    }

    expect(landedSince(before)).toHaveLength(2);
  });

  it('does not parse the queue again until its text changes', () => {
    enqueue('sessions', 'a', { status: 'in_progress' });
    const first = readQueue();
    expect(readQueue()).toBe(first);

    appStorage.remove('sync.queue');
    expect(readQueue()).toEqual([]);
  });

  it('wakes only who reads the table written', () => {
    const schedule = writesOf(['sessions', 'day_changes']);
    const menu = writesOf(['shopping_logs']);
    enqueue('sessions', 'a', { status: 'completed' });
    const [scheduleBefore, menuBefore] = [schedule(), menu()];

    enqueue('shopping_logs', 'rice', { checked: true });

    expect(schedule()).toBe(scheduleBefore);
    expect(menu()).not.toBe(menuBefore);
    expect(menu().queue).toHaveLength(1);
  });
});

describe('what landed after a read', () => {
  beforeEach(() => {
    clearQueue();
    appStorage.remove('sync.landed');
  });

  it('keeps an accepted skip for a read that began before it landed', () => {
    const before = Date.now() - 1;
    enqueue('day_changes', 'u:p:2026-12-04', { kind: 'skipped', local_date: '2026-12-04' });
    const [sent] = readQueue();

    acknowledge([{ table: 'day_changes', rowId: sent.rowId, revision: sent.revision }]);

    expect(readQueue()).toHaveLength(0);
    expect(landedSince(before).map((entry) => entry.rowId)).toEqual(['u:p:2026-12-04']);
    expect(landedSince(Date.now() + 1)).toHaveLength(0);
  });

  it('does not keep a write the server kept its own row over', () => {
    const before = Date.now() - 1;
    enqueue('day_changes', 'u:p:2026-12-04', { kind: 'skipped', cancelled_at: 'x' });
    const sent = readQueue();

    acknowledge(
      sent.map((entry) => ({ table: entry.table, rowId: entry.rowId, revision: entry.revision })),
      { sent, stored: new Map() },
    );

    expect(readQueue()).toHaveLength(0);
    expect(landedSince(before)).toHaveLength(0);
  });

  it('keeps what the server stored instead of what was sent', () => {
    const before = Date.now() - 1;
    enqueue('sessions', 's1', { status: 'completed', occurrence_date: '2026-12-04' });
    const sent = readQueue();

    acknowledge(
      sent.map((entry) => ({ table: entry.table, rowId: entry.rowId, revision: entry.revision })),
      { sent, stored: new Map([['s1', { occurrence_date: null }]]) },
    );

    expect(landedSince(before)[0].payload.occurrence_date).toBeNull();
  });

  it('keeps the revision that landed even when a newer one waits in the queue', () => {
    const before = Date.now() - 1;
    enqueue('day_changes', 'u:p:2026-12-04', { kind: 'skipped', cancelled_at: null });
    const sent = readQueue();
    // Taken back while the skip was on its way.
    enqueue('day_changes', 'u:p:2026-12-04', { kind: 'skipped', cancelled_at: 'x' });

    acknowledge(
      sent.map((entry) => ({ table: entry.table, rowId: entry.rowId, revision: entry.revision })),
      { sent },
    );

    expect(readQueue()[0].payload.cancelled_at).toBe('x');
    expect(landedSince(before).map((entry) => entry.payload.cancelled_at)).toEqual([null]);
  });

  it('does not keep tables the schedule does not read', () => {
    const before = Date.now() - 1;
    enqueue('set_logs', 'a', { reps: 2 });
    const [sent] = readQueue();

    acknowledge([{ table: 'set_logs', rowId: 'a', revision: sent.revision }]);

    expect(landedSince(before)).toHaveLength(0);
  });
});

describe('reading the queue back', () => {
  beforeEach(() => clearQueue());

  it('an operation written before revisions existed still reads', () => {
    appStorage.set(
      'sync.queue',
      JSON.stringify([{ table: 'sessions', rowId: 'a', payload: { id: 'a' }, queuedAt: 1 }]),
    );

    expect(readQueue()).toEqual([
      { table: 'sessions', rowId: 'a', payload: { id: 'a' }, queuedAt: 1, revision: 0 },
    ]);
  });

  it('one entry that no longer fits drops itself, not the rest of the queue', () => {
    appStorage.set(
      'sync.queue',
      JSON.stringify([
        { table: 'sessions', rowId: 'a', payload: { id: 'a' }, queuedAt: 1, revision: 1 },
        { table: 'not_a_table', rowId: 'b', payload: {}, queuedAt: 2, revision: 1 },
      ]),
    );

    expect(readQueue().map((entry) => entry.rowId)).toEqual(['a']);
  });
});
