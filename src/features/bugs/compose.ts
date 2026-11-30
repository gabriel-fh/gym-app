import type { BugNotice } from './cache';
import type { BugReport } from './model';
import type { BugOperation } from './queue';

export type BugSync = 'synced' | 'pending' | 'temporary' | 'rejected';

export type BugItem = BugReport & { sync: BugSync; notice: BugNotice | null };

/** The first failure of a note holds back everything after it, so it is what shows. */
function syncOf(previous: BugSync | undefined, operation: BugOperation): BugSync {
  if (previous === 'temporary' || previous === 'rejected') return previous;
  return operation.error ?? 'pending';
}

/**
 * The list as it should look on the phone: what the server has, with what this account
 * still has waiting laid over it. A note not sent yet shows as open; an edit shows its
 * new text; a reopen shows the note open again. A note back from the server replaces
 * its pending copy, so nothing appears twice.
 */
export function compose(
  rows: readonly BugReport[],
  queue: readonly BugOperation[],
  userId: string,
  notices: Readonly<Record<string, BugNotice>> = {},
): BugItem[] {
  const items = new Map<string, BugItem>(
    rows
      .filter((row) => row.user_id === userId)
      .map((row) => [row.id, { ...row, sync: 'synced', notice: notices[row.id] ?? null }]),
  );
  const pending = new Map<string, BugSync>();

  for (const operation of queue) {
    if (operation.userId !== userId) continue;

    const current = items.get(operation.bugId);
    const sync = syncOf(pending.get(operation.bugId), operation);
    pending.set(operation.bugId, sync);

    if (operation.kind === 'report') {
      items.set(operation.bugId, {
        id: operation.bugId,
        user_id: userId,
        text: operation.note.text,
        route: operation.note.route,
        captured_at: operation.note.capturedAt,
        status: current?.status ?? 'open',
        status_changed_at: current?.status_changed_at ?? '',
        fixed_note: current?.fixed_note ?? null,
        sync,
        notice: current?.notice ?? null,
      });
      continue;
    }

    if (!current) continue;

    if (operation.kind === 'edit') {
      items.set(operation.bugId, { ...current, text: operation.text, sync });
    } else {
      items.set(operation.bugId, {
        ...current,
        status: 'open',
        fixed_note: null,
        sync,
        notice: null,
      });
    }
  }

  return [...items.values()].sort((a, b) =>
    a.captured_at === b.captured_at
      ? b.id.localeCompare(a.id)
      : b.captured_at.localeCompare(a.captured_at),
  );
}
