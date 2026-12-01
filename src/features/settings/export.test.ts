import { clearQueue, enqueue, setQueueOwner } from '@/lib/sync-queue';

import { buildExport, ExportInterrupted } from './export';

jest.mock('expo-file-system', () => ({}));
jest.mock('expo-sharing', () => ({}));
jest.mock('@/lib/supabase', () => ({ supabase: { from: jest.fn() } }));

function rowsOf(count: number) {
  return Array.from({ length: count }, (_, index) => ({ id: String(index).padStart(5, '0') }));
}

/** A table read by key, the way the server answers `id > after order by id limit 1000`. */
function byKey(rows: { id: string }[]) {
  return (after: string | null) =>
    rows.filter((row) => after === null || row.id > after).slice(0, 1000);
}

beforeEach(() => {
  setQueueOwner('me');
  clearQueue();
});

describe('buildExport', () => {
  it('reads past the thousand rows the server hands out at a time, by key', async () => {
    const cursors: (string | null)[] = [];
    const sets = byKey(rowsOf(2300));

    const file = await buildExport(undefined, async (table, _column, after) => {
      if (table !== 'set_logs') {
        return [];
      }
      cursors.push(after);
      return sets(after);
    });

    expect(file.data.set_logs).toHaveLength(2300);
    expect(cursors).toEqual([null, '00999', '01999']);
  });

  it('keeps undone sets apart from the ones that count', async () => {
    const file = await buildExport(undefined, async (table) =>
      table === 'set_logs'
        ? [
            { id: 'kept', deleted_at: null },
            { id: 'undone', deleted_at: '2026-12-01T10:00:00Z' },
          ]
        : [],
    );

    expect(file.data.set_logs).toEqual([{ id: 'kept', deleted_at: null }]);
    expect(file.undone.set_logs).toEqual([{ id: 'undone', deleted_at: '2026-12-01T10:00:00Z' }]);
  });

  it('carries what the phone had not sent when it began, even if it goes out meanwhile', async () => {
    enqueue('body_metrics', '2026-12-01', { weight_kg: 80 }, null);

    const file = await buildExport(undefined, async () => {
      // The flush delivers the weighing while the tables are read.
      clearQueue();
      return [];
    });

    expect(file.account).toBe('me');
    expect(file.pending).toEqual([
      expect.objectContaining({ table: 'body_metrics', rowId: '2026-12-01' }),
    ]);
  });

  it('leaves out writes of another account and writes of no known account', async () => {
    setQueueOwner(null);
    enqueue('body_metrics', '2026-11-01', { weight_kg: 70 }, null);
    setQueueOwner('other');
    enqueue('body_metrics', '2026-11-02', { weight_kg: 71 }, null);
    setQueueOwner('me');
    enqueue('body_metrics', '2026-11-03', { weight_kg: 72 }, null);

    const file = await buildExport(undefined, async () => []);

    expect(file.pending.map((operation) => operation.rowId)).toEqual(['2026-11-03']);
  });

  it('stops when the account changes on the way', async () => {
    await expect(
      buildExport(undefined, async (table) => {
        if (table === 'sessions') {
          setQueueOwner('other');
        }
        return [];
      }),
    ).rejects.toBeInstanceOf(ExportInterrupted);
  });

  it('fails the whole file when a table cannot be read', async () => {
    await expect(
      buildExport(undefined, async (table) => {
        if (table === 'habit_logs') {
          throw new Error('habit_logs: down');
        }
        return [];
      }),
    ).rejects.toThrow('habit_logs');
  });

  it('tells how many rows it has read as it goes', async () => {
    const seen: number[] = [];
    await buildExport(
      (rows) => seen.push(rows),
      async (table, _column, after) => (table === 'sessions' && after === null ? rowsOf(3) : []),
    );

    expect(seen.at(-1)).toBe(3);
  });
});
