import { z } from 'zod';
import { create } from 'zustand';

import { appStorage, readJson, writeJson } from '@/lib/storage';

import { readBugCache, readBugWritten } from './cache';
import { buildInfo } from './metadata';
import { cleanBugText } from './model';
import { enqueueEdit, enqueueReport, readBugQueue } from './queue';

const draftKey = (userId: string) => `bugs.draft.${userId}`;

/**
 * What was being written when the sheet closed, one per account. It keeps the screen it
 * was opened on, so a note finished later from elsewhere still points at the screen
 * that failed, and the id the note will have, so saving it twice notes it once.
 */
const draftSchema = z.object({
  id: z.string(),
  route: z.string(),
  text: z.string(),
});

export type BugDraft = z.infer<typeof draftSchema>;

export function readBugDraft(userId: string): BugDraft | null {
  return readJson(appStorage, draftKey(userId), draftSchema);
}

export function writeBugDraft(userId: string, draft: BugDraft): void {
  writeJson(appStorage, draftKey(userId), draft);
}

export function clearBugDraft(userId: string): void {
  appStorage.remove(draftKey(userId));
}

/**
 * Notes the draft. If the same draft was already noted (the process died after the
 * note was queued and before the draft was cleared), the save becomes an edit of that
 * note instead of a second one.
 */
export function saveBugNote(userId: string, draft: BugDraft): void {
  const text = cleanBugText(draft.text);
  const queued = readBugQueue().some(
    (entry) => entry.kind === 'report' && entry.bugId === draft.id && entry.userId === userId,
  );
  const sent = [...(readBugCache(userId) ?? []), ...readBugWritten(userId)].some(
    (row) => row.id === draft.id,
  );

  if (queued || sent) {
    enqueueEdit(userId, draft.id, text);
  } else {
    enqueueReport(userId, draft.id, {
      text,
      route: draft.route,
      capturedAt: new Date().toISOString(),
      ...buildInfo(),
    });
  }

  clearBugDraft(userId);
}

type Active = { nonce: number; route: string; userId: string };

type SheetRequest = {
  nonce: number;
  /** The request being answered, and the account that made it. Cleared on close. */
  active: Active | null;
  open: (route: string, userId: string) => void;
  close: () => void;
};

/** Any screen asks; the one sheet mounted at the root answers, for that account only. */
export const useBugSheet = create<SheetRequest>((set) => ({
  nonce: 0,
  active: null,
  open: (route, userId) =>
    set((state) => ({
      nonce: state.nonce + 1,
      active: { nonce: state.nonce + 1, route, userId },
    })),
  close: () => set({ active: null }),
}));
