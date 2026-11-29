import { appStorage } from '@/lib/storage';

import {
  overlayWritten,
  readBugCache,
  readBugWritten,
  rememberBug,
  settleRead,
  startRead,
  writeFirstPage,
} from './cache';
import type { BugReport } from './model';

function row(id: string, change: Partial<BugReport> = {}): BugReport {
  return {
    id,
    user_id: 'user-1',
    text: 'do servidor',
    route: '/session',
    captured_at: '2026-11-27T21:10:00+00:00',
    status: 'open',
    status_changed_at: '2026-11-27T21:10:01+00:00',
    fixed_note: null,
    ...change,
  };
}

/** What the list shows offline after a restart: the kept page with the kept writes on it. */
function offline(userId: string) {
  return overlayWritten(readBugCache(userId) ?? [], readBugWritten(userId));
}

/** A read as the list does it: the page is settled against writes, the first one kept. */
function read(userId: string, rows: BugReport[], since: number, first = true) {
  settleRead(userId, rows, since);
  if (first) writeFirstPage(userId, rows);
}

beforeEach(() => {
  for (const key of appStorage.getAllKeys()) {
    if (key.startsWith('bugs.')) appStorage.remove(key);
  }
});

describe('what the phone keeps of the notes', () => {
  it('a read that started before a write does not undo it, with nothing kept yet', () => {
    const since = startRead();
    rememberBug('user-1', row('bug-new', { captured_at: '2026-11-28T10:00:00+00:00' }));

    read('user-1', [row('bug-old')], since);

    expect(readBugCache('user-1')?.map((entry) => entry.id)).toEqual(['bug-old']);
    expect(offline('user-1').map((entry) => entry.id)).toEqual(['bug-new', 'bug-old']);
  });

  it('an edit of a note past the first page survives a full first page and a restart', () => {
    const since = startRead();
    rememberBug(
      'user-1',
      row('bug-old', { text: 'editado', captured_at: '2026-11-01T10:00:00+00:00' }),
    );

    read('user-1', [row('bug-2'), row('bug-1')], since);

    // The kept page is the server's, so the cursor still comes from its last row.
    expect(readBugCache('user-1')?.map((entry) => entry.id)).toEqual(['bug-2', 'bug-1']);
    expect(offline('user-1').find((entry) => entry.id === 'bug-old')?.text).toBe('editado');
  });

  it('a later page read before the edit does not bring the old text back', () => {
    const since = startRead();
    rememberBug('user-1', row('bug-old', { text: 'editado' }));

    settleRead('user-1', [row('bug-old')], since);

    expect(overlayWritten([row('bug-old')], readBugWritten('user-1'))[0].text).toBe('editado');
  });

  it('a read that started after the write takes what the server says, and lets the copy go', () => {
    rememberBug('user-1', row('bug-1', { text: 'editado' }));
    const since = startRead();

    read('user-1', [row('bug-1', { text: 'mais novo' })], since);

    expect(readBugWritten('user-1')).toEqual([]);
    expect(offline('user-1')[0].text).toBe('mais novo');
  });

  it('keeps each account apart', () => {
    rememberBug('user-1', row('bug-1'));

    expect(readBugWritten('user-2')).toEqual([]);
  });
});
