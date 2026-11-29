/**
 * Bug notes waiting for the server. A queue of their own, apart from the workout's:
 * a note the server refuses must never hold back a workout, nor the other way round,
 * and an older build reading the workout queue would drop entries it does not know.
 *
 * An unsent note lives only here, so the note and its operation are one write.
 */
import { z } from 'zod';

import { appStorage, readJson, writeJson } from '@/lib/storage';

import { bugNoteSchema, type BugNote } from './model';

const QUEUE_KEY = 'bugs.queue';

/** Temporary: try again later. Rejected: the server will not take it as it is. */
export const bugErrorSchema = z.enum(['temporary', 'rejected']);
export type BugError = z.infer<typeof bugErrorSchema>;

const base = {
  bugId: z.string(),
  userId: z.string(),
  /** Goes up on every write, so a flush lets go only of the revision it sent. */
  revision: z.number().int().positive(),
  error: bugErrorSchema.nullable().default(null),
};

const operationSchema = z.discriminatedUnion('kind', [
  z.object({
    kind: z.literal('report'),
    note: bugNoteSchema,
    /**
     * Set, durably, right before the first send. From then on the server may hold the
     * note even if no answer came back, and resending the same id returns what it
     * holds, so a later edit has to travel as an edit of its own.
     */
    attempted: z.boolean().default(false),
    ...base,
  }),
  z.object({ kind: z.literal('edit'), text: z.string(), ...base }),
  z.object({ kind: z.literal('reopen'), seenStatusChangedAt: z.string(), ...base }),
]);

export type BugOperation = z.infer<typeof operationSchema>;
export type BugOperationKind = BugOperation['kind'];

const queueSchema = z.array(z.unknown()).transform((entries) =>
  entries.flatMap((entry) => {
    const parsed = operationSchema.safeParse(entry);
    return parsed.success ? [parsed.data] : [];
  }),
);

const listeners = new Set<() => void>();

/** Called on every change, so the list on screen follows the queue. */
export function subscribeBugQueue(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function readBugQueue(): BugOperation[] {
  return readJson(appStorage, QUEUE_KEY, queueSchema) ?? [];
}

function writeBugQueue(queue: BugOperation[]): void {
  writeJson(appStorage, QUEUE_KEY, queue);
  listeners.forEach((listener) => listener());
}

export function clearBugQueue(): void {
  writeBugQueue([]);
}

function find(queue: BugOperation[], kind: BugOperationKind, bugId: string): number {
  return queue.findIndex((entry) => entry.kind === kind && entry.bugId === bugId);
}

export function enqueueReport(userId: string, bugId: string, note: BugNote): void {
  const queue = readBugQueue();
  if (find(queue, 'report', bugId) >= 0) return;

  writeBugQueue([
    ...queue,
    { kind: 'report', bugId, userId, note, attempted: false, revision: 1, error: null },
  ]);
}

export function markReportAttempted(bugId: string): void {
  const queue = readBugQueue();
  writeBugQueue(
    queue.map((entry) =>
      entry.kind === 'report' && entry.bugId === bugId ? { ...entry, attempted: true } : entry,
    ),
  );
}

/** Clears the failures of one note, so the next flush tries it again. */
export function retryBug(userId: string, bugId: string): void {
  const queue = readBugQueue();
  writeBugQueue(
    queue.map((entry) =>
      entry.userId === userId && entry.bugId === bugId ? { ...entry, error: null } : entry,
    ),
  );
}

/**
 * A new text for a note. While the note itself has never been sent, the text goes into
 * it, so the server only ever sees one version. Otherwise the last edit replaces any
 * earlier one still waiting.
 */
export function enqueueEdit(userId: string, bugId: string, text: string): void {
  const queue = readBugQueue();
  const report = find(queue, 'report', bugId);
  const unsent = report >= 0 && queue[report].kind === 'report' && !queue[report].attempted;

  if (unsent) {
    const entry = queue[report];
    if (entry.kind === 'report') {
      queue[report] = {
        ...entry,
        note: { ...entry.note, text },
        revision: entry.revision + 1,
        error: null,
      };
    }
    writeBugQueue(queue);
    return;
  }

  const edit = find(queue, 'edit', bugId);

  if (edit >= 0) {
    const entry = queue[edit];
    queue[edit] = { ...entry, kind: 'edit', text, revision: entry.revision + 1, error: null };
    writeBugQueue(queue);
    return;
  }

  writeBugQueue([...queue, { kind: 'edit', bugId, userId, text, revision: 1, error: null }]);
}

export function enqueueReopen(userId: string, bugId: string, seenStatusChangedAt: string): void {
  const queue = readBugQueue();
  const reopen = find(queue, 'reopen', bugId);

  if (reopen >= 0) {
    const entry = queue[reopen];
    queue[reopen] = {
      ...entry,
      kind: 'reopen',
      seenStatusChangedAt,
      revision: entry.revision + 1,
      error: null,
    };
    writeBugQueue(queue);
    return;
  }

  writeBugQueue([
    ...queue,
    { kind: 'reopen', bugId, userId, seenStatusChangedAt, revision: 1, error: null },
  ]);
}

export function acknowledgeBug(kind: BugOperationKind, bugId: string, revision: number): void {
  const queue = readBugQueue();
  writeBugQueue(
    queue.filter(
      (entry) => !(entry.kind === kind && entry.bugId === bugId && entry.revision === revision),
    ),
  );
}

export function failBug(
  kind: BugOperationKind,
  bugId: string,
  revision: number,
  error: BugError,
): void {
  const queue = readBugQueue();
  writeBugQueue(
    queue.map((entry) =>
      entry.kind === kind && entry.bugId === bugId && entry.revision === revision
        ? { ...entry, error }
        : entry,
    ),
  );
}
