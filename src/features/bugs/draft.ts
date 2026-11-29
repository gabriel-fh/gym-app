import { z } from 'zod';
import { create } from 'zustand';

import { appStorage, readJson, writeJson } from '@/lib/storage';

const DRAFT_KEY = 'bugs.draft';

/**
 * What was being written when the sheet closed. It keeps the screen it was opened on,
 * so a note finished later from elsewhere still points at the screen that failed. It
 * belongs to one account and is shown only to it.
 */
const draftSchema = z.object({
  userId: z.string(),
  route: z.string(),
  text: z.string(),
});

export type BugDraft = z.infer<typeof draftSchema>;

export function readBugDraft(userId: string): BugDraft | null {
  const draft = readJson(appStorage, DRAFT_KEY, draftSchema);
  return draft?.userId === userId ? draft : null;
}

export function writeBugDraft(draft: BugDraft): void {
  writeJson(appStorage, DRAFT_KEY, draft);
}

/** Clears only this account's draft, never another one's. */
export function clearBugDraft(userId: string): void {
  if (readBugDraft(userId)) {
    appStorage.remove(DRAFT_KEY);
  }
}

type SheetRequest = {
  /** Goes up on every request, so asking twice from the same screen opens twice. */
  request: number;
  route: string;
  open: (route: string) => void;
};

/** Any screen asks; the one sheet mounted at the root answers. */
export const useBugSheet = create<SheetRequest>((set) => ({
  request: 0,
  route: '/',
  open: (route) => set((state) => ({ request: state.request + 1, route })),
}));
