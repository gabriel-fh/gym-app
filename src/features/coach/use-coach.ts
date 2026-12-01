import { useQuery } from '@tanstack/react-query';

import { supabase } from '@/lib/supabase';

export type CoachMessage = {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  at: string;
};

export type CoachThread = {
  id: string;
  title: string;
  lastMessageAt: string;
};

/** How many of the latest messages the screen holds. */
const HISTORY = 200;
/** How many conversations the list shows: months of them, read in one go. */
const THREADS = 100;

/**
 * One conversation so far, oldest first, the way a chat reads. The read takes the newest
 * ones and turns them around: taking the oldest would freeze the screen on the first two
 * hundred messages and hide every new one after that.
 */
export function useCoach(userId: string | undefined, threadId: string) {
  return useQuery<CoachMessage[]>({
    queryKey: ['coach', userId, threadId],
    enabled: Boolean(userId),
    queryFn: async () => {
      const { data, error } = await supabase
        .from('coach_messages')
        .select('id, role, content, created_at')
        .eq('thread_id', threadId)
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

/** My conversations, the one last spoken in first. */
export function useCoachThreads(userId: string | undefined) {
  return useQuery<CoachThread[]>({
    queryKey: ['coach-threads', userId],
    enabled: Boolean(userId),
    queryFn: async () => {
      const { data, error } = await supabase
        .from('coach_threads')
        .select('id, title, last_message_at')
        .order('last_message_at', { ascending: false })
        .limit(THREADS);

      if (error) {
        throw error;
      }

      return (data ?? []).map((row) => ({
        id: row.id,
        title: row.title,
        lastMessageAt: row.last_message_at,
      }));
    },
  });
}

/** Deletes a conversation; its messages go with it. */
export async function deleteCoachThread(threadId: string): Promise<void> {
  const { error } = await supabase.from('coach_threads').delete().eq('id', threadId);

  if (error) {
    throw error;
  }
}
