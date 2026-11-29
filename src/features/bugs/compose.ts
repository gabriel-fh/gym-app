import type { BugReport } from './model';
import type { BugOperation } from './queue';

export type BugSync = 'synced' | 'pending' | 'temporary' | 'rejected';

export type BugItem = BugReport & { sync: BugSync };

function syncOf(operation: BugOperation): BugSync {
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
): BugItem[] {
  const items = new Map<string, BugItem>(rows.map((row) => [row.id, { ...row, sync: 'synced' }]));

  for (const operation of queue) {
    if (operation.userId !== userId) continue;

    const current = items.get(operation.bugId);

    if (operation.kind === 'report') {
      items.set(operation.bugId, {
        id: operation.bugId,
        text: operation.note.text,
        route: operation.note.route,
        captured_at: operation.note.capturedAt,
        status: current?.status ?? 'open',
        status_changed_at: current?.status_changed_at ?? '',
        fixed_note: current?.fixed_note ?? null,
        sync: syncOf(operation),
      });
      continue;
    }

    if (!current) continue;

    if (operation.kind === 'edit') {
      items.set(operation.bugId, { ...current, text: operation.text, sync: syncOf(operation) });
    } else {
      items.set(operation.bugId, {
        ...current,
        status: 'open',
        fixed_note: null,
        sync: syncOf(operation),
      });
    }
  }

  return [...items.values()].sort((a, b) =>
    a.captured_at === b.captured_at
      ? b.id.localeCompare(a.id)
      : b.captured_at.localeCompare(a.captured_at),
  );
}
