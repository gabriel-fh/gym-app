import { format } from 'date-fns';

import { fromLocalDate, type LocalDate } from '@/lib/local-date';
import type { SyncOperation } from '@/lib/sync-queue';
import { strings } from '@/strings';

function day(value: unknown): string {
  return typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value)
    ? format(fromLocalDate(value as LocalDate), 'dd/MM')
    : '?';
}

function decimal(value: unknown): string | null {
  if (value === null || value === undefined || value === '') {
    return null;
  }
  const number = Number(value);
  return Number.isFinite(number) ? String(number).replace('.', ',') : null;
}

/** The two values of a conflict side by side, in words, for me to choose between. */
export function describeConflict(operation: SyncOperation): string {
  const server = operation.conflict?.server ?? {};
  const mine = operation.payload;
  const text = strings.sync;

  if (operation.table === 'body_metrics') {
    const weight = (value: unknown) => {
      const shown = decimal(value);
      return shown ? text.kilos.replace('%s', shown) : text.noWeight;
    };
    return text.conflictWeight
      .replace('%s', day(mine.local_date ?? operation.rowId))
      .replace('%s', weight(mine.weight_kg))
      .replace('%s', weight(server.weight_kg));
  }

  if (operation.table === 'habit_logs') {
    return text.conflictHabit
      .replace('%s', day(mine.local_date))
      .replace('%s', String(mine.count ?? 0))
      .replace('%s', String(server.count ?? 0));
  }

  const result = (value: unknown, unit: unknown) => {
    const shown = decimal(value);
    return shown ? `${shown} ${typeof unit === 'string' ? unit : ''}`.trim() : text.noValue;
  };
  return text.conflictResult
    .replace('%s', String(mine.item_key ?? '?'))
    .replace('%s', result(mine.value, mine.unit))
    .replace('%s', result(server.value, server.unit ?? mine.unit));
}
