import { appStorage, writeJson } from './storage';
import { supabase } from './supabase';
import { resetKeyedSupport, useSync } from './sync';
import {
  clearQueue,
  conflicts,
  enqueue,
  failedCount,
  knownVersion,
  readQueue,
  rememberVersions,
  resolveConflict,
  setQueueOwner,
} from './sync-queue';

jest.mock('./supabase', () => ({ supabase: { from: jest.fn(), rpc: jest.fn() } }));
jest.mock('@react-native-community/netinfo', () => ({ addEventListener: jest.fn() }));

const from = supabase.from as unknown as jest.Mock;
const rpc = supabase.rpc as unknown as jest.Mock;

/** Each table answers with its own upsert, so a test can fail one or hold one open. */
function tables(answers: Record<string, () => Promise<{ error: { message: string } | null }>>) {
  from.mockImplementation((table: string) => ({
    upsert: () => (answers[table] ?? (() => Promise.resolve({ error: null })))(),
  }));
}

beforeEach(() => {
  from.mockReset();
  // A server from before versions: the keyed rows go as plain upserts.
  rpc.mockReset();
  rpc.mockResolvedValue({
    data: null,
    error: { message: 'no function', code: 'PGRST202' },
    status: 404,
  });
  resetKeyedSupport();
  setQueueOwner('me');
  clearQueue();
  useSync.setState({ flushing: false, pending: 0, failed: 0, lastError: null });
});

