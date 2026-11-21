import { fetch as streamingFetch } from 'expo/fetch';

import { supabase } from '@/lib/supabase';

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
    body: JSON.stringify({ message }),
  });

  if (!response.ok) {
    const body = (await response.json().catch(() => null)) as { error?: string } | null;
    throw new Error(body?.error ?? 'o coach não respondeu');
  }

  const reader = response.body?.getReader();

  if (!reader) {
    onChunk(await response.text());
    return;
  }

  const decoder = new TextDecoder();

  for (;;) {
    const { done, value } = await reader.read();

    if (done) {
      return;
    }

    onChunk(decoder.decode(value, { stream: true }));
  }
}
