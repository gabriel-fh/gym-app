import { appStorage, writeJson } from './storage';
import { supabase } from './supabase';
import { resetKeyedSupport, useSync } from './sync';
import {
  clearQueue,
  conflicts,
  enqueue,
  failedCount,
  readQueue,
  resolveConflict,
  setQueueOwner,
  standingOn,
} from './sync-queue';

jest.mock('./supabase', () => ({ supabase: { from: jest.fn(), rpc: jest.fn() } }));
jest.mock('@react-native-community/netinfo', () => ({ addEventListener: jest.fn() }));

const from = supabase.from as unknown as jest.Mock;
const rpc = supabase.rpc as unknown as jest.Mock;

type Row = { key: string; base: number | null; force: boolean; values: Record<string, unknown> };

/** A server with `sync_keyed`, answering each row with what `answer` decides. */
function keyed(answer: (row: Row, call: number) => Record<string, unknown>) {
  const sent: Row[][] = [];
  rpc.mockImplementation(async (_name: string, args: { p_rows: Row[] }) => {
    sent.push(args.p_rows);
    return {
      data: args.p_rows.map((row) => ({ key: row.key, ...answer(row, sent.length) })),
      error: null,
    };
  });
  return sent;
}

beforeEach(() => {
  from.mockReset();
  rpc.mockReset();
  resetKeyedSupport();
  setQueueOwner('me');
  clearQueue();
  appStorage.remove('sync.steps');
  useSync.setState({ flushing: false, pending: 0, failed: 0, lastError: null });
  from.mockImplementation(() => ({ upsert: async () => ({ error: null }) }));
});

