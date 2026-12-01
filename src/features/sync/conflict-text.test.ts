import type { SyncOperation } from '@/lib/sync-queue';

import { describeConflict } from './conflict-text';

function conflict(
  table: SyncOperation['table'],
  payload: Record<string, unknown>,
  server: Record<string, unknown>,
): SyncOperation {
  return {
    table,
    rowId: 'x',
    payload,
    queuedAt: 0,
    revision: 1,
    conflict: { server, version: 2 },
  };
}

describe('describeConflict', () => {
  it('puts the two weighings of a day side by side', () => {
    expect(
      describeConflict(
        conflict(
          'body_metrics',
          { local_date: '2026-12-01', weight_kg: 80.2 },
          { weight_kg: 80.5 },
        ),
      ),
    ).toBe('Peso de 01/12. Neste aparelho: 80,2 kg. No outro: 80,5 kg.');
  });

  it('says when one side has no weight', () => {
    expect(
      describeConflict(
        conflict('body_metrics', { local_date: '2026-12-01', weight_kg: null }, { weight_kg: 80 }),
      ),
    ).toBe('Peso de 01/12. Neste aparelho: sem peso. No outro: 80 kg.');
  });

  it('puts the two counts of a habit side by side', () => {
    expect(
      describeConflict(
        conflict('habit_logs', { local_date: '2026-11-30', count: 2 }, { count: 3 }),
      ),
    ).toBe('Hábito de 30/11. Neste aparelho: 2 vezes. No outro: 3.');
  });

  it('puts the two results of an item side by side, with the unit', () => {
    expect(
      describeConflict(
        conflict(
          'assessment_results',
          { item_key: 'pull', value: 7, unit: 'reps' },
          { value: 6.5, unit: 'reps' },
        ),
      ),
    ).toBe('Avaliação, item pull. Neste aparelho: 7 reps. No outro: 6,5 reps.');
  });
});
