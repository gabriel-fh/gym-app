import { useInfiniteQuery } from '@tanstack/react-query';
import { useEffect, useMemo, useState } from 'react';
import { z } from 'zod';

import { supabase } from '@/lib/supabase';

import {
  clearBugNotice,
  readBugCache,
  overlayWritten,
  readBugNotices,
  readBugWritten,
  settleRead,
  startRead,
  writeFirstPage,
} from './cache';
import { compose, type BugItem } from './compose';
import { flushBugs } from './flush';
import { bugReportSchema, cleanBugText, type BugReport } from './model';
import { enqueueEdit, enqueueReopen, readBugQueue, retryBug, subscribeBugQueue } from './queue';

const PAGE = 30;
const COLUMNS = 'id,user_id,text,route,captured_at,status,status_changed_at,fixed_note';

type Cursor = { capturedAt: string; id: string } | null;

async function fetchPage(userId: string, cursor: Cursor): Promise<BugReport[]> {
  let query = supabase
    .from('bug_reports')
    .select(COLUMNS)
    .eq('user_id', userId)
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

function snapshot(userId: string | null) {
  return { queue: readBugQueue(), notices: userId ? readBugNotices(userId) : {} };
}

/** Follows the queue, and the notices a write leaves, so a change shows on the spot. */
function useLocal(userId: string | null) {
  const [local, setLocal] = useState(() => snapshot(userId));
  useEffect(() => subscribeBugQueue(() => setLocal(snapshot(userId))), [userId]);
  return local;
}

export function useBugReports(userId: string | null) {
  const { queue, notices } = useLocal(userId);
  const key = useMemo(() => ['bugs', userId], [userId]);

  const query = useInfiniteQuery({
    queryKey: key,
    enabled: userId !== null,
    initialPageParam: null as Cursor,
    queryFn: async ({ pageParam }) => {
      if (!userId) return [];
      const since = startRead();
      const rows = await fetchPage(userId, pageParam);
      settleRead(userId, rows, since);
      if (pageParam === null) writeFirstPage(userId, rows);
      return rows;
    },
    getNextPageParam: (last): Cursor | undefined => {
      const tail = last.at(-1);
      return last.length < PAGE || !tail
        ? undefined
        : { capturedAt: tail.captured_at, id: tail.id };
    },
    initialData: () => {
      const rows = userId ? readBugCache(userId) : null;
      return rows ? { pages: [rows], pageParams: [null] } : undefined;
    },
    initialDataUpdatedAt: 0,
  });

  // Read on every render: the copies change when a write lands (the queue moves with it)
  // or when a page comes back, and both render this again.
  const rows = overlayWritten(query.data?.pages.flat() ?? [], userId ? readBugWritten(userId) : []);
  const items: BugItem[] = userId ? compose(rows, queue, userId, notices) : [];

  return { items, query };
}

export function editBug(userId: string, bugId: string, text: string): void {
  enqueueEdit(userId, bugId, cleanBugText(text));
  void flushBugs();
}

/** Reopens what the person is looking at; a notice about an earlier reopen is now read. */
export function reopenBug(userId: string, item: BugItem): void {
  clearBugNotice(userId, item.id);
  enqueueReopen(userId, item.id, item.status_changed_at);
  void flushBugs();
}

export function retryNote(userId: string, bugId: string): void {
  retryBug(userId, bugId);
  void flushBugs();
}
