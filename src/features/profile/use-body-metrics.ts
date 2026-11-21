import { useQuery } from '@tanstack/react-query';

import { supabase } from '@/lib/supabase';

/**
 * Height lives on the profile, weight lives in `body_metrics`, one row per day. What
 * the profile sheet shows is the latest row there, which is also what the first
 * weighing of the onboarding wrote.
 */
export function useBodyMetrics(userId: string | undefined) {
  return useQuery({
    queryKey: ['body-metrics', 'latest', userId],
    enabled: Boolean(userId),
    queryFn: async () => {
      const { data, error } = await supabase
        .from('body_metrics')
        .select('local_date, weight_kg')
        .order('local_date', { ascending: false })
        .limit(1)
        .maybeSingle();

      if (error) {
        throw error;
      }

      return data;
    },
  });
}
