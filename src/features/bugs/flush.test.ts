import { appStorage } from '@/lib/storage';
import { supabase } from '@/lib/supabase';

import { readBugNotices, readBugWritten } from './cache';
import { flushBugs } from './flush';
import {
  clearBugQueue,
  enqueueEdit,
  enqueueReopen,
  enqueueReport,
  readBugQueue,
  retryBug,
} from './queue';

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

function serverRow(id: string, change: Record<string, unknown> = {}) {
  return {
    id,
    user_id: 'user-1',
    text: 'O timer some',
    route: '/session',
    captured_at: '2026-11-27T21:10:00+00:00',
    status: 'open',
    status_changed_at: '2026-11-27T21:10:01.5+00:00',
    fixed_note: null,
    ...change,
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

function signedInAs(userId: string | null) {
  getSession.mockResolvedValue({ data: { session: userId ? { user: { id: userId } } : null } });
}

beforeEach(() => {
  rpc.mockReset();
  getSession.mockReset();
  signedInAs('user-1');
  clearBugQueue();
  for (const key of appStorage.getAllKeys()) {
    if (key.startsWith('bugs.')) appStorage.remove(key);
  }
});

describe('sending bug notes', () => {
  it('sends a note with its id and owner, and keeps the answer for the list offline', async () => {
    enqueueReport('user-1', 'bug-1', NOTE);
    answers({ data: serverRow('bug-1'), error: null });

    await flushBugs();

    expect(rpc).toHaveBeenCalledWith(
      'report_bug',
      expect.objectContaining({ p_id: 'bug-1', p_user_id: 'user-1', p_text: 'O timer some' }),
    );
    expect(readBugQueue()).toEqual([]);
    expect(readBugWritten('user-1').map((row) => row.id)).toEqual(['bug-1']);
  });

  it('an edit made while the note was in flight is not lost when the note is sent again', async () => {
    enqueueReport('user-1', 'bug-1', NOTE);
    answers(
      // The server stored the note, but the answer never came back.
      async () => {
        enqueueEdit('user-1', 'bug-1', 'O timer some ao girar');
        return { data: null, error: { message: 'Network request failed' } };
      },
      { data: serverRow('bug-1'), error: null },
      { data: serverRow('bug-1', { text: 'O timer some ao girar' }), error: null },
    );

    await flushBugs();
    await retryAll();

    expect(rpc).toHaveBeenLastCalledWith('edit_bug', {
      p_id: 'bug-1',
      p_text: 'O timer some ao girar',
    });
    expect(readBugQueue()).toEqual([]);
  });

  it('an edit made while the account was being checked goes out with the note', async () => {
    enqueueReport('user-1', 'bug-1', NOTE);
    let checks = 0;
    getSession.mockImplementation(async () => {
      checks += 1;
      // The check right before the call: the note has not been tried yet.
      if (checks === 2) enqueueEdit('user-1', 'bug-1', 'O timer some ao girar');
      return { data: { session: { user: { id: 'user-1' } } } };
    });
    answers({ data: serverRow('bug-1', { text: 'O timer some ao girar' }), error: null });

    await flushBugs();

    expect(rpc).toHaveBeenCalledWith(
      'report_bug',
      expect.objectContaining({ p_text: 'O timer some ao girar' }),
    );
    expect(readBugQueue()).toEqual([]);
  });

  it('a refused note, once its text is fixed, goes again with the new text', async () => {
    enqueueReport('user-1', 'bug-1', NOTE);
    answers(
      { data: null, error: { message: 'check constraint', code: '23514' } },
      { data: serverRow('bug-1', { text: 'curto' }), error: null },
      { data: serverRow('bug-1', { text: 'curto' }), error: null },
    );

    await flushBugs();
    enqueueEdit('user-1', 'bug-1', 'curto');
    await flushBugs();

    expect(rpc).toHaveBeenNthCalledWith(
      2,
      'report_bug',
      expect.objectContaining({ p_text: 'curto' }),
    );
    expect(readBugQueue()).toEqual([]);
  });

  it('a refused note can be tried again by hand', async () => {
    enqueueReport('user-1', 'bug-1', NOTE);
    answers(
      { data: null, error: { message: 'permission denied', code: '42501' } },
      { data: serverRow('bug-1'), error: null },
    );

    await flushBugs();
    retryBug('user-1', 'bug-1');
    await flushBugs();

    expect(readBugQueue()).toEqual([]);
  });

  it('a flush asked for by the next account during the last pass still runs', async () => {
    enqueueReport('user-1', 'bug-1', NOTE);
    enqueueReport('user-2', 'bug-2', NOTE);
    answers(
      async () => {
        signedInAs('user-2');
        void flushBugs();
        return { data: serverRow('bug-1'), error: null };
      },
      { data: serverRow('bug-2', { user_id: 'user-2' }), error: null },
    );

    await flushBugs();

    expect(readBugQueue().map((entry) => entry.bugId)).toEqual(['bug-1']);
  });

  it('a rejected note does not hold back the next one, nor is it sent again on its own', async () => {
    enqueueReport('user-1', 'bug-1', NOTE);
    enqueueReport('user-1', 'bug-2', NOTE);
    answers(
      { data: null, error: { message: 'check constraint', code: '23514' } },
      { data: serverRow('bug-2'), error: null },
    );

    await flushBugs();
    await flushBugs();

    expect(rpc).toHaveBeenCalledTimes(2);
    const left = readBugQueue();
    expect(left).toHaveLength(1);
    expect(left[0]).toMatchObject({ bugId: 'bug-1', error: 'rejected' });
  });

  it('trying again sends a note that failed', async () => {
    enqueueReport('user-1', 'bug-1', NOTE);
    answers(
      { data: null, error: { message: 'Network request failed' } },
      { data: serverRow('bug-1'), error: null },
    );

    await flushBugs();
    retryBug('user-1', 'bug-1');
    await flushBugs();

    expect(readBugQueue()).toEqual([]);
  });

  it('an edit waits while the note it edits could not be sent', async () => {
    enqueueReport('user-1', 'bug-1', NOTE);
    enqueueReopen('user-1', 'bug-1', '2026-11-27T21:10:01.5+00:00');
    answers({ data: null, error: { message: 'Network request failed' } });

    await flushBugs();

    expect(rpc).toHaveBeenCalledTimes(1);
    expect(readBugQueue().map((entry) => entry.error)).toEqual(['temporary', null]);
  });

  it('stops when the account changes during a pass, and keeps the rest for its owner', async () => {
    enqueueReport('user-1', 'bug-1', NOTE);
    enqueueReport('user-1', 'bug-2', NOTE);
    answers(async () => {
      signedInAs('user-2');
      return { data: serverRow('bug-1'), error: null };
    });

    await flushBugs();

    // The answer came after the switch, so even the first note waits for its owner: sending
    // it again under the same id is harmless.
    expect(rpc).toHaveBeenCalledTimes(1);
    const left = readBugQueue();
    expect(left.map((entry) => entry.bugId)).toEqual(['bug-1', 'bug-2']);
    expect(left.map((entry) => entry.error)).toEqual([null, null]);
  });

  it('a failure after the account changed is not blamed on the note', async () => {
    enqueueEdit('user-1', 'bug-1', 'texto');
    answers(async () => {
      signedInAs('user-2');
      return { data: null, error: { message: 'bug report not found', code: '42501' } };
    });

    await flushBugs();

    expect(readBugQueue()[0].error).toBeNull();
  });

  it('an answer that belongs to another account is not taken', async () => {
    enqueueReport('user-1', 'bug-1', NOTE);
    answers({ data: serverRow('bug-1', { user_id: 'user-2' }), error: null });

    await flushBugs();

    expect(readBugQueue()).toHaveLength(1);
    expect(readBugWritten('user-1')).toEqual([]);
  });

  it('sends nothing of another account', async () => {
    enqueueReport('user-2', 'bug-9', NOTE);

    await flushBugs();

    expect(rpc).not.toHaveBeenCalled();
    expect(readBugQueue()).toHaveLength(1);
  });

  it('a reopen that found the note closed again says so', async () => {
    enqueueReopen('user-1', 'bug-1', '2026-11-27T21:10:01.5+00:00');
    answers({
      data: serverRow('bug-1', { status: 'fixed', status_changed_at: '2026-11-28T09:00:00+00:00' }),
      error: null,
    });

    await flushBugs();

    expect(rpc).toHaveBeenCalledWith('reopen_bug', {
      p_id: 'bug-1',
      p_seen_status_changed_at: '2026-11-27T21:10:01.5+00:00',
    });
    expect(readBugQueue()).toEqual([]);
    expect(readBugNotices('user-1')).toEqual({ 'bug-1': 'reopenConflict' });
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
});

/** What a reconnect does: every failed note of this account gets another try. */
async function retryAll() {
  for (const entry of readBugQueue()) {
    retryBug(entry.userId, entry.bugId);
  }
  await flushBugs();
}
