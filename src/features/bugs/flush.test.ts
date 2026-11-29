import { supabase } from '@/lib/supabase';

import { flushBugs } from './flush';
import { clearBugQueue, enqueueEdit, enqueueReopen, enqueueReport, readBugQueue } from './queue';

jest.mock('@/lib/supabase', () => ({
  supabase: { rpc: jest.fn(), auth: { getSession: jest.fn() } },
}));

const rpc = supabase.rpc as unknown as jest.Mock;
const getSession = supabase.auth.getSession as unknown as jest.Mock;

const NOTE = {
  text: 'O timer some',
  route: '/session',
  capturedAt: '2026-11-27T21:10:00.000Z',
  appVersion: null,
  runtimeVersion: null,
  updateId: null,
  channel: null,
  device: null,
};

function serverRow(id: string, text = 'O timer some') {
  return {
    id,
    text,
    route: '/session',
    captured_at: '2026-11-27T21:10:00+00:00',
    status: 'open',
    status_changed_at: '2026-11-27T21:10:01.5+00:00',
    fixed_note: null,
  };
}

type Answer = { data: unknown; error: { message: string; code?: string } | null };

/** Each call answers in turn; a function answer can interfere while it is in flight. */
function answers(...list: (Answer | (() => Promise<Answer>))[]) {
  rpc.mockImplementation(() => {
    const next = list.shift();
    if (!next) return Promise.resolve({ data: null, error: { message: 'unexpected' } });
    return typeof next === 'function' ? next() : Promise.resolve(next);
  });
}

beforeEach(() => {
  rpc.mockReset();
  getSession.mockResolvedValue({ data: { session: { user: { id: 'user-1' } } } });
  clearBugQueue();
});

describe('sending bug notes', () => {
  it('sends a note with its own id and lets it go once the server has it', async () => {
    enqueueReport('user-1', 'bug-1', NOTE);
    answers({ data: serverRow('bug-1'), error: null });

    await flushBugs();

    expect(rpc).toHaveBeenCalledWith(
      'report_bug',
      expect.objectContaining({ p_id: 'bug-1', p_text: 'O timer some', p_route: '/session' }),
    );
    expect(readBugQueue()).toEqual([]);
  });

  it('a rejected note does not hold back the next one', async () => {
    enqueueReport('user-1', 'bug-1', NOTE);
    enqueueReport('user-1', 'bug-2', NOTE);
    answers(
      { data: null, error: { message: 'check constraint', code: '23514' } },
      { data: serverRow('bug-2'), error: null },
    );

    await flushBugs();

    const left = readBugQueue();
    expect(left).toHaveLength(1);
    expect(left[0]).toMatchObject({ bugId: 'bug-1', error: 'rejected' });
  });

  it('an edit waits while the note it edits could not be sent', async () => {
    enqueueReport('user-1', 'bug-1', NOTE);
    enqueueReopen('user-1', 'bug-1', '2026-11-27T21:10:01.5+00:00');
    answers({ data: null, error: { message: 'Network request failed' } });

    await flushBugs();

    expect(rpc).toHaveBeenCalledTimes(1);
    expect(readBugQueue().map((entry) => entry.error)).toEqual(['temporary', null]);
  });

  it('an edit made while the note was in flight is sent in the same flush', async () => {
    enqueueEdit('user-1', 'bug-1', 'primeiro');
    answers(
      async () => {
        enqueueEdit('user-1', 'bug-1', 'segundo');
        return { data: serverRow('bug-1', 'primeiro'), error: null };
      },
      { data: serverRow('bug-1', 'segundo'), error: null },
    );

    await flushBugs();

    expect(rpc).toHaveBeenLastCalledWith('edit_bug', { p_id: 'bug-1', p_text: 'segundo' });
    expect(readBugQueue()).toEqual([]);
  });

  it('a flush asked for while one runs runs again after it', async () => {
    enqueueReport('user-1', 'bug-1', NOTE);
    answers(
      async () => {
        enqueueReport('user-1', 'bug-2', NOTE);
        void flushBugs();
        return { data: serverRow('bug-1'), error: null };
      },
      { data: serverRow('bug-2'), error: null },
    );

    await flushBugs();
    await new Promise((done) => setImmediate(done));

    expect(readBugQueue()).toEqual([]);
  });

  it('sends nothing of another account', async () => {
    enqueueReport('user-2', 'bug-9', NOTE);

    await flushBugs();

    expect(rpc).not.toHaveBeenCalled();
    expect(readBugQueue()).toHaveLength(1);
  });

  it('a reopen carries the closing the person saw', async () => {
    enqueueReopen('user-1', 'bug-1', '2026-11-27T21:10:01.5+00:00');
    answers({ data: serverRow('bug-1'), error: null });

    await flushBugs();

    expect(rpc).toHaveBeenCalledWith('reopen_bug', {
      p_id: 'bug-1',
      p_seen_status_changed_at: '2026-11-27T21:10:01.5+00:00',
    });
  });
});
