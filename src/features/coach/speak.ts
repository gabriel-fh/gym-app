import * as FileSystem from 'expo-file-system';
import { fetch as expoFetch } from 'expo/fetch';

import { supabase } from '@/lib/supabase';

const FOLDER = 'coach-voice';

/**
 * The spoken answer, as a file on the phone. Audio already fetched once is kept, so
 * hearing the same answer again costs no characters of the monthly allowance and works
 * with the phone offline.
 */
export async function voiceFor(messageId: string, text: string): Promise<string> {
  const folder = new FileSystem.Directory(FileSystem.Paths.cache, FOLDER);

  if (!folder.exists) {
    folder.create({ intermediates: true });
  }

  const file = new FileSystem.File(folder, `${messageId}.mp3`);

  if (file.exists && file.size > 0) {
    return file.uri;
  }

  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token;

  if (!token) {
    throw new Error('sem sessão');
  }

  const response = await expoFetch(
    `${process.env.EXPO_PUBLIC_SUPABASE_URL}/functions/v1/coach-speak`,
    {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ messageId, text }),
    },
  );

  if (!response.ok) {
    const failure = (await response.json().catch(() => null)) as { error?: string } | null;

    throw new Error(failure?.error ?? 'a voz não respondeu');
  }

  const audio = await response.arrayBuffer();

  if (audio.byteLength === 0) {
    throw new Error('a voz veio vazia');
  }

  file.write(new Uint8Array(audio));

  return file.uri;
}
