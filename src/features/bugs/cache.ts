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

/** The first page as the server sent it; rows only this phone saw stay on top of it. */
export function writeFirstPage(userId: string, rows: readonly BugReport[]): void {
  writeJson(appStorage, rowsKey(userId), rows);
}

/** A row the server sent back after a write, kept even when no list is on screen. */
export function rememberBug(userId: string, row: BugReport): void {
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
