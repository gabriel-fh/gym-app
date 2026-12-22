import * as FileSystem from 'expo-file-system';
import * as Sharing from 'expo-sharing';

import { localDateToday } from '@/lib/local-date';
import { supabase } from '@/lib/supabase';
import { queueOwner, readQueue } from '@/lib/sync-queue';

/** Every table of mine that holds something I wrote or did, with the column it is paged by. */
const TABLES = {
  profiles: 'id',
  programs: 'id',
  sessions: 'id',
  session_exercises: 'id',
  set_logs: 'id',
  assessment_results: 'id',
  habit_logs: 'id',
  body_metrics: 'id',
  issues: 'id',
  phase_notes: 'id',
  phase_reports: 'id',
  day_changes: 'id',
  meal_logs: 'id',
  shopping_logs: 'id',
  meal_reminders: 'slot',
  hard_days: 'local_date',
  weekly_checkins: 'week_start',
  exercise_notes: 'exercise_id',
  coach_threads: 'id',
  coach_messages: 'id',
} as const;

type Table = keyof typeof TABLES;

/** The server hands out at most this many rows per request, whatever is asked. */
const PAGE = 1000;

export type ExportResult = {
  path: string;
  rows: number;
  account: string;
};

export type ExportFile = {
  exportedAt: string;
  version: 2;
  /** The account the file belongs to. */
  account: string;
  /** What the server holds and still counts. */
  data: Record<string, unknown[]>;
  /** Sets that were undone: kept for the record, never to be read as done. */
  undone: { set_logs: unknown[] };
  /**
   * What this phone wrote and the server had not taken when the export began, newest
   * edit per row. A row here may also be in `data`, when it arrived during the export.
   */
  pending: {
    table: string;
    rowId: string;
    payload: unknown;
    queuedAt: number;
    refused?: string;
    conflict?: unknown;
  }[];
};

/** One page of a table, the rows after `after` in `column` order. */
type Page = (table: Table, column: string, after: string | null) => Promise<unknown[]>;

const readPage: Page = async (table, column, after) => {
  let query = supabase.from(table).select('*').order(column, { ascending: true }).limit(PAGE);

  // By key, not by position: a row written between two pages cannot shift the next one
  // and make a row repeat or go missing.
  if (after !== null) {
    query = query.gt(column, after);
  }

  const { data, error } = await query;

  if (error) {
    throw new Error(`${table}: ${error.message}`);
  }

  return data ?? [];
};

/** The account changed while the file was being put together. */
export class ExportInterrupted extends Error {
  constructor() {
    super('the account changed during the export');
  }
}

/**
 * Every row of every table, page by page, plus what is still on the phone. A table that
 * fails to read fails the whole file: a backup missing a table without saying so is
 * worse than none. The file belongs to the account that started it; a switch of account
 * on the way stops it, so it never mixes two people's rows. `onProgress` gets the rows
 * read so far.
 */
export async function buildExport(
  onProgress: (rows: number) => void = () => undefined,
  read: Page = readPage,
): Promise<ExportFile> {
  const account = queueOwner();

  if (!account) {
    throw new ExportInterrupted();
  }

  // Taken before the reads: an edit the flush delivers while the tables are read is then
  // in the file at least once, in `pending` or in `data`, never in neither.
  const pending = readQueue()
    .filter((operation) => operation.owner === account)
    .map((operation) => ({
      table: operation.table,
      rowId: operation.rowId,
      payload: operation.payload,
      queuedAt: operation.queuedAt,
      ...(operation.failed ? { refused: operation.failed.code ?? 'refused' } : {}),
      ...(operation.conflict ? { conflict: operation.conflict } : {}),
    }));

  const data: Record<string, unknown[]> = {};
  const undone: unknown[] = [];
  let rows = 0;

  for (const [table, column] of Object.entries(TABLES) as [Table, string][]) {
    const all: unknown[] = [];
    let after: string | null = null;

    for (;;) {
      const page = await read(table, column, after);

      if (queueOwner() !== account) {
        throw new ExportInterrupted();
      }

      all.push(...page);
      rows += page.length;
      onProgress(rows);

      if (page.length < PAGE) {
        break;
      }

      after = String((page[page.length - 1] as Record<string, unknown>)[column]);
    }

    if (table === 'set_logs') {
      data[table] = all.filter((row) => !(row as { deleted_at?: string | null }).deleted_at);
      undone.push(...all.filter((row) => (row as { deleted_at?: string | null }).deleted_at));
    } else {
      data[table] = all;
    }
  }

  return {
    exportedAt: new Date().toISOString(),
    version: 2,
    account,
    data,
    undone: { set_logs: undone },
    pending,
  };
}

/**
 * The whole log as one JSON file. It is the answer to the only real question about a
 * personal app: what happens to my years of training if this app goes away.
 */
export async function exportData(onProgress?: (rows: number) => void): Promise<ExportResult> {
  const contents = await buildExport(onProgress);
  const rows =
    Object.values(contents.data).reduce((sum, list) => sum + list.length, 0) +
    contents.undone.set_logs.length +
    contents.pending.length;

  const file = new FileSystem.File(FileSystem.Paths.cache, `gym-app-${localDateToday()}.json`);

  if (file.exists) {
    file.delete();
  }

  file.create();
  file.write(JSON.stringify(contents, null, 2));

  return { path: file.uri, rows, account: contents.account };
}

/**
 * Hands the file to whatever the phone uses to keep files, only while the account it
 * belongs to is still the one signed in.
 */
export async function shareExport(result: ExportResult): Promise<void> {
  const available = await Sharing.isAvailableAsync();

  // Checked after every wait, right before the file leaves: the account can change
  // during any of them.
  if (queueOwner() !== result.account) {
    const file = new FileSystem.File(result.path);
    if (file.exists) {
      file.delete();
    }
    throw new ExportInterrupted();
  }

  if (!available) {
    return;
  }

  await Sharing.shareAsync(result.path, { mimeType: 'application/json', UTI: 'public.json' });
}
