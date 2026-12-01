import { fetch as streamingFetch } from 'expo/fetch';

import { localDateToday } from '@/lib/local-date';
import { supabase } from '@/lib/supabase';
import { strings } from '@/strings';

/** What the server writes between the text and an error. It never appears in an answer. */
const FAILURE = '\u001e';

/**
 * Splits the stream into the coach's words and a failure that came after them. Once the
 * marker shows up, nothing after it is text: it is the error, read whole at the end.
 */
export function streamReader(onChunk: (text: string) => void) {
  let failed = false;
  let tail = '';

  return {
    push(chunk: string) {
      if (failed) {
        tail += chunk;
        return;
      }

      const at = chunk.indexOf(FAILURE);
      if (at === -1) {
        onChunk(chunk);
        return;
      }

      failed = true;
      if (at > 0) {
        onChunk(chunk.slice(0, at));
      }
      tail = chunk.slice(at + FAILURE.length);
    },
    /** Throws when the stream ended in a failure, so the answer is never taken as whole. */
    end() {
      if (failed) {
        throw new Error(strings.coach.failed);
      }
    },
  };
}

/**
 * Asks the coach and reads the answer as it is written. React Native's own fetch holds
 * the whole body until the request ends, which would mean watching a spinner for ten
 * seconds; `expo/fetch` hands over the stream.
 */
export async function askCoach(message: string, onChunk: (text: string) => void): Promise<void> {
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
    body: JSON.stringify({ message, localDate: localDateToday() }),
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
