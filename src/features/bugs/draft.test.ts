import { rememberBug } from './cache';
import { clearBugDraft, readBugDraft, saveBugNote, useBugSheet, writeBugDraft } from './draft';
import { clearBugQueue, markReportAttempted, readBugQueue } from './queue';

jest.mock('./metadata', () => ({
  buildInfo: () => ({
    appVersion: null,
    runtimeVersion: null,
    updateId: null,
    channel: null,
    device: null,
  }),
}));

beforeEach(() => {
  clearBugQueue();
  clearBugDraft('user-1');
  clearBugDraft('user-2');
  useBugSheet.setState({ nonce: 0, active: null });
});

describe('the draft of a bug note', () => {
  it('each account keeps its own', () => {
    writeBugDraft('user-1', { id: 'bug-1', route: '/session', text: 'meu' });
    writeBugDraft('user-2', { id: 'bug-2', route: '/(tabs)/index', text: 'outro' });

    expect(readBugDraft('user-1')?.text).toBe('meu');
    expect(readBugDraft('user-2')?.text).toBe('outro');
  });

  it('saving twice the same draft, as after a crash between the two writes, notes it once', () => {
    const draft = { id: 'bug-1', route: '/session', text: 'O timer some' };

    saveBugNote('user-1', draft);
    saveBugNote('user-1', { ...draft, text: 'O timer some ao girar' });

    const queue = readBugQueue();
    expect(queue).toHaveLength(1);
    expect(queue[0].kind === 'report' && queue[0].note.text).toBe('O timer some ao girar');
  });

  it('saving again a draft whose note already went edits it', () => {
    const draft = { id: 'bug-1', route: '/session', text: 'O timer some' };
    saveBugNote('user-1', draft);
    markReportAttempted('bug-1');
    clearBugQueue();
    rememberBug('user-1', {
      id: 'bug-1',
      user_id: 'user-1',
      text: 'O timer some',
      route: '/session',
      captured_at: '2026-11-27T21:10:00+00:00',
      status: 'open',
      status_changed_at: '2026-11-27T21:10:01+00:00',
      fixed_note: null,
    });

    saveBugNote('user-1', { ...draft, text: 'mais detalhes' });

    expect(readBugQueue()).toMatchObject([{ kind: 'edit', bugId: 'bug-1', text: 'mais detalhes' }]);
  });

  it('saving clears only the draft of that account', () => {
    writeBugDraft('user-1', { id: 'bug-1', route: '/session', text: 'meu' });
    writeBugDraft('user-2', { id: 'bug-2', route: '/session', text: 'outro' });

    saveBugNote('user-1', { id: 'bug-1', route: '/session', text: 'meu' });

    expect(readBugDraft('user-1')).toBeNull();
    expect(readBugDraft('user-2')?.text).toBe('outro');
  });
});

describe('asking for the sheet', () => {
  it('a request belongs to the account that made it', () => {
    useBugSheet.getState().open('/session', 'user-1');

    expect(useBugSheet.getState().active).toMatchObject({ route: '/session', userId: 'user-1' });
  });

  it('closing consumes the request, so signing in again does not reopen it', () => {
    useBugSheet.getState().open('/session', 'user-1');
    useBugSheet.getState().close();

    expect(useBugSheet.getState().active).toBeNull();
  });
});
