import * as FileSystem from 'expo-file-system';
import * as Sharing from 'expo-sharing';

import { localDateToday } from '@/lib/local-date';
import { supabase } from '@/lib/supabase';
import { ownQueue } from '@/lib/sync-queue';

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
  exercise_notes: 'exercise_id',
} as const;

type Table = keyof typeof TABLES;

/** The server hands out at most this many rows per request, whatever is asked. */
const PAGE = 1000;

export type ExportResult = {
  path: string;
  rows: number;
};

export type ExportFile = {
  exportedAt: string;
  version: 2;
  /** What the server holds and still counts. */
  data: Record<string, unknown[]>;
  /** Sets that were undone: kept for the record, never to be read as done. */
  undone: { set_logs: unknown[] };
  /** What this phone wrote and the server has not taken yet, newest edit per row. */
  pending: {
    table: string;
    rowId: string;
    payload: unknown;
    queuedAt: number;
    refused?: string;
    conflict?: unknown;
  }[];
};

type Page = (table: Table, column: string, from: number, to: number) => Promise<unknown[]>;

const readPage: Page = async (table, column, from, to) => {
  const { data, error } = await supabase
    .from(table)
    .select('*')
    .order(column, { ascending: true })
    .range(from, to);

  if (error) {
    throw new Error(`${table}: ${error.message}`);
  }

  return data ?? [];
};

/**
 * Every row of every table, page by page, then what is still on the phone. A table
 * that fails to read fails the whole file: a backup missing a table without saying so
 * is worse than none. `onProgress` gets the rows read so far.
 */
export async function buildExport(
  onProgress: (rows: number) => void = () => undefined,
  read: Page = readPage,
): Promise<ExportFile> {
  const data: Record<string, unknown[]> = {};
  const undone: unknown[] = [];
  let rows = 0;

  for (const [table, column] of Object.entries(TABLES) as [Table, string][]) {
    const all: unknown[] = [];

    for (let from = 0; ; from += PAGE) {
      const page = await read(table, column, from, from + PAGE - 1);
      all.push(...page);
      rows += page.length;
      onProgress(rows);

      if (page.length < PAGE) {
        break;
      }
    }

    if (table === 'set_logs') {
      data[table] = all.filter((row) => !(row as { deleted_at?: string | null }).deleted_at);
      undone.push(...all.filter((row) => (row as { deleted_at?: string | null }).deleted_at));
    } else {
      data[table] = all;
    }
  }

  const pending = ownQueue().map((operation) => ({
    table: operation.table,
    rowId: operation.rowId,
    payload: operation.payload,
    queuedAt: operation.queuedAt,
    ...(operation.failed ? { refused: operation.failed.code ?? 'refused' } : {}),
    ...(operation.conflict ? { conflict: operation.conflict } : {}),
  }));

  return {
    exportedAt: new Date().toISOString(),
    version: 2,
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

  return { path: file.uri, rows };
}

/** Hands the file to whatever the phone uses to keep files. */
export async function shareExport(path: string): Promise<void> {
  if (!(await Sharing.isAvailableAsync())) {
    return;
  }

  await Sharing.shareAsync(path, { mimeType: 'application/json', UTI: 'public.json' });
}
