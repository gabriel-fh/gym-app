import { isAuthRetryableFetchError, type Session } from '@supabase/supabase-js';
import { Image } from 'expo-image';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import type { ReactNode } from 'react';
import { z } from 'zod';

import { forgetAccount, profileKey } from '@/features/auth/forget';
import { resetExerciseImages, resumeExerciseImages } from '@/features/exercises/exercise-image';
import { forgetPrefetched } from '@/features/exercises/prefetch-images';
import { useSessionStore } from '@/features/session/store';
import { appStorage, readJson, writeJson } from '@/lib/storage';
import { storedSession, supabase } from '@/lib/supabase';
import { setQueueOwner } from '@/lib/sync-queue';
import type { Tables } from '@/types/database';

type Profile = Tables<'profiles'>;

/**
 * The profile as last read, kept per account. Without it a start in flight mode would
 * run on default settings: the wrong rest sound, the reminders off.
 */
const profileSchema = z
  .object({ id: z.string(), onboarded_at: z.string().nullable(), settings: z.unknown() })
  .passthrough();

function savedProfile(userId: string): Profile | null {
  return readJson(appStorage, profileKey(userId), profileSchema) as Profile | null;
}

/**
 * How long the first screen waits on the server before it trusts what is on the phone.
 * A network that answers nothing would otherwise hold the app on its splash.
 */
const STARTUP_WAIT_MS = 5000;

function wait(ms: number): Promise<'timeout'> {
  return new Promise((resolve) => setTimeout(() => resolve('timeout'), ms));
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
  // The account the profile on screen belongs to. An answer for an earlier account that
  // arrives after the switch is dropped, never shown to the next one.
  const profileOwner = useRef<string | null>(null);

  // The queue learns whose writes it holds in the same step the app learns who is signed
  // in, before any screen renders and before the first flush.
  const adopt = useCallback((next: Session | null) => {
    setQueueOwner(next?.user.id ?? null);
    setSession(next);
  }, []);

  const loadProfile = useCallback(async (userId: string | undefined) => {
    profileOwner.current = userId ?? null;

    if (!userId) {
      setProfile(null);
      return;
    }

    // The saved copy goes up at once; the server's answer replaces it when it comes.
    setProfile(savedProfile(userId));

    const { data, error } = await supabase
      .from('profiles')
      .select('*')
      .eq('id', userId)
      .maybeSingle();

    if (profileOwner.current !== userId) {
      return;
    }

    if (error) {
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

    if (profileOwner.current === userId) {
      setProfile(created.data ?? null);
    }
  }, []);

  useEffect(() => {
    let active = true;

    void (async () => {
      const answer = await Promise.race([supabase.auth.getSession(), wait(STARTUP_WAIT_MS)]);

      if (!active) {
        return;
      }

      // An expired token that cannot be refreshed for lack of a network is still my
      // session: supabase-js keeps it stored and refreshes it once the signal returns.
      // Treating it as signed out would send me to the login screen in the middle of
      // the gym. A refresh that never answers is the same case.
      const session =
        answer === 'timeout'
          ? storedSession()
          : (answer.data.session ??
            (answer.error && isAuthRetryableFetchError(answer.error) ? storedSession() : null));

      adopt(session);

      const profileRead = loadProfile(session?.user.id);

      // With a saved profile there is nothing to wait for; without one, the server gets
      // as long as the session did.
      if (!session || !savedProfile(session.user.id)) {
        await Promise.race([profileRead, wait(STARTUP_WAIT_MS)]);
      }

      if (active) {
        setLoading(false);
      }
    })();

    const { data: subscription } = supabase.auth.onAuthStateChange((event, next) => {
      // The first event repeats what getSession already answered, and without a network
      // it answers null for a session that is only waiting to be refreshed.
      if (event === 'INITIAL_SESSION') {
        return;
      }

      adopt(next);
      void loadProfile(next?.user.id);
    });

    return () => {
      active = false;
      subscription.subscription.unsubscribe();
    };
  }, [adopt, loadProfile]);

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
        const leaving = session?.user.id;
        // Image work stops before the account goes, so none starts in its name meanwhile.
        const settled = resetExerciseImages();
        forgetPrefetched();
        try {
          await supabase.auth.signOut();
          forgetAccount(leaving);
        } catch (error) {
          resumeExerciseImages();
          throw error;
        }
        // The disk cache keys pictures by path, my own photos included: the next account
        // on this phone must not be shown them, even without signal. It is emptied once
        // the old account's writes are done, and image work resumes only after that.
        void settled
          .then(() => Promise.all([Image.clearDiskCache(), Image.clearMemoryCache()]))
          .catch(() => undefined)
          .finally(resumeExerciseImages);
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
