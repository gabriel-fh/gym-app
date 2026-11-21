import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';

import type { LocalDate } from '@/lib/local-date';
import { supabase } from '@/lib/supabase';

export type ProposedPhase = {
  id: string;
  number: number;
  name: string;
  goal: string | null;
  startsOn: LocalDate;
  endsOn: LocalDate;
  weeks: number;
};

/** A phase waiting to be taken, written by the coach and not by the app. */
export function useProposed(userId: string | undefined) {
  return useQuery<ProposedPhase | null>({
    queryKey: ['proposed', userId],
    enabled: Boolean(userId),
    queryFn: async () => {
      const { data } = await supabase
        .from('programs')
        .select('id, phase_number, name, goal, starts_on, ends_on, weeks')
        .eq('status', 'proposed')
        .order('phase_number', { ascending: false })
        .limit(1)
        .maybeSingle();

      return data
        ? {
            id: data.id,
            number: data.phase_number,
            name: data.name,
            goal: data.goal,
            startsOn: data.starts_on,
            endsOn: data.ends_on,
            weeks: data.weeks,
          }
        : null;
    },
  });
}

/**
 * A phase can land while the app is open. Listening beats asking on a timer: the row
 * arrives once, and everything that reads a phase is told to look again.
 */
export function usePhaseChannel(userId: string | undefined) {
  const client = useQueryClient();

  useEffect(() => {
    if (!userId) {
      return;
    }

    const channel = supabase
      .channel('programs')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'programs', filter: `user_id=eq.${userId}` },
        () => {
          void client.invalidateQueries({ queryKey: ['proposed'] });
          void client.invalidateQueries({ queryKey: ['phase'] });
          void client.invalidateQueries({ queryKey: ['phases'] });
          void client.invalidateQueries({ queryKey: ['today'] });
        },
      )
      .subscribe();

    return () => {
      void supabase.removeChannel(channel);
    };
  }, [client, userId]);
}
