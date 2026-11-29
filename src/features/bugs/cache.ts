/**
 * What this phone last knew of each account's notes: the rows the server sent, kept so
 * the list opens offline with them, and the notices a write left to show on a note.
 * Both are per account, under a key of their own.
 */
import { z } from 'zod';

import { appStorage, readJson, writeJson } from '@/lib/storage';

import { bugReportSchema, type BugReport } from './model';

const rowsKey = (userId: string) => `bugs.cache.${userId}`;
const noticesKey = (userId: string) => `bugs.notices.${userId}`;
const writtenKey = (userId: string) => `bugs.written.${userId}`;

/** A reopen that reached the server after the note had been closed again. */
export const bugNoticeSchema = z.enum(['reopenConflict']);
export type BugNotice = z.infer<typeof bugNoticeSchema>;

const rowsSchema = z.array(bugReportSchema);
const noticesSchema = z.record(z.string(), bugNoticeSchema);

export function readBugCache(userId: string): BugReport[] | null {
  return readJson(appStorage, rowsKey(userId), rowsSchema);
}

/** Newest capture first, then the id: the order of the index and of the cursor. */
function order(a: BugReport, b: BugReport): number {
  return a.captured_at === b.captured_at
    ? b.id.localeCompare(a.id)
    : b.captured_at.localeCompare(a.captured_at);
}

/** The first page as the server sent it. Paging starts from its last row. */
export function writeFirstPage(userId: string, rows: readonly BugReport[]): void {
  writeJson(appStorage, rowsKey(userId), rows);
}

/**
 * Rows the server sent back after a write, kept apart from any page so that a read in
 * flight, or a page never loaded again, cannot drop a confirmed write. A copy is let go
 * of once a read that left after the write brings the note back.
 */
export function readBugWritten(userId: string): BugReport[] {
  return readJson(appStorage, writtenKey(userId), rowsSchema) ?? [];
}

/**
 * Every write gets a number, so a read can tell which writes it may not have seen. Only
 * this run of the app can have a read in flight, so memory is enough: after a restart
 * every read is newer than every kept write.
 */
let writes = 0;
const writtenAt = new Map<string, number>();

/** Taken right before a page is asked for. */
export function startRead(): number {
  return writes;
}

export function rememberBug(userId: string, row: BugReport): void {
  writes += 1;
  writtenAt.set(`${userId}:${row.id}`, writes);
  const rows = readBugWritten(userId).filter((entry) => entry.id !== row.id);
  writeJson(appStorage, writtenKey(userId), [row, ...rows]);
}

/** A page that left after a write and brings its note back makes the kept copy redundant. */
export function settleRead(userId: string, rows: readonly BugReport[], since: number): void {
  const read = new Set(rows.map((row) => row.id));
  const written = readBugWritten(userId);
  const left = written.filter(
    (row) => !read.has(row.id) || (writtenAt.get(`${userId}:${row.id}`) ?? 0) > since,
  );
  if (left.length !== written.length) {
    writeJson(appStorage, writtenKey(userId), left);
  }
}

/** The rows on screen: what the server sent, with the confirmed writes laid over it. */
export function overlayWritten(
  rows: readonly BugReport[],
  written: readonly BugReport[],
): BugReport[] {
  const byId = new Map(rows.map((row) => [row.id, row]));
  for (const row of written) byId.set(row.id, row);
  return [...byId.values()].sort(order);
}

export function readBugNotices(userId: string): Record<string, BugNotice> {
  return readJson(appStorage, noticesKey(userId), noticesSchema) ?? {};
}

export function setBugNotice(userId: string, bugId: string, notice: BugNotice): void {
  writeJson(appStorage, noticesKey(userId), { ...readBugNotices(userId), [bugId]: notice });
}

export function clearBugNotice(userId: string, bugId: string): void {
  const { [bugId]: _cleared, ...rest } = readBugNotices(userId);
  writeJson(appStorage, noticesKey(userId), rest);
}
