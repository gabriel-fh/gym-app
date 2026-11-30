import { isAuthRetryableFetchError, type Session } from '@supabase/supabase-js';
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import type { ReactNode } from 'react';
import { z } from 'zod';

import { useSessionStore } from '@/features/session/store';
import { appStorage, readJson, writeJson } from '@/lib/storage';
import { storedSession, supabase } from '@/lib/supabase';
import type { Tables } from '@/types/database';

type Profile = Tables<'profiles'>;

/**
 * The profile as last read, kept per account. Without it a start in flight mode would
 * run on default settings: the wrong rest sound, the reminders off.
 */
const profileSchema = z
  .object({ id: z.string(), onboarded_at: z.string().nullable(), settings: z.unknown() })
  .passthrough();

function profileKey(userId: string): string {
  return `profile.${userId}`;
}

function savedProfile(userId: string): Profile | null {
  return readJson(appStorage, profileKey(userId), profileSchema) as Profile | null;
}

type SessionState = {
  session: Session | null;
  profile: Profile | null;
  /** True until the stored session has been read, so no screen flashes first. */
  loading: boolean;
  refreshProfile: () => Promise<void>;
  signOut: () => Promise<void>;
};

const SessionContext = createContext<SessionState | null>(null);

export function SessionProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [loading, setLoading] = useState(true);

  const loadProfile = useCallback(async (userId: string | undefined) => {
    if (!userId) {
      setProfile(null);
      return;
    }

    const { data, error } = await supabase
      .from('profiles')
      .select('*')
      .eq('id', userId)
      .maybeSingle();

    if (error) {
      setProfile(savedProfile(userId));
      return;
    }

    if (data) {
      writeJson(appStorage, profileKey(userId), data);
      setProfile(data);
      return;
    }

    // The signup trigger normally writes this row. If it is missing, the account
    // would be stranded with nowhere to go, so the app creates it.
    const created = await supabase
      .from('profiles')
      .insert({ id: userId })
      .select('*')
      .maybeSingle();

    setProfile(created.data ?? null);
  }, []);

  useEffect(() => {
    let active = true;

    supabase.auth.getSession().then(async ({ data, error }) => {
      if (!active) {
        return;
      }

      // An expired token that cannot be refreshed for lack of a network is still my
      // session: supabase-js keeps it stored and refreshes it once the signal returns.
      // Treating it as signed out would send me to the login screen in the middle of
      // the gym.
      const session =
        data.session ?? (error && isAuthRetryableFetchError(error) ? storedSession() : null);

      setSession(session);
      await loadProfile(session?.user.id);
      setLoading(false);
    });

    const { data: subscription } = supabase.auth.onAuthStateChange((event, next) => {
      // The first event repeats what getSession already answered, and without a network
      // it answers null for a session that is only waiting to be refreshed.
      if (event === 'INITIAL_SESSION') {
        return;
      }

      setSession(next);
      void loadProfile(next?.user.id);
    });

    return () => {
      active = false;
      subscription.subscription.unsubscribe();
    };
  }, [loadProfile]);

  const userId = session?.user.id ?? null;

  // The workout on the phone belongs to one account and is shown only to it.
  useEffect(() => {
    if (loading) {
      return;
    }

    if (userId) {
      void useSessionStore.getState().signedIn(userId);
    } else {
      void useSessionStore.getState().signedOut();
    }
  }, [loading, userId]);

  const value = useMemo<SessionState>(
    () => ({
      session,
      profile,
      loading,
      refreshProfile: () => loadProfile(session?.user.id),
      signOut: async () => {
        await supabase.auth.signOut();
      },
    }),
    [session, profile, loading, loadProfile],
  );

  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}

export function useSession(): SessionState {
  const value = useContext(SessionContext);

  if (!value) {
    throw new Error('useSession must be used inside SessionProvider');
  }

  return value;
}
