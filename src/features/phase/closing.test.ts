import { clearQueue, enqueue, markFailed, readQueue, setQueueOwner } from '@/lib/sync-queue';

import { supabase } from '@/lib/supabase';

import { ClosingError, closePhase, feedsReport, refusedFor, unsentFor } from './closing';

jest.mock('@/lib/supabase', () => ({ supabase: { from: jest.fn(), rpc: jest.fn() } }));
jest.mock('@react-native-community/netinfo', () => ({ addEventListener: jest.fn() }));

const phase = {
  id: 'p',
  number: 1,
  name: 'Fase 1',
  startsOn: '2026-11-23',
  endsOn: '2026-12-20',
  weeks: 4,
};

beforeEach(() => {
  clearQueue();
  setQueueOwner('me');
});

describe('what the closing waits for', () => {
  it('waits for the final assessment and the sets, not for a habit', () => {
    enqueue('assessment_results', 'r1', { user_id: 'me', program_id: 'p', kind: 'final' });
    enqueue('set_logs', 's1', { user_id: 'me', session_exercise_id: 'e1' });
    enqueue('habit_logs', 'h1', { user_id: 'me', local_date: '2026-12-01' });
    enqueue('assessment_results', 'r2', { user_id: 'me', program_id: 'other', kind: 'final' });

    expect(unsentFor(phase).map((operation) => operation.rowId)).toEqual(['r1', 's1']);
  });

  it('reads weight and problems by the dates of the phase', () => {
    enqueue('body_metrics', 'b1', { user_id: 'me', local_date: '2026-12-20' });
    enqueue('body_metrics', 'b2', { user_id: 'me', local_date: '2026-12-21' });

    const [inside, outside] = readQueue();
    expect(feedsReport(inside, phase)).toBe(true);
    expect(feedsReport(outside, phase)).toBe(false);
  });

  it('does not wait for another account', () => {
    setQueueOwner('other');
    enqueue('assessment_results', 'r1', { user_id: 'other', program_id: 'p' });
    setQueueOwner('me');

    expect(unsentFor(phase)).toEqual([]);
  });
});

/** A read that answers `result` however it is built. */
function chain(result: { data: unknown; error: unknown }) {
  const builder: Record<string, unknown> = {};
  for (const method of [
    'select',
    'eq',
    'in',
    'is',
    'gte',
    'lte',
    'order',
    'range',
    'upsert',
    'single',
  ]) {
    builder[method] = () => builder;
  }
  builder.then = (resolve: (value: unknown) => unknown) => Promise.resolve(result).then(resolve);
  return builder;
}

const from = supabase.from as jest.Mock;
const rpc = supabase.rpc as jest.Mock;

describe('closePhase', () => {
  beforeEach(() => {
    from.mockReset().mockImplementation(() => chain({ data: [], error: null }));
    rpc.mockReset();
  });

  it('writes the report again when the data moved under it', async () => {
    rpc.mockImplementation(async (name: string, args: Record<string, unknown>) => {
      if (name === 'phase_data_version') {
        return { data: 'v1', error: null };
      }
      return rpc.mock.calls.filter(([called]) => called === 'close_phase').length === 1
        ? { data: null, error: { message: 'phase data changed', code: 'P0409' } }
        : { data: { report: args.report }, error: null };
    });

    const report = await closePhase(phase, 'ok');

    expect(report.comments).toBe('ok');
    expect(rpc.mock.calls.filter(([called]) => called === 'close_phase')).toHaveLength(2);
    expect(rpc.mock.calls.find(([called]) => called === 'close_phase')?.[1]).toMatchObject({
      data_version: 'v1',
    });
  });

  it('returns the report the server already stored for a closing sent twice', async () => {
    const stored = { ...(await closingReport()), comments: 'first' };
    rpc.mockImplementation(async (name: string) =>
      name === 'phase_data_version'
        ? { data: 'v1', error: null }
        : { data: { report: stored }, error: null },
    );

    expect((await closePhase(phase, 'second')).comments).toBe('first');
  });

  it('closes the old way on a server without the versioned closing', async () => {
    rpc.mockImplementation(async (name: string, args: Record<string, unknown>) =>
      name === 'phase_data_version'
        ? { data: null, error: { message: 'not found', code: 'PGRST202' } }
        : { data: { report: args.report }, error: null },
    );

    await closePhase(phase, '');

    const call = rpc.mock.calls.find(([called]) => called === 'close_phase')?.[1];
    expect(call).not.toHaveProperty('data_version');
  });

  it('refuses to close on a read that failed', async () => {
    rpc.mockResolvedValue({ data: 'v1', error: null });
    from.mockImplementation((table: string) =>
      chain(
        table === 'issues'
          ? { data: null, error: { message: 'timeout' } }
          : { data: [], error: null },
      ),
    );

    await expect(closePhase(phase, '')).rejects.toMatchObject({ reason: 'read' });
    expect(rpc.mock.calls.some(([called]) => called === 'close_phase')).toBe(false);
  });

  it('waits for the rows of the phase that are still on the phone', async () => {
    jest.useFakeTimers();
    enqueue('assessment_results', 'r1', { user_id: 'me', program_id: 'p' });
    from.mockImplementation(() => chain({ data: null, error: { message: 'offline' } }));
    // The result goes by version, and the network is down for that too.
    rpc.mockResolvedValue({ data: null, error: { message: 'offline', code: null }, status: 0 });

    const closing = closePhase(phase, '').catch((error: unknown) => error);
    await jest.advanceTimersByTimeAsync(25_000);
    const error = await closing;
    jest.useRealTimers();

    expect(error).toBeInstanceOf(ClosingError);
    expect(error).toMatchObject({ reason: 'pending' });
    expect(rpc.mock.calls.some(([called]) => called !== 'sync_keyed')).toBe(false);
  });
});

