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
 * Every row a write brought back gets a number, so a read can tell which rows changed
 * after it left. Only this run of the app can have a read in flight, so memory is enough.
 */
let writes = 0;
const writtenAt = new Map<string, number>();

/** Taken right before the first page is asked for. */
export function startFirstPage(): number {
  return writes;
}

/**
 * Keeps the first page the server sent, without undoing a write that came back while
 * the read was on its way: those rows win over the older copy in the page. A row the
 * page does not have joins it only if it sorts above the last one, so the cursor, taken
 * from the last row, is still the server's and paging skips nothing.
 */
export function writeFirstPage(
  userId: string,
  rows: readonly BugReport[],
  since: number,
  size: number,
): BugReport[] {
  const newer = (readBugCache(userId) ?? []).filter(
    (row) => (writtenAt.get(`${userId}:${row.id}`) ?? 0) > since,
  );
  const merged = rows.map((row) => newer.find((entry) => entry.id === row.id) ?? row);
  const tail = rows.at(-1);
  const full = rows.length >= size;

  for (const row of newer) {
    if (merged.some((entry) => entry.id === row.id)) continue;
    if (full && tail && order(row, tail) > 0) continue;
    merged.push(row);
  }

  merged.sort(order);
  writeJson(appStorage, rowsKey(userId), merged);
  return merged;
}

/** A row the server sent back after a write, kept even when no list is on screen. */
export function rememberBug(userId: string, row: BugReport): void {
  writes += 1;
  writtenAt.set(`${userId}:${row.id}`, writes);
  const rows = readBugCache(userId) ?? [];
  const index = rows.findIndex((entry) => entry.id === row.id);
  const next = index >= 0 ? rows.map((entry, at) => (at === index ? row : entry)) : [row, ...rows];
  writeJson(appStorage, rowsKey(userId), next);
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
