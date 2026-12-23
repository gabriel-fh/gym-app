import { useQuery } from '@tanstack/react-query';

import type { LocalDate } from '@/lib/local-date';
import { supabase } from '@/lib/supabase';

export type PhaseNote = {
  id: string;
  date: LocalDate;
  text: string;
};

/** The phase diary, newest first. */
export function useNotes(programId: string | null | undefined) {
  return useQuery<PhaseNote[]>({
    queryKey: ['phase-notes', programId],
    enabled: Boolean(programId),
    queryFn: async () => {
      const { data, error } = await supabase
        .from('phase_notes')
        .select('id, local_date, text')
        .eq('program_id', programId as string)
        .order('local_date', { ascending: false })
        .order('created_at', { ascending: false });

      if (error) {
        throw error;
      }

      return (data ?? []).map((row) => ({ id: row.id, date: row.local_date, text: row.text }));
    },
  });
}