/** A report as the closing writes it, to stand for one stored earlier. */
async function closingReport() {
  rpc.mockImplementation(async (name: string, args: Record<string, unknown>) =>
    name === 'phase_data_version'
      ? { data: 'v0', error: null }
      : { data: { report: args.report }, error: null },
  );
  const report = await closePhase(phase, '');
  rpc.mockReset();
  return report;
}

describe('a row of the phase the server refused', () => {
  it('stops the closing, since it would be left out for good', () => {
    enqueue('assessment_results', 'r1', { user_id: 'me', program_id: 'p' });
    enqueue('sessions', 's-old', { user_id: 'me', program_id: 'old', local_date: '2026-10-01' });
    enqueue('session_exercises', 'e-old', { user_id: 'me', session_id: 's-old' });
    enqueue('set_logs', 'l-old', { user_id: 'me', session_exercise_id: 'e-old' });
    enqueue('set_logs', 'l-far', { user_id: 'me', session_exercise_id: 'on-server' });

    const refuse = readQueue().map((operation) => ({
      table: operation.table,
      rowId: operation.rowId,
      revision: operation.revision,
      owner: operation.owner,
      message: 'no',
      code: '23514',
    }));
    markFailed(refuse);

    // The assessment is of this phase; the old phase's set and the unplaceable one are not.
    expect(refusedFor(phase).map((operation) => operation.rowId)).toEqual(['r1']);
  });
});

describe('a refused set whose session was sent first', () => {
  it('is placed through the server and stops the closing', () => {
    enqueue('set_logs', 'l1', { user_id: 'me', session_exercise_id: 'e1' });
    enqueue('set_logs', 'l2', { user_id: 'me', session_exercise_id: 'e2' });
    markFailed(
      readQueue().map((operation) => ({
        table: operation.table,
        rowId: operation.rowId,
        revision: operation.revision,
        owner: operation.owner,
        message: 'no',
        code: '23514',
      })),
    );

    const placed = {
      movements: new Map([
        ['e1', 's1'],
        ['e2', 's2'],
      ]),
      sessions: new Map([
        ['s1', { program_id: 'p', local_date: '2026-12-01' }],
        ['s2', { program_id: 'old', local_date: '2026-10-01' }],
      ]),
    };

    expect(refusedFor(phase, readQueue(), placed).map((operation) => operation.rowId)).toEqual([
      'l1',
    ]);
  });

  it('reads the placement before closing and refuses to close', async () => {
    enqueue('set_logs', 'l1', { user_id: 'me', session_exercise_id: 'e1' });
    markFailed(
      readQueue().map((operation) => ({
        table: operation.table,
        rowId: operation.rowId,
        revision: operation.revision,
        owner: operation.owner,
        message: 'no',
        code: '23514',
      })),
    );
    from
      .mockReset()
      .mockImplementation((table: string) =>
        chain(
          table === 'session_exercises'
            ? { data: [{ id: 'e1', session_id: 's1' }], error: null }
            : table === 'sessions'
              ? { data: [{ id: 's1', program_id: 'p', local_date: '2026-12-01' }], error: null }
              : { data: [], error: null },
        ),
      );
    rpc.mockReset();

    await expect(closePhase(phase, '')).rejects.toMatchObject({ reason: 'refused' });
    expect(rpc).not.toHaveBeenCalled();
  });
});
