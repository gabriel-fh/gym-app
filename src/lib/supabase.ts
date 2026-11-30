import { createClient, type Session } from '@supabase/supabase-js';
import { AppState } from 'react-native';
import { z } from 'zod';

import type { Database } from '@/types/database';

import { secureStorage, supabaseSessionStorage } from './storage';

const url = process.env.EXPO_PUBLIC_SUPABASE_URL;
const publishableKey = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY;

if (!url || !publishableKey) {
  throw new Error('EXPO_PUBLIC_SUPABASE_URL and EXPO_PUBLIC_SUPABASE_ANON_KEY are required');
}

export const supabase = createClient<Database>(url, publishableKey, {
  auth: {
    storage: supabaseSessionStorage,
    autoRefreshToken: true,
    persistSession: true,
    // There is no URL to read a session from on Android; the deep link handler
    // exchanges the code itself.
    detectSessionInUrl: false,
    flowType: 'pkce',
  },
});

// Refreshing only while the app is in front keeps a backgrounded app from burning
// requests, and a workout can last an hour.
AppState.addEventListener('change', (state) => {
  if (state === 'active') {
    supabase.auth.startAutoRefresh();
  } else {
    supabase.auth.stopAutoRefresh();
  }
});

/** Where supabase-js keeps the session by default, derived from the project URL as it does. */
const SESSION_KEY = `sb-${new URL(url).hostname.split('.')[0]}-auth-token`;

const storedSessionSchema = z
  .object({
    access_token: z.string(),
    refresh_token: z.string(),
    user: z.object({ id: z.string() }).passthrough(),
  })
  .passthrough();

/**
 * The session as saved on the phone, read without asking the server. Only for when the
 * server cannot be reached: it is not proof the session is still valid, only that this
 * phone was signed in to this account.
 */
export function storedSession(): Session | null {
  const raw = secureStorage.getString(SESSION_KEY);

  if (!raw) {
    return null;
  }

  try {
    const parsed = storedSessionSchema.safeParse(JSON.parse(raw));
    return parsed.success ? (parsed.data as unknown as Session) : null;
  } catch {
    return null;
  }
}
