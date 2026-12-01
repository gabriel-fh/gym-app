import { clearQueue, enqueue, setQueueOwner } from '@/lib/sync-queue';

import { buildExport } from './export';

jest.mock('expo-file-system', () => ({}));
jest.mock('expo-sharing', () => ({}));
jest.mock('@/lib/supabase', () => ({ supabase: { from: jest.fn() } }));

function rowsOf(count: number, extra: Record<string, unknown> = {}) {
  return Array.from({ length: count }, (_, index) => ({ id: `r${index}`, ...extra }));
}

beforeEach(() => {
  setQueueOwner('me');
  clearQueue();
});

describe('buildExport', () => {
  it('reads past the thousand rows the server hands out at a time', async () => {
    const asked: [string, number, number][] = [];
    const sets = rowsOf(2300);

    const file = await buildExport(undefined, async (table, _column, from, to) => {
      asked.push([table, from, to]);
      return table === 'set_logs' ? sets.slice(from, to + 1) : [];
    });

    expect(file.data.set_logs).toHaveLength(2300);
    expect(asked.filter(([table]) => table === 'set_logs').map(([, from]) => from)).toEqual([
      0, 1000, 2000,
    ]);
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

  it('carries what the phone has not sent yet', async () => {
    enqueue('body_metrics', '2026-12-01', { weight_kg: 80 }, null);

    const file = await buildExport(undefined, async () => []);

    expect(file.pending).toEqual([
      expect.objectContaining({
        table: 'body_metrics',
        rowId: '2026-12-01',
        payload: { weight_kg: 80 },
      }),
    ]);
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
      async (table, _column, from) => (table === 'sessions' && from === 0 ? rowsOf(3) : []),
    );

    expect(seen.at(-1)).toBe(3);
  });
});
