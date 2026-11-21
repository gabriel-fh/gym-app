import { useQuery } from '@tanstack/react-query';

import { supabase } from '@/lib/supabase';

export type CoachMessage = {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  at: string;
};

/** The conversation so far, oldest first, the way a chat reads. */
export function useCoach(userId: string | undefined) {
  return useQuery<CoachMessage[]>({
    queryKey: ['coach', userId],
    enabled: Boolean(userId),
    queryFn: async () => {
      const { data } = await supabase
        .from('coach_messages')
        .select('id, role, content, created_at')
        .order('created_at', { ascending: true })
        .limit(200);

      return (data ?? []).map((row) => ({
        id: row.id,
        role: row.role,
        content: row.content,
        at: row.created_at,
      }));
    },
  });
}