describe('the rows kept by key and by version', () => {
  it('sends the version of the value the edit was made on, and none when there was no row', async () => {
    enqueue('body_metrics', '2026-12-01', { weight_kg: 80 }, 3);
    enqueue('body_metrics', '2026-12-02', { weight_kg: 81 }, null);

    const sent = keyed(() => ({ status: 'applied', version: 4 }));
    await useSync.getState().flush();

    expect(sent[0].map((row) => [row.key, row.base, row.force])).toEqual([
      ['2026-12-01', 3, false],
      ['2026-12-02', null, false],
    ]);
    expect(readQueue()).toHaveLength(0);
  });

  it('keeps the base on the value the screen showed, whatever was read since', async () => {
    // The sheet opened on version 1; a read since brought the other phone's 2.
    enqueue('body_metrics', '2026-12-01', { weight_kg: 80 }, 1);
    const sent = keyed(() => ({ status: 'conflict', version: 2, server: { weight_kg: 79 } }));

    await useSync.getState().flush();

    expect(sent[0][0].base).toBe(1);
    expect(conflicts()).toHaveLength(1);
  });

  it('stands an edit right after mine on the version mine made', async () => {
    enqueue('body_metrics', '2026-12-01', { weight_kg: 80 }, 1);
    keyed(() => ({ status: 'applied', version: 2 }));
    await useSync.getState().flush();

    // The screen has not read the row again and still holds version 1.
    enqueue('body_metrics', '2026-12-01', { weight_kg: 81 }, 1);
    const sent = keyed(() => ({ status: 'applied', version: 3 }));
    await useSync.getState().flush();

    expect(sent[0][0].base).toBe(2);
    expect(standingOn('body_metrics', '2026-12-01', 'me', 1)).toBe(3);
  });

  it('moves an edit made while the one before is on the way onto the version it made', async () => {
    enqueue('habit_logs', 'h:2026-12-01', { count: 1 }, 1);

    const sent = keyed((_row, call) => {
      if (call === 1) {
        enqueue('habit_logs', 'h:2026-12-01', { count: 2 }, 1);
      }
      return { status: 'applied', version: call + 1 };
    });

    await useSync.getState().flush();
    // The app sends the second edit on its own shortly after; here it is asked for.
    await useSync.getState().flush();

    expect(sent.map((rows) => [rows[0].base, rows[0].values.count])).toEqual([
      [1, 1],
      [2, 2],
    ]);
    expect(readQueue()).toHaveLength(0);
    expect(conflicts()).toHaveLength(0);
  });

  it('keeps the version of the first edit when the row is edited again before it goes', () => {
    enqueue('habit_logs', 'h:2026-12-01', { count: 1 }, 2);
    enqueue('habit_logs', 'h:2026-12-01', { count: 2 }, 5);

    expect(readQueue()[0]).toMatchObject({ base: 2, payload: { count: 2 } });
  });

  it('lets a row already on the server go, as a retry after a lost answer is', async () => {
    enqueue('body_metrics', '2026-12-01', { weight_kg: 80 }, null);
    keyed(() => ({ status: 'duplicate', version: 7 }));

    await useSync.getState().flush();

    expect(readQueue()).toHaveLength(0);
    // The same value says nothing of who wrote it: the version is not taken as mine.
    expect(standingOn('body_metrics', '2026-12-01', 'me', null)).toBeNull();
  });

  it('does not move a waiting edit onto a version that only matched by value', async () => {
    enqueue('habit_logs', 'h:2026-12-01', { count: 2 }, 1);

    const sent = keyed((_row, call) => {
      if (call === 1) {
        // The other phone wrote 2 at version 2; mine changes to 3 meanwhile.
        enqueue('habit_logs', 'h:2026-12-01', { count: 3 }, 1);
        return { status: 'duplicate', version: 2 };
      }
      return { status: 'conflict', version: 2, server: { count: 2 } };
    });

    await useSync.getState().flush();
    await useSync.getState().flush();

    expect(sent[1][0]).toMatchObject({ base: 1, values: { count: 3 } });
    expect(conflicts()).toHaveLength(1);
  });

  it('holds an edit made on a read version when the server says it has no function', async () => {
    rpc.mockResolvedValue({
      data: null,
      error: { message: 'no function', code: 'PGRST202' },
      status: 404,
    });
    const upserted: unknown[] = [];
    from.mockImplementation(() => ({
      upsert: async (rows: unknown[]) => {
        upserted.push(...rows);
        return { error: null };
      },
    }));

    enqueue('body_metrics', '2026-12-01', { weight_kg: 80 }, 4);
    await useSync.getState().flush();
    await useSync.getState().flush();

    expect(upserted).toHaveLength(0);
    expect(readQueue()).toHaveLength(1);
    expect(readQueue()[0].failed).toBeUndefined();
    expect(rpc).toHaveBeenCalledTimes(2);
  });

  it('never carries a version of another account', async () => {
    enqueue('body_metrics', '2026-12-01', { weight_kg: 80 }, null);
    keyed(() => ({ status: 'applied', version: 5 }));
    await useSync.getState().flush();

    expect(standingOn('body_metrics', '2026-12-01', 'other', null)).toBeNull();
  });

  it('sets a conflict aside with what the server holds, and sends the rest', async () => {
    enqueue('body_metrics', '2026-12-01', { weight_kg: 80 }, 1);
    enqueue('body_metrics', '2026-12-02', { weight_kg: 81 }, null);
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
    expect(failedCount()).toBe(1);

    // Trying again does not resend it: it would only be turned down again.
    rpc.mockClear();
    keyed(() => ({ status: 'applied', version: 3 }));
    await useSync.getState().flush({ retryFailed: true });
    expect(rpc).not.toHaveBeenCalled();
    expect(conflicts()).toHaveLength(1);
  });

  it('keeping mine sends it again on the version the server holds now', async () => {
    enqueue('body_metrics', '2026-12-01', { weight_kg: 80 }, 1);
    keyed(() => ({ status: 'conflict', version: 2, server: { weight_kg: 79.5 } }));
    await useSync.getState().flush();

    resolveConflict(conflicts()[0], 'mine');
    const sent = keyed(() => ({ status: 'applied', version: 3 }));
    await useSync.getState().flush();

    expect(sent[0][0]).toMatchObject({ key: '2026-12-01', base: 2, values: { weight_kg: 80 } });
    expect(readQueue()).toHaveLength(0);
  });

  it('keeping the server drops my edit', async () => {
    enqueue('body_metrics', '2026-12-01', { weight_kg: 80 }, 1);
    keyed(() => ({ status: 'conflict', version: 2, server: { weight_kg: 79.5 } }));
    await useSync.getState().flush();

    resolveConflict(conflicts()[0], 'server');

    expect(readQueue()).toHaveLength(0);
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

  it('goes back to plain upserts while the server has no versions, and asks again later', async () => {
    jest.useFakeTimers();
    jest.setSystemTime(new Date('2026-12-01T10:00:00Z'));
    rpc.mockResolvedValue({
      data: null,
      error: { message: 'no function', code: 'PGRST202' },
      status: 404,
    });
    const upserted: unknown[] = [];
    from.mockImplementation(() => ({
      upsert: async (rows: unknown[]) => {
        upserted.push(...rows);
        return { error: null };
      },
    }));

    enqueue('body_metrics', '2026-12-01', { weight_kg: 80 }, null);
    await useSync.getState().flush();
    enqueue('body_metrics', '2026-12-02', { weight_kg: 81 }, null);
    await useSync.getState().flush();

    expect(rpc).toHaveBeenCalledTimes(1);
    expect(upserted).toHaveLength(2);

    // The migration landed with the app open.
    jest.setSystemTime(new Date('2026-12-01T10:11:00Z'));
    const sent = keyed(() => ({ status: 'applied', version: 1 }));
    enqueue('body_metrics', '2026-12-03', { weight_kg: 82 }, null);
    await useSync.getState().flush();
    jest.useRealTimers();

    expect(sent).toHaveLength(1);
    expect(upserted).toHaveLength(2);
    expect(readQueue()).toHaveLength(0);
  });

  it('leaves a row the answer does not name, to go again', async () => {
    enqueue('body_metrics', '2026-12-01', { weight_kg: 80 }, null);
    rpc.mockResolvedValue({ data: [], error: null });

    await useSync.getState().flush();

    expect(readQueue()).toHaveLength(1);
    expect(readQueue()[0].failed).toBeUndefined();
  });
});
