import { appStorage } from '@/lib/storage';

import { compose } from './compose';
import type { BugReport } from './model';
import {
  acknowledgeBug,
  clearBugQueue,
  enqueueEdit,
  enqueueReopen,
  enqueueReport,
  failBug,
  markReportAttempted,
  readBugQueue,
} from './queue';

const NOTE = {
  text: 'O timer some quando giro a tela',
  route: '/session',
  capturedAt: '2026-11-27T21:10:00.000Z',
  appVersion: '1.1.0',
  runtimeVersion: '1.1.0',
  updateId: null,
  channel: 'production',
  device: 'Pixel 5 Android 16',
};

function row(id: string, change: Partial<BugReport> = {}): BugReport {
  return {
    id,
    user_id: 'user-1',
    text: 'do servidor',
    route: '/(tabs)/index',
    captured_at: '2026-11-20T10:00:00.000Z',
    status: 'open',
    status_changed_at: '2026-11-20T10:00:01.123456+00:00',
    fixed_note: null,
    ...change,
  };
}

beforeEach(() => {
  clearBugQueue();
});

describe('the bug queue', () => {
  it('an edit before the note was sent folds into the note itself', () => {
    enqueueReport('user-1', 'bug-1', NOTE);
    enqueueEdit('user-1', 'bug-1', 'O timer some ao girar');

    const queue = readBugQueue();
    expect(queue).toHaveLength(1);
    expect(queue[0]).toMatchObject({ kind: 'report', revision: 2 });
    expect(queue[0].kind === 'report' && queue[0].note.text).toBe('O timer some ao girar');
  });

  it('an edit after the note was tried goes on its own, behind it', () => {
    enqueueReport('user-1', 'bug-1', NOTE);
    markReportAttempted('bug-1');
    enqueueEdit('user-1', 'bug-1', 'O timer some ao girar');

    const queue = readBugQueue();
    expect(queue.map((entry) => entry.kind)).toEqual(['report', 'edit']);
    expect(queue[0].kind === 'report' && queue[0].note.text).toBe(NOTE.text);
  });

  it('two edits of a sent note leave only the last text', () => {
    enqueueEdit('user-1', 'bug-1', 'primeiro');
    enqueueEdit('user-1', 'bug-1', 'segundo');

    const queue = readBugQueue();
    expect(queue).toHaveLength(1);
    expect(queue[0]).toMatchObject({ kind: 'edit', text: 'segundo', revision: 2 });
  });

  it('acknowledging an older revision keeps the newer edit queued', () => {
    enqueueEdit('user-1', 'bug-1', 'primeiro');
    enqueueEdit('user-1', 'bug-1', 'segundo');

    acknowledgeBug('edit', 'bug-1', 1);

    expect(readBugQueue()).toHaveLength(1);
    acknowledgeBug('edit', 'bug-1', 2);
    expect(readBugQueue()).toHaveLength(0);
  });

  it('a new edit clears the error the last one was rejected with', () => {
    enqueueEdit('user-1', 'bug-1', 'x'.repeat(10));
    failBug('edit', 'bug-1', 1, 'rejected');

    enqueueEdit('user-1', 'bug-1', 'corrigido');

    expect(readBugQueue()[0].error).toBeNull();
  });

  it('a broken entry drops itself and keeps the rest', () => {
    enqueueReport('user-1', 'bug-1', NOTE);
    const stored = JSON.parse(appStorage.getString('bugs.queue') ?? '[]') as unknown[];
    appStorage.set('bugs.queue', JSON.stringify([{ kind: 'nonsense' }, ...stored]));

    expect(readBugQueue()).toHaveLength(1);
  });
});

describe('the list on screen', () => {
  it('shows a note not sent yet, newest first, as pending', () => {
    enqueueReport('user-1', 'bug-2', NOTE);

    const items = compose([row('bug-1')], readBugQueue(), 'user-1');

    expect(items.map((item) => item.id)).toEqual(['bug-2', 'bug-1']);
    expect(items[0]).toMatchObject({ status: 'open', sync: 'pending', text: NOTE.text });
    expect(items[1].sync).toBe('synced');
  });

  it('shows an edit over the text the server has', () => {
    enqueueEdit('user-1', 'bug-1', 'texto novo');

    const [item] = compose([row('bug-1')], readBugQueue(), 'user-1');

    expect(item).toMatchObject({ text: 'texto novo', sync: 'pending' });
  });

  it('shows a reopen as open, without the fix it had', () => {
    enqueueReopen('user-1', 'bug-1', '2026-11-28T10:00:00.5+00:00');

    const [item] = compose(
      [row('bug-1', { status: 'fixed', fixed_note: 'update 01a205' })],
      readBugQueue(),
      'user-1',
    );

    expect(item).toMatchObject({ status: 'open', fixed_note: null, sync: 'pending' });
  });

  it('a note sent and back from the server is not listed twice', () => {
    enqueueReport('user-1', 'bug-1', NOTE);

    expect(compose([row('bug-1')], readBugQueue(), 'user-1')).toHaveLength(1);
  });

  it('another account never sees what this one has pending', () => {
    enqueueReport('user-2', 'bug-9', NOTE);

    expect(compose([], readBugQueue(), 'user-1')).toEqual([]);
  });

  it('the failure that holds a note back shows over what waits behind it', () => {
    enqueueReport('user-1', 'bug-2', NOTE);
    failBug('report', 'bug-2', 1, 'temporary');
    markReportAttempted('bug-2');
    enqueueEdit('user-1', 'bug-2', 'mais detalhes');

    expect(compose([], readBugQueue(), 'user-1')[0].sync).toBe('temporary');
  });

  it('a reopen that found the note closed again is told on the note', () => {
    const [item] = compose([row('bug-1', { status: 'fixed' })], [], 'user-1', {
      'bug-1': 'reopenConflict',
    });

    expect(item).toMatchObject({ status: 'fixed', notice: 'reopenConflict' });
  });

  it('a rejected note says so', () => {
    enqueueReport('user-1', 'bug-2', NOTE);
    failBug('report', 'bug-2', 1, 'rejected');

    expect(compose([], readBugQueue(), 'user-1')[0].sync).toBe('rejected');
  });
});