describe('flushing the queue', () => {
  it('a workout finished while it was being sent stays queued as finished', async () => {
    enqueue('sessions', 'a', { id: 'a', status: 'in_progress' });

    tables({
      sessions: async () => {
        // The finish lands in the queue while the in-progress version is in flight.
        enqueue('sessions', 'a', { status: 'completed' });
        return { error: null };
      },
    });

    await useSync.getState().flush();

    const left = readQueue();
    expect(left).toHaveLength(1);
    expect(left[0].payload.status).toBe('completed');

    // The next flush sends the finished version and only then lets it go.
    const sent: unknown[] = [];
    from.mockImplementation(() => ({
      upsert: async (rows: unknown[]) => {
        sent.push(...rows);
        return { error: null };
      },
    }));

    await useSync.getState().flush();

    expect(sent).toEqual([{ id: 'a', status: 'completed' }]);
    expect(readQueue()).toHaveLength(0);
  });

  it('a table the server refuses keeps its rows and says why', async () => {
    enqueue('sessions', 'a', { id: 'a' });
    enqueue('set_logs', 'b', { id: 'b' });

    tables({ set_logs: async () => ({ error: { message: 'violates check constraint' } }) });

    await useSync.getState().flush();

    expect(readQueue().map((entry) => entry.rowId)).toEqual(['b']);
    expect(useSync.getState().lastError).toBe('violates check constraint');
  });

  it('one row the table refuses for good does not hold up the others', async () => {
    enqueue('body_metrics', '2026-11-30', { local_date: '2026-11-30', weight_kg: 7 });
    enqueue('body_metrics', '2026-11-29', { local_date: '2026-11-29', weight_kg: 78 });
    enqueue('issues', 'i', { id: 'i' });

    const sent: unknown[][] = [];
    from.mockImplementation((table: string) => ({
      upsert: async (rows: { weight_kg?: number }[]) => {
        sent.push(rows);
        if (table === 'body_metrics' && rows.some((row) => row.weight_kg === 7)) {
          return { error: { message: 'violates check constraint', code: '23514' }, status: 400 };
        }
        return { error: null, status: 201 };
      },
    }));

    await useSync.getState().flush();

    const left = readQueue();
    expect(left.map((entry) => entry.rowId)).toEqual(['2026-11-30']);
    expect(left[0].failed?.code).toBe('23514');
    expect(useSync.getState().failed).toBe(1);
    // The batch, then each row of it alone, then the next table.
    expect(sent).toHaveLength(4);
  });

  it('a refused row is left alone until I ask, then sent again', async () => {
    enqueue('body_metrics', 'd', { weight_kg: 7 });
    from.mockImplementation(() => ({
      upsert: async () => ({ error: { message: 'check', code: '23514' }, status: 400 }),
    }));
    await useSync.getState().flush();

    const upsert = jest.fn(async () => ({ error: null, status: 201 }));
    from.mockImplementation(() => ({ upsert }));

    await useSync.getState().flush();
    expect(upsert).not.toHaveBeenCalled();

    await useSync.getState().flush({ retryFailed: true });
    expect(upsert).toHaveBeenCalledTimes(1);
    expect(readQueue()).toHaveLength(0);
  });

  it('writing a refused row again puts it back in line', async () => {
    enqueue('body_metrics', 'd', { weight_kg: 7 });
    from.mockImplementation(() => ({
      upsert: async () => ({ error: { message: 'check', code: '23514' }, status: 400 }),
    }));
    await useSync.getState().flush();
    expect(failedCount()).toBe(1);

    enqueue('body_metrics', 'd', { weight_kg: 78 });

    expect(failedCount()).toBe(0);
  });

  it('no network stops the flush without setting anything aside', async () => {
    enqueue('sessions', 'a', { id: 'a' });
    enqueue('set_logs', 'b', { id: 'b' });

    from.mockImplementation(() => ({
      upsert: async () => ({
        error: { message: 'TypeError: Network request failed', code: '' },
        status: 0,
      }),
    }));

    await useSync.getState().flush();

    expect(readQueue()).toHaveLength(2);
    expect(failedCount()).toBe(0);
  });

  it('a write made during a flush is sent by a round right after it', async () => {
    enqueue('sessions', 'a', { id: 'a' });

    const sent: string[] = [];
    from.mockImplementation((table: string) => ({
      upsert: async (rows: { id: string }[]) => {
        sent.push(`${table}:${rows.map((row) => row.id).join(',')}`);
        if (table === 'sessions' && sent.length === 1) {
          enqueue('issues', 'late', { id: 'late' });
          void useSync.getState().flush();
        }
        return { error: null, status: 201 };
      },
    }));

    await useSync.getState().flush();

    expect(sent).toEqual(['sessions:a', 'issues:late']);
    expect(readQueue()).toHaveLength(0);
  });

  it('two accounts weighing on the same day keep a row each', () => {
    setQueueOwner('a');
    enqueue('body_metrics', '2026-11-30', { user_id: 'a', weight_kg: 78 });
    setQueueOwner('b');
    enqueue('body_metrics', '2026-11-30', { user_id: 'b', weight_kg: 64 });

    expect(readQueue().map((entry) => entry.payload.weight_kg)).toEqual([78, 64]);
  });

  it('sends only the writes of the account signed in', async () => {
    setQueueOwner('a');
    enqueue('issues', 'mine', { id: 'mine' });
    setQueueOwner('b');
    enqueue('issues', 'theirs', { id: 'theirs' });

    const sent: string[] = [];
    from.mockImplementation(() => ({
      upsert: async (rows: { id: string }[]) => {
        sent.push(...rows.map((row) => row.id));
        return { error: null, status: 201 };
      },
    }));

    await useSync.getState().flush();

    expect(sent).toEqual(['theirs']);
    expect(useSync.getState().pending).toBe(0);

    setQueueOwner('a');
    await useSync.getState().flush();

    expect(sent).toEqual(['theirs', 'mine']);
    expect(readQueue()).toHaveLength(0);
  });

  it('keeps a write from before owners with the account its row names', () => {
    writeJson(appStorage, 'sync.queue', [
      {
        table: 'body_metrics',
        rowId: '2026-11-30',
        payload: { user_id: 'a', weight_kg: 78 },
        queuedAt: 1,
        revision: 1,
      },
    ]);

    setQueueOwner('b');
    enqueue('body_metrics', '2026-11-30', { user_id: 'b', weight_kg: 64 });

    const queue = readQueue();
    expect(queue.map((entry) => [entry.owner, entry.payload.weight_kg])).toEqual([
      ['a', 78],
      ['b', 64],
    ]);
    expect(useSync.getState().refresh()).toBeUndefined();
    expect(useSync.getState().pending).toBe(1);
  });

  it('stops a flush when another account signs in and marks nothing', async () => {
    setQueueOwner('a');
    enqueue('sessions', 's1', { id: 's1', user_id: 'a' });
    enqueue('set_logs', 'x1', { id: 'x1' });

    const sent: string[] = [];
    from.mockImplementation((table: string) => ({
      upsert: async (rows: { id: string }[]) => {
        sent.push(...rows.map((row) => row.id));
        if (table === 'sessions') {
          // B signs in while A's first group is on the wire.
          setQueueOwner('b');
          return { error: { message: 'rls', code: '42501' }, status: 403 };
        }
        return { error: null, status: 201 };
      },
    }));

    await useSync.getState().flush();

    expect(sent).toEqual(['s1']);
    expect(readQueue().filter((entry) => entry.failed)).toHaveLength(0);
    expect(readQueue()).toHaveLength(2);
  });

  it('gives old exercise and set rows the owner of their session', () => {
    writeJson(appStorage, 'sync.queue', [
      {
        table: 'sessions',
        rowId: 's',
        payload: { id: 's', user_id: 'a' },
        queuedAt: 1,
        revision: 1,
      },
      {
        table: 'session_exercises',
        rowId: 'e',
        payload: { id: 'e', session_id: 's' },
        queuedAt: 1,
        revision: 1,
      },
      {
        table: 'set_logs',
        rowId: 'x',
        payload: { id: 'x', session_exercise_id: 'e' },
        queuedAt: 1,
        revision: 1,
      },
      {
        table: 'set_logs',
        rowId: 'orphan',
        payload: { id: 'orphan', session_exercise_id: 'gone' },
        queuedAt: 1,
        revision: 1,
      },
    ]);

    setQueueOwner('b');

    expect(readQueue().map((entry) => [entry.rowId, entry.owner])).toEqual([
      ['s', 'a'],
      ['e', 'a'],
      ['x', 'a'],
      ['orphan', undefined],
    ]);
  });

  it('never sets aside a refused row whose owner is unknown', async () => {
    writeJson(appStorage, 'sync.queue', [
      {
        table: 'set_logs',
        rowId: 'orphan',
        payload: { id: 'orphan', session_exercise_id: 'gone' },
        queuedAt: 1,
        revision: 1,
      },
    ]);
    setQueueOwner('b');
    from.mockImplementation(() => ({
      upsert: async () => ({ error: { message: 'rls', code: '42501' }, status: 403 }),
    }));

    await useSync.getState().flush();

    expect(readQueue()).toHaveLength(1);
    expect(readQueue()[0]?.failed).toBeUndefined();
  });

  it('runs the new account right after a switch on the last answer', async () => {
    setQueueOwner('a');
    enqueue('issues', 'mine', { id: 'mine', user_id: 'a' });

    const sent: string[] = [];
    let switchOnce = true;
    from.mockImplementation(() => ({
      upsert: async (rows: { id: string }[]) => {
        sent.push(...rows.map((row) => row.id));
        if (switchOnce) {
          switchOnce = false;
          setQueueOwner('b');
          enqueue('issues', 'theirs', { id: 'theirs', user_id: 'b' });
        }
        return { error: null, status: 201 };
      },
    }));

    await useSync.getState().flush();

    expect(sent).toEqual(['mine', 'theirs']);
    expect(readQueue()).toHaveLength(0);
  });
});

