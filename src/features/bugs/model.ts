import { z } from 'zod';

/** The same limits the table checks, so a note the phone accepts the server accepts too. */
export const BUG_TEXT_MAX = 2000;
const ROUTE_MAX = 120;

export const bugStatusSchema = z.enum(['open', 'fixed', 'not_a_bug']);
export type BugStatus = z.infer<typeof bugStatusSchema>;

/** A row of `bug_reports` as the app reads it. */
export const bugReportSchema = z.object({
  id: z.string(),
  /** Checked against the account a write was sent for before the phone takes the row. */
  user_id: z.string(),
  text: z.string(),
  route: z.string(),
  captured_at: z.string(),
  status: bugStatusSchema,
  /** Kept as the server wrote it: a reopen sends it back and it must match to the microsecond. */
  status_changed_at: z.string(),
  fixed_note: z.string().nullable(),
});

export type BugReport = z.infer<typeof bugReportSchema>;

/** What goes with a note: the words, where it was taken, and the build it was taken on. */
export const bugNoteSchema = z.object({
  text: z.string(),
  route: z.string(),
  capturedAt: z.string(),
  appVersion: z.string().nullable(),
  runtimeVersion: z.string().nullable(),
  updateId: z.string().nullable(),
  channel: z.string().nullable(),
  device: z.string().nullable(),
});

export type BugNote = z.infer<typeof bugNoteSchema>;

export function cleanBugText(text: string): string {
  return text.trim();
}

export function isValidBugText(text: string): boolean {
  const clean = cleanBugText(text);
  return clean.length > 0 && clean.length <= BUG_TEXT_MAX;
}

/**
 * The screen a note was taken on, as the route pattern (`/exercise/[id]`), never the
 * concrete path: the id of a movement or a session says nothing about the bug.
 */
export function routePattern(segments: readonly string[]): string {
  const path = `/${segments.filter(Boolean).join('/')}`;
  return path.slice(0, ROUTE_MAX);
}
