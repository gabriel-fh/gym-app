import { supabase } from '@/lib/supabase';

export type Review = {
  summary: string;
};

/**
 * Asks the coach to read the report the app wrote when the phase closed. The numbers
 * are not sent to be recalculated: they go as they were stored.
 */
export async function askReview(programId: string): Promise<Review> {
  const { data, error } = await supabase.functions.invoke<{ summary?: string; error?: string }>(
    'phase-review',
    { body: { programId } },
  );

  if (error) {
    throw new Error(error.message);
  }

  if (!data?.summary) {
    throw new Error(data?.error ?? 'sem resposta');
  }

  return { summary: data.summary };
}
