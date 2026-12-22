import { useInfiniteQuery } from '@tanstack/react-query';

import { supabase } from '@/lib/supabase';

import { readOrigin, type Origin } from './origin';

export type CoachMessage = {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  at: string;
  /** On an answer, the question it answers. */
  replyTo: string | null;
  /** On an answer, who gave it. Null on a question and on an answer from before this. */
  origin: Origin | null;
};

export type CoachThread = {
  id: string;
  title: string;
  lastMessageAt: string;
};

/** Messages read at a time: a long conversation opens on its end and goes back on request. */
const MESSAGES_PAGE = 50;
/** Conversations read at a time. */
const THREADS_PAGE = 30;

type Cursor = { at: string; id: string } | null;

/** The rows after the cursor, in the order of the index: newer first, then the id. */
function after(column: string, cursor: Cursor) {
  return cursor
    ? `${column}.lt."${cursor.at}",and(${column}.eq."${cursor.at}",id.lt.${cursor.id})`
    : null;
}

/**
 * One conversation so far, oldest first, the way a chat reads. Pages are read from the
 * newest back, so a new message is always in the first one.
 */
export function useCoach(userId: string | undefined, threadId: string) {
  const query = useInfiniteQuery({
    queryKey: ['coach', userId, threadId],
    enabled: Boolean(userId),
    initialPageParam: null as Cursor,
    queryFn: async ({ pageParam }): Promise<CoachMessage[]> => {
      let read = supabase
        .from('coach_messages')
        .select('id, role, content, created_at, reply_to, ai')
        .eq('thread_id', threadId)
        .order('created_at', { ascending: false })
        .order('id', { ascending: false })
        .limit(MESSAGES_PAGE);

      const older = after('created_at', pageParam);
      if (older) {
        read = read.or(older);
      }

      const { data, error } = await read;

      if (error) {
        throw error;
      }

      return (data ?? []).map((row) => ({
        id: row.id,
        role: row.role,
        content: row.content,
        at: row.created_at,
        replyTo: row.reply_to,
        origin: readOrigin(row.ai),
      }));
    },
    getNextPageParam: (last): Cursor | undefined => {
      const tail = last.at(-1);
      return last.length < MESSAGES_PAGE || !tail ? undefined : { at: tail.at, id: tail.id };
    },
  });

  const messages = [...(query.data?.pages.flat() ?? [])].reverse();

  return { query, messages };
}

/** My conversations with something said in them, the one last spoken in first. */
export function useCoachThreads(userId: string | undefined) {
  const query = useInfiniteQuery({
    queryKey: ['coach-threads', userId],
    enabled: Boolean(userId),
    initialPageParam: null as Cursor,
    queryFn: async ({ pageParam }): Promise<CoachThread[]> => {
      let read = supabase
        .from('coach_threads')
        .select('id, title, last_message_at')
        .not('last_message_at', 'is', null)
        .order('last_message_at', { ascending: false })
        .order('id', { ascending: false })
        .limit(THREADS_PAGE);

      const older = after('last_message_at', pageParam);
      if (older) {
        read = read.or(older);
      }

      const { data, error } = await read;

      if (error) {
        throw error;
      }

      return (data ?? []).flatMap((row) =>
        row.last_message_at
          ? [{ id: row.id, title: row.title, lastMessageAt: row.last_message_at }]
          : [],
      );
    },
    getNextPageParam: (last): Cursor | undefined => {
      const tail = last.at(-1);
      return last.length < THREADS_PAGE || !tail
        ? undefined
        : { at: tail.lastMessageAt, id: tail.id };
    },
  });

  return { query, threads: query.data?.pages.flat() ?? [] };
}

/** Deletes a conversation; its messages go with it. */
export async function deleteCoachThread(threadId: string): Promise<void> {
  const { error } = await supabase.from('coach_threads').delete().eq('id', threadId);

  if (error) {
    throw error;
  }
}
