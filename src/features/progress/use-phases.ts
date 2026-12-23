import { useQuery } from '@tanstack/react-query';

import type { LocalDate } from '@/lib/local-date';
import { supabase } from '@/lib/supabase';
import type { Enums } from '@/types/database';

export type Phase = {
  id: string;
  number: number;
  name: string;
  goal: string | null;
  startsOn: LocalDate;
  endsOn: LocalDate;
  status: Enums<'program_status'>;
  /** Workouts finished in it, whole or in part. */
  done: number;
};

/**
 * Every phase there has been, newest first. The count comes from the sessions and not
 * from a total kept on the phase, for the same reason the rest of this screen does:
 * the sessions are what happened.
 */
export function usePhases(userId: string | undefined) {
  return useQuery<Phase[]>({
    queryKey: ['phases', userId],
    enabled: Boolean(userId),
    queryFn: async () => {
      const { data: programs, error } = await supabase
        .from('programs')
        .select('id, phase_number, name, goal, starts_on, ends_on, status')
        .not('status', 'in', '(proposed,archived)')
        .order('phase_number', { ascending: false });

      if (error) {
        throw error;
      }

      const rows = programs;

      if (rows.length === 0) {
        return [];
      }

      const { data: sessions } = await supabase
        .from('sessions')
        .select('program_id')
        .in('status', ['completed', 'partial'])
        .in(
          'program_id',
          rows.map((row) => row.id),
        );

      const counts = new Map<string, number>();

      for (const session of sessions ?? []) {
        if (session.program_id) {
          counts.set(session.program_id, (counts.get(session.program_id) ?? 0) + 1);
        }
      }

      return rows.map((row) => ({
        id: row.id,
        number: row.phase_number,
        name: row.name,
        goal: row.goal,
        startsOn: row.starts_on,
        endsOn: row.ends_on,
        status: row.status,
        done: counts.get(row.id) ?? 0,
      }));
    },
  });
}
