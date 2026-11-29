import { supabase } from '@/lib/supabase';

import { rememberBug, setBugNotice } from './cache';
import { bugReportSchema, type BugReport } from './model';
import {
  acknowledgeBug,
  claimBug,
  failBug,
  readBugQueue,
  type BugError,
  type BugOperation,
} from './queue';

type RpcError = { message: string; code?: string } | null;

/**
 * A refusal the server will repeat however often it is asked (a check, a permission,
 * a malformed value) is told apart from a failure that may pass next time.
 */
function classify(error: NonNullable<RpcError>): BugError {
  return error.code && /^(22|23|42|P0)/.test(error.code) ? 'rejected' : 'temporary';
}

async function signedIn(): Promise<string | null> {
  const { data } = await supabase.auth.getSession();
  return data.session?.user.id ?? null;
}

function send(operation: BugOperation) {
  switch (operation.kind) {
    case 'report':
      return supabase.rpc('report_bug', {
        p_id: operation.bugId,
        // The server refuses a note whose owner is not the account sending it.
        p_user_id: operation.userId,
        p_text: operation.note.text,
        p_route: operation.note.route,
        p_captured_at: operation.note.capturedAt,
        p_app_version: operation.note.appVersion,
        p_runtime_version: operation.note.runtimeVersion,
        p_update_id: operation.note.updateId,
        p_channel: operation.note.channel,
        p_device: operation.note.device,
      });
    case 'edit':
      return supabase.rpc('edit_bug', { p_id: operation.bugId, p_text: operation.text });
    case 'reopen':
      return supabase.rpc('reopen_bug', {
        p_id: operation.bugId,
        p_seen_status_changed_at: operation.seenStatusChangedAt,
      });
  }
}

const received = new Set<(row: BugReport, userId: string) => void>();

/** Rows the server sent back, with the account they were sent for. */
export function onBugReceived(listener: (row: BugReport, userId: string) => void): () => void {
  received.add(listener);
  return () => received.delete(listener);
}

type Pass = { userId: string | null; progress: boolean; stopped: boolean };

/**
 * One pass over this account's notes, in order. A note that fails holds back only what
 * comes after it for the same note. A note the server refused stays put until it is
 * changed or tried again by hand. The account is checked before and after every call,
 * and the pass stops the moment it changes, leaving the rest for its owner.
 */
async function pass(): Promise<Pass> {
  const userId = await signedIn();
  if (!userId) return { userId, progress: false, stopped: false };

  let progress = false;
  const held = new Set<string>();

  for (const operation of readBugQueue()) {
    if (operation.userId !== userId || held.has(operation.bugId)) continue;

    if (operation.error === 'rejected') {
      held.add(operation.bugId);
      continue;
    }

    if ((await signedIn()) !== userId) return { userId, progress, stopped: true };

    // Nothing awaits between here and the call, so what is claimed is what is sent.
    const current = claimBug(operation.kind, operation.bugId);
    if (!current || current.userId !== userId || current.error === 'rejected') {
      held.add(operation.bugId);
      continue;
    }

    let answer: { data: unknown; error: RpcError };
    try {
      answer = (await send(current)) as { data: unknown; error: RpcError };
    } catch {
      answer = { data: null, error: { message: 'network' } };
    }

    // An answer that came back after the account changed says nothing about this note.
    if ((await signedIn()) !== userId) return { userId, progress, stopped: true };

    const row = answer.error ? null : bugReportSchema.safeParse(answer.data);

    if (answer.error || !row?.success || row.data.user_id !== userId) {
      const error = answer.error ? classify(answer.error) : 'temporary';
      failBug(current.kind, current.bugId, current.revision, error);
      held.add(operation.bugId);
      continue;
    }

    // Kept before letting go, so the note is on the phone even with no list open.
    rememberBug(userId, row.data);
    if (current.kind === 'reopen' && row.data.status !== 'open') {
      setBugNotice(userId, current.bugId, 'reopenConflict');
    }
    acknowledgeBug(current.kind, current.bugId, current.revision);
    progress = true;

    received.forEach((listener) => listener(row.data, userId));
  }

  return { userId, progress, stopped: false };
}

let running = false;
let again = false;

/**
 * Sends what is waiting. A call that arrives while a pass runs is not dropped, and a
 * revision written while its older version was in flight is not left behind: passes
 * repeat while they make progress and something of this account is still waiting.
 */
export async function flushBugs(): Promise<void> {
  if (running) {
    again = true;
    return;
  }

  running = true;

  try {
    for (;;) {
      again = false;
      const { userId, progress, stopped } = await pass();
      // A pass cut short by a change of account starts over for the new one if asked to.
      if (stopped) {
        if (again) continue;
        break;
      }
      const waiting = readBugQueue().some(
        (entry) => entry.userId === userId && entry.error === null,
      );
      if (!again && !(progress && waiting)) break;
    }
  } finally {
    running = false;
  }
}
