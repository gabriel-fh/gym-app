import * as FileSystem from 'expo-file-system';
import * as Sharing from 'expo-sharing';

import { localDateToday } from '@/lib/local-date';
import { supabase } from '@/lib/supabase';

/** Every table of mine that holds something I wrote or did. */
const TABLES = [
  'profiles',
  'programs',
  'sessions',
  'session_exercises',
  'set_logs',
  'assessment_results',
  'habit_logs',
  'body_metrics',
  'issues',
  'phase_notes',
  'phase_reports',
  'day_changes',
  'exercise_notes',
] as const;

export type ExportResult = {
  path: string;
  rows: number;
};

/**
 * The whole log as one JSON file. It is the answer to the only real question about a
 * personal app: what happens to my years of training if this app goes away.
 */
export async function exportData(): Promise<ExportResult> {
  const data: Record<string, unknown[]> = {};
  let rows = 0;

  for (const table of TABLES) {
    const { data: result } = await supabase.from(table).select('*');
    data[table] = result ?? [];
    rows += (result ?? []).length;
  }

  const body = JSON.stringify({ exportedAt: new Date().toISOString(), version: 1, data }, null, 2);

  const file = new FileSystem.File(FileSystem.Paths.cache, `gym-app-${localDateToday()}.json`);

  if (file.exists) {
    file.delete();
  }

  file.create();
  file.write(body);

  return { path: file.uri, rows };
}

/** Hands the file to whatever the phone uses to keep files. */
export async function shareExport(path: string): Promise<void> {
  if (!(await Sharing.isAvailableAsync())) {
    return;
  }

  await Sharing.shareAsync(path, { mimeType: 'application/json', UTI: 'public.json' });
}
