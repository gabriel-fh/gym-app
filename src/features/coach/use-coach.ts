import { useQuery } from '@tanstack/react-query';

import { supabase } from '@/lib/supabase';

export type CoachMessage = {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  at: string;
};

/** How many of the latest messages the screen holds. */
const HISTORY = 200;

/**
 * The conversation so far, oldest first, the way a chat reads. The read takes the newest
 * ones and turns them around: taking the oldest would freeze the screen on the first two
 * hundred messages and hide every new one after that.
 */
export function useCoach(userId: string | undefined) {
  return useQuery<CoachMessage[]>({
    queryKey: ['coach', userId],
    enabled: Boolean(userId),
    queryFn: async () => {
      const { data, error } = await supabase
        .from('coach_messages')
        .select('id, role, content, created_at')
        .order('created_at', { ascending: false })
        .order('id', { ascending: false })
        .limit(HISTORY);

      if (error) {
        throw error;
      }

      return [...(data ?? [])].reverse().map((row) => ({
        id: row.id,
        role: row.role,
        content: row.content,
        at: row.created_at,
      }));
    },
  });
}
