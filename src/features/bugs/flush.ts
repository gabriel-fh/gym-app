import { supabase } from '@/lib/supabase';

import { bugReportSchema, type BugReport } from './model';
import { acknowledgeBug, failBug, readBugQueue, type BugError, type BugOperation } from './queue';

type RpcError = { message: string; code?: string } | null;

/**
 * A refusal the server will repeat however often it is asked (a check, a permission,
 * a malformed value) is told apart from a failure that may pass next time.
 */
function classify(error: NonNullable<RpcError>): BugError {
  return error.code && /^(22|23|42|P0)/.test(error.code) ? 'rejected' : 'temporary';
}

function send(operation: BugOperation) {
  switch (operation.kind) {
    case 'report':
      return supabase.rpc('report_bug', {
        p_id: operation.bugId,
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

const received = new Set<(row: BugReport) => void>();

/** Rows the server sent back, so the list can take them without asking again. */
export function onBugReceived(listener: (row: BugReport) => void): () => void {
  received.add(listener);
  return () => received.delete(listener);
}

/**
 * One pass over this account's notes, in order. A note that fails holds back only the
 * edits that come after it for the same note; every other note still goes.
 */
async function pass(): Promise<{ userId: string | null; progress: boolean }> {
  const { data } = await supabase.auth.getSession();
  const userId = data.session?.user.id ?? null;
  if (!userId) return { userId, progress: false };

  let progress = false;

  const held = new Set<string>();

  for (const operation of readBugQueue()) {
    if (operation.userId !== userId || held.has(operation.bugId)) continue;

    let answer: { data: unknown; error: RpcError };
    try {
      answer = (await send(operation)) as { data: unknown; error: RpcError };
    } catch {
      answer = { data: null, error: { message: 'network' } };
    }

    if (answer.error) {
      failBug(operation.kind, operation.bugId, operation.revision, classify(answer.error));
      held.add(operation.bugId);
      continue;
    }

    acknowledgeBug(operation.kind, operation.bugId, operation.revision);
    progress = true;

    const row = bugReportSchema.safeParse(answer.data);
    if (row.success) {
      received.forEach((listener) => listener(row.data));
    }
  }

  return { userId, progress };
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
      const { userId, progress } = await pass();
      const waiting = readBugQueue().some(
        (entry) => entry.userId === userId && entry.error === null,
      );
      if (!again && !(progress && waiting)) break;
    }
  } finally {
    running = false;
  }
}
