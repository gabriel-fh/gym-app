import { appStorage } from '@/lib/storage';

import { readBugCache, rememberBug, startFirstPage, writeFirstPage } from './cache';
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

beforeEach(() => {
  for (const key of appStorage.getAllKeys()) {
    if (key.startsWith('bugs.')) appStorage.remove(key);
  }
});

describe('the first page kept for offline', () => {
  it('a read that started before a write does not undo it, with nothing kept yet', () => {
    const read = startFirstPage();
    rememberBug('user-1', row('bug-new', { captured_at: '2026-11-28T10:00:00+00:00' }));

    const rows = writeFirstPage('user-1', [row('bug-old')], read, 30);

    expect(rows.map((entry) => entry.id)).toEqual(['bug-new', 'bug-old']);
    expect(readBugCache('user-1')?.map((entry) => entry.id)).toEqual(['bug-new', 'bug-old']);
  });

  it('a read that started before an edit keeps the edited text', () => {
    writeFirstPage('user-1', [row('bug-1')], startFirstPage(), 30);
    const read = startFirstPage();
    rememberBug('user-1', row('bug-1', { text: 'editado' }));

    const rows = writeFirstPage('user-1', [row('bug-1')], read, 30);

    expect(rows[0].text).toBe('editado');
  });

  it('a read that started after the write takes what the server says', () => {
    rememberBug('user-1', row('bug-1', { text: 'editado' }));
    const read = startFirstPage();

    const rows = writeFirstPage('user-1', [row('bug-1', { text: 'mais novo' })], read, 30);

    expect(rows[0].text).toBe('mais novo');
  });

  it('a full page does not take a note older than its last row, so paging skips nothing', () => {
    const read = startFirstPage();
    rememberBug('user-1', row('bug-older', { captured_at: '2026-11-01T10:00:00+00:00' }));

    const rows = writeFirstPage('user-1', [row('bug-1'), row('bug-2')], read, 2);

    expect(rows.map((entry) => entry.id)).toEqual(['bug-2', 'bug-1']);
  });
});
