import { useInfiniteQuery, useQueryClient, type InfiniteData } from '@tanstack/react-query';
import { useEffect, useMemo, useState } from 'react';
import { z } from 'zod';

import { appStorage, readJson, writeJson } from '@/lib/storage';
import { supabase } from '@/lib/supabase';

import { compose, type BugItem } from './compose';
import { flushBugs, onBugReceived } from './flush';
import { bugReportSchema, cleanBugText, type BugReport } from './model';
import { enqueueEdit, enqueueReopen, readBugQueue, subscribeBugQueue } from './queue';

const PAGE = 30;
const CACHE_KEY = 'bugs.cache';
const COLUMNS = 'id,text,route,captured_at,status,status_changed_at,fixed_note';

type Cursor = { capturedAt: string; id: string } | null;

/** The first page as it was last seen, so the list opens offline with what it had. */
const cacheSchema = z.object({ userId: z.string(), rows: z.array(bugReportSchema) });

function cached(userId: string): BugReport[] | null {
  const cache = readJson(appStorage, CACHE_KEY, cacheSchema);
  return cache?.userId === userId ? cache.rows : null;
}

async function fetchPage(cursor: Cursor): Promise<BugReport[]> {
  let query = supabase
    .from('bug_reports')
    .select(COLUMNS)
    .order('captured_at', { ascending: false })
    .order('id', { ascending: false })
    .limit(PAGE);

  if (cursor) {
    // The same order as the index: older capture first, then the id, so no note is
    // skipped or shown twice when two share a second.
    query = query.or(
      `captured_at.lt."${cursor.capturedAt}",and(captured_at.eq."${cursor.capturedAt}",id.lt.${cursor.id})`,
    );
  }

  const { data, error } = await query;
  if (error) throw new Error(error.message);
  return z.array(bugReportSchema).parse(data);
}

/** Follows the queue, so a note saved or edited shows on the spot. */
function useBugQueue() {
  const [queue, setQueue] = useState(readBugQueue);
  useEffect(() => subscribeBugQueue(() => setQueue(readBugQueue())), []);
  return queue;
}

export function useBugReports(userId: string | null) {
  const client = useQueryClient();
  const queue = useBugQueue();
  const key = useMemo(() => ['bugs', userId], [userId]);

  const query = useInfiniteQuery({
    queryKey: key,
    enabled: userId !== null,
    initialPageParam: null as Cursor,
    queryFn: async ({ pageParam }) => {
      const rows = await fetchPage(pageParam);
      if (pageParam === null && userId) {
        writeJson(appStorage, CACHE_KEY, { userId, rows });
      }
      return rows;
    },
    getNextPageParam: (last): Cursor | undefined => {
      const tail = last.at(-1);
      return last.length < PAGE || !tail
        ? undefined
        : { capturedAt: tail.captured_at, id: tail.id };
    },
    initialData: () => {
      const rows = userId ? cached(userId) : null;
      return rows ? { pages: [rows], pageParams: [null] } : undefined;
    },
    initialDataUpdatedAt: 0,
  });

  // A row the server sent back after a write replaces the one on screen.
  useEffect(
    () =>
      onBugReceived((row) => {
        client.setQueryData<InfiniteData<BugReport[], Cursor>>(key, (data) => {
          if (!data) return data;
          const seen = data.pages.some((page) => page.some((entry) => entry.id === row.id));
          const pages = seen
            ? data.pages.map((page) => page.map((entry) => (entry.id === row.id ? row : entry)))
            : [[row, ...(data.pages[0] ?? [])], ...data.pages.slice(1)];
          return { ...data, pages };
        });
      }),
    [client, key],
  );

  const rows = useMemo(() => query.data?.pages.flat() ?? [], [query.data]);
  const items: BugItem[] = useMemo(
    () => (userId ? compose(rows, queue, userId) : []),
    [rows, queue, userId],
  );

  return { items, query };
}

export function editBug(userId: string, bugId: string, text: string): void {
  enqueueEdit(userId, bugId, cleanBugText(text));
  void flushBugs();
}

export function reopenBug(userId: string, item: BugItem): void {
  enqueueReopen(userId, item.id, item.status_changed_at);
  void flushBugs();
}
