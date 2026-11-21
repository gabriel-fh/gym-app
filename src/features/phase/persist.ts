import { randomUUID } from 'expo-crypto';

import type { LocalDate } from '@/lib/local-date';
import { enqueue } from '@/lib/sync-queue';

/**
 * A line of the phase diary. It carries its own id, so writing from a plane and
 * sending it later is the same row either way.
 */
export function queueNote(input: {
  userId: string;
  programId: string;
  date: LocalDate;
  text: string;
}): string {
  const id = randomUUID();

  enqueue('phase_notes', id, {
    id,
    user_id: input.userId,
    program_id: input.programId,
    local_date: input.date,
    text: input.text,
  });

  return id;
}
