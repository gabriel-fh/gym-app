import { fetch as streamingFetch } from 'expo/fetch';

import { localDateToday } from '@/lib/local-date';
import { supabase } from '@/lib/supabase';
import { strings } from '@/strings';

/** What the server writes between the text and an error. It never appears in an answer. */
const FAILURE = '\u001e';
/** How a server from before the marker said the same thing, kept while both are out there. */
const OLD_FAILURE = '\n[erro] ';

/** The longest question the coach takes, the same ceiling the server holds. */
export const MAX_QUESTION = 4000;

/**
 * Splits the stream into the coach's words and a failure that came after them. Once the
 * marker shows up, nothing after it is text: it is the server's note on the failure,
 * which stays in its log and not on the screen.
 */
export function streamReader(onChunk: (text: string) => void) {
  let failed = false;
  // The end of the last read when it could be the start of the old marker, split by the
  // network: held back until the next read says whether it is text.
  let held = '';

  return {
    push(chunk: string) {
      if (failed) {
        return;
      }

      const text = held + chunk;
      held = '';

      const marks = [text.indexOf(FAILURE), text.indexOf(OLD_FAILURE)].filter(
        (index) => index !== -1,
      );
      if (marks.length > 0) {
        const at = Math.min(...marks);
        failed = true;
        if (at > 0) {
          onChunk(text.slice(0, at));
        }
        return;
      }

      let keep = Math.min(OLD_FAILURE.length - 1, text.length);
      while (keep > 0 && !OLD_FAILURE.startsWith(text.slice(text.length - keep))) {
        keep -= 1;
      }

      held = text.slice(text.length - keep);
      const shown = text.slice(0, text.length - keep);
      if (shown) {
        onChunk(shown);
      }
    },
    /** Throws when the stream ended in a failure, so the answer is never taken as whole. */
    end() {
      if (failed) {
        throw new Error(strings.coach.failed);
      }
      if (held) {
        onChunk(held);
        held = '';
      }
    },
  };
}

/**
 * Asks the coach and reads the answer as it is written. React Native's own fetch holds
 * the whole body until the request ends, which would mean watching a spinner for ten
 * seconds; `expo/fetch` hands over the stream.
 */
export type Send = {
  threadId: string;
  /** Kept for the same question until it is answered, so a retry is not paid twice. */
  sendId: string;
  /** The conversation was started here and may not exist on the server yet. */
  newThread: boolean;
};

export async function askCoach(
  message: string,
  send: Send,
  onChunk: (text: string) => void,
): Promise<void> {
  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token;

  if (!token) {
    throw new Error('sem sessão');
  }

  const url = `${process.env.EXPO_PUBLIC_SUPABASE_URL}/functions/v1/coach-chat`;

  const response = await streamingFetch(url, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    // The day on the phone, so "today" for the coach is the day I am living, not the
    // server's.
    body: JSON.stringify({
      message,
      localDate: localDateToday(),
      stream: 2,
      thread_id: send.threadId,
      send_id: send.sendId,
      new_thread: send.newThread,
    }),
  });

  if (!response.ok) {
    const body = (await response.json().catch(() => null)) as { error?: string } | null;
    throw new Error(body?.error ?? 'o coach não respondeu');
  }

  const stream = streamReader(onChunk);
  const reader = response.body?.getReader();

  if (!reader) {
    stream.push(await response.text());
    stream.end();
    return;
  }

  const decoder = new TextDecoder();

  for (;;) {
    const { done, value } = await reader.read();

    if (done) {
      stream.end();
      return;
    }

    stream.push(decoder.decode(value, { stream: true }));
  }
}
