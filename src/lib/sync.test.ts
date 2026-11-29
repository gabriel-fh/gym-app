import { supabase } from './supabase';
import { useSync } from './sync';
import { clearQueue, enqueue, readQueue } from './sync-queue';

jest.mock('./supabase', () => ({ supabase: { from: jest.fn() } }));
jest.mock('@react-native-community/netinfo', () => ({ addEventListener: jest.fn() }));

const from = supabase.from as unknown as jest.Mock;

/** Each table answers with its own upsert, so a test can fail one or hold one open. */
function tables(answers: Record<string, () => Promise<{ error: { message: string } | null }>>) {
  from.mockImplementation((table: string) => ({
    upsert: () => (answers[table] ?? (() => Promise.resolve({ error: null })))(),
  }));
}

beforeEach(() => {
  from.mockReset();
  clearQueue();
  useSync.setState({ flushing: false, pending: 0, lastError: null });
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
});
