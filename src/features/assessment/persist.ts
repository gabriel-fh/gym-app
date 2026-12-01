import { enqueue } from '@/lib/sync-queue';
import type { LocalDate } from '@/lib/local-date';
import type { Enums } from '@/types/database';

/**
 * One measured item. The row is keyed by the phase, the assessment and the item, so
 * correcting a number replaces it instead of leaving two readings of the same test.
 */
export function queueResult(input: {
  userId: string;
  programId: string;
  kind: Enums<'assessment_kind'>;
  itemKey: string;
  unit: string;
  value: number | null;
  date: LocalDate;
  /** The version of the result the edit was made on. */
  shown: number | null;
}): void {
  enqueue(
    'assessment_results',
    `${input.programId}:${input.kind}:${input.itemKey}`,
    {
      user_id: input.userId,
      program_id: input.programId,
      kind: input.kind,
      item_key: input.itemKey,
      unit: input.unit,
      value: input.value,
      local_date: input.date,
    },
    input.shown,
  );
}
