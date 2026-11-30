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

/** Enough for every note a person writes between two reads; older copies are let go of. */
const WRITTEN_MAX = 100;

export function rememberBug(userId: string, row: BugReport): void {
  writes += 1;
  writtenAt.set(`${userId}:${row.id}`, writes);
  const rows = readBugWritten(userId).filter((entry) => entry.id !== row.id);
  writeJson(appStorage, writtenKey(userId), [row, ...rows].slice(0, WRITTEN_MAX));
}

/**
 * Settles a page the server sent against the kept copies. A copy written after the read
 * left stays as it is. Otherwise the page is newer: on the first page, which is kept on
 * disk (before the copy goes, so no crash leaves neither), the copy is let go of; on a
 * later page, which lives only in memory, the copy takes the page's row instead.
 */
export function settleRead(
  userId: string,
  rows: readonly BugReport[],
  since: number,
  first: boolean,
): void {
  if (first) writeJson(appStorage, rowsKey(userId), rows);

  const read = new Map(rows.map((row) => [row.id, row]));
  const written = readBugWritten(userId);
  let changed = false;
  const next = written.flatMap((row) => {
    const fresh = read.get(row.id);
    if (!fresh || (writtenAt.get(`${userId}:${row.id}`) ?? 0) > since) return [row];
    changed = true;
    return first ? [] : [fresh];
  });

  if (changed) writeJson(appStorage, writtenKey(userId), next);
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