describe('the rows kept by key and by version', () => {
  type Row = { key: string; base: number | null; force: boolean; values: Record<string, unknown> };

  /** A server with `sync_keyed`, answering each row with what `answer` decides. */
  function keyed(answer: (row: Row) => Record<string, unknown>) {
    const sent: Row[][] = [];
    rpc.mockImplementation(async (_name: string, args: { p_rows: Row[] }) => {
      sent.push(args.p_rows);
      return { data: args.p_rows.map((row) => ({ key: row.key, ...answer(row) })), error: null };
    });
    return sent;
  }

  beforeEach(() => {
    appStorage.remove('sync.versions');
    from.mockImplementation(() => ({ upsert: async () => ({ error: null }) }));
  });

  it('says which version an edit was made on, and none when the phone saw no row', async () => {
    rememberVersions('body_metrics', [{ rowId: '2026-12-01', version: 3 }]);
    enqueue('body_metrics', '2026-12-01', { local_date: '2026-12-01', weight_kg: 80 });
    enqueue('body_metrics', '2026-12-02', { local_date: '2026-12-02', weight_kg: 81 });

    const sent = keyed(() => ({ status: 'applied', version: 4 }));
    await useSync.getState().flush();

    expect(sent[0].map((row) => [row.key, row.base, row.force])).toEqual([
      ['2026-12-01', 3, false],
      ['2026-12-02', null, false],
    ]);
    expect(readQueue()).toHaveLength(0);
    // The next edit stands on the version the server just gave.
    expect(knownVersion('body_metrics', '2026-12-01')).toBe(4);
  });

  it('keeps the version of the first edit when the row is edited again before it goes', () => {
    rememberVersions('habit_logs', [{ rowId: 'h:2026-12-01', version: 2 }]);
    enqueue('habit_logs', 'h:2026-12-01', { count: 1 });
    rememberVersions('habit_logs', [{ rowId: 'h:2026-12-01', version: 5 }]);
    enqueue('habit_logs', 'h:2026-12-01', { count: 2 });

    expect(readQueue()[0]).toMatchObject({ base: 2, payload: { count: 2 } });
  });

  it('lets a row already on the server go, as a retry after a lost answer is', async () => {
    enqueue('body_metrics', '2026-12-01', { weight_kg: 80 });
    keyed(() => ({ status: 'duplicate', version: 7 }));

    await useSync.getState().flush();

    expect(readQueue()).toHaveLength(0);
    expect(knownVersion('body_metrics', '2026-12-01')).toBe(7);
  });

  it('sets a conflict aside with what the server holds, and sends the rest', async () => {
    enqueue('body_metrics', '2026-12-01', { weight_kg: 80 });
    enqueue('body_metrics', '2026-12-02', { weight_kg: 81 });
    enqueue('issues', 'i', { id: 'i' });

    keyed((row) =>
      row.key === '2026-12-01'
        ? { status: 'conflict', version: 2, server: { weight_kg: 79.5 } }
        : { status: 'applied', version: 1 },
    );

    await useSync.getState().flush();

    const left = readQueue();
    expect(left).toHaveLength(1);
    expect(left[0]).toMatchObject({
      rowId: '2026-12-01',
      failed: { code: 'conflict' },
      conflict: { version: 2, server: { weight_kg: 79.5 } },
    });
    expect(conflicts()).toHaveLength(1);
    expect(failedCount()).toBe(1);

    // Trying again does not resend it: it would only be turned down again.
    rpc.mockClear();
    keyed(() => ({ status: 'applied', version: 3 }));
    await useSync.getState().flush({ retryFailed: true });
    expect(rpc).not.toHaveBeenCalled();
    expect(conflicts()).toHaveLength(1);
  });

  it('keeping mine sends it again on the version the server holds now', async () => {
    enqueue('body_metrics', '2026-12-01', { weight_kg: 80 });
    keyed(() => ({ status: 'conflict', version: 2, server: { weight_kg: 79.5 } }));
    await useSync.getState().flush();

    resolveConflict(conflicts()[0], 'mine');
    const sent = keyed(() => ({ status: 'applied', version: 3 }));
    await useSync.getState().flush();

    expect(sent[0][0]).toMatchObject({ key: '2026-12-01', base: 2, values: { weight_kg: 80 } });
    expect(readQueue()).toHaveLength(0);
  });

  it('keeping the server drops my edit and notes its version', async () => {
    enqueue('body_metrics', '2026-12-01', { weight_kg: 80 });
    keyed(() => ({ status: 'conflict', version: 2, server: { weight_kg: 79.5 } }));
    await useSync.getState().flush();

    resolveConflict(conflicts()[0], 'server');

    expect(readQueue()).toHaveLength(0);
    expect(knownVersion('body_metrics', '2026-12-01')).toBe(2);
  });

  it('forces a write queued before versions existed, the way it always went', async () => {
    writeJson(appStorage, 'sync.queue', [
      {
        table: 'body_metrics',
        rowId: '2026-11-20',
        payload: { weight_kg: 80 },
        queuedAt: 1,
        revision: 1,
        owner: 'me',
      },
    ]);

    const sent = keyed(() => ({ status: 'applied', version: 2 }));
    await useSync.getState().flush();

    expect(sent[0][0]).toMatchObject({ base: null, force: true });
  });

  it('goes back to plain upserts once the server says it has no versions', async () => {
    enqueue('body_metrics', '2026-12-01', { weight_kg: 80 });
    const upserted: unknown[] = [];
    from.mockImplementation(() => ({
      upsert: async (rows: unknown[]) => {
        upserted.push(...rows);
        return { error: null };
      },
    }));

    await useSync.getState().flush();
    enqueue('body_metrics', '2026-12-02', { weight_kg: 81 });
    await useSync.getState().flush();

    expect(rpc).toHaveBeenCalledTimes(1);
    expect(upserted).toHaveLength(2);
    expect(readQueue()).toHaveLength(0);
  });

  it('leaves a row the answer does not name, to go again', async () => {
    enqueue('body_metrics', '2026-12-01', { weight_kg: 80 });
    rpc.mockResolvedValue({ data: [], error: null });

    await useSync.getState().flush();

    expect(readQueue()).toHaveLength(1);
    expect(readQueue()[0].failed).toBeUndefined();
  });
});
