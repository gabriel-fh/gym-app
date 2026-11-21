import { useRouter, useSegments } from 'expo-router';
import { useEffect } from 'react';

import { useSession } from './session-provider';

/** Routes that decide for themselves where to go next. */
const UNGUARDED = new Set(['auth', 'new-password']);

/**
 * Sends each state to the one place it belongs: signed out to the door, signed in
 * but new to the first-run flow, and everyone else into the app.
 */
export function useAuthGuard(): void {
  const { session, profile, loading } = useSession();
  const segments = useSegments();
  const router = useRouter();

  useEffect(() => {
    if (loading) {
      return;
    }

    const root = segments[0];

    if (root && UNGUARDED.has(root)) {
      return;
    }

    const inAuth = root === '(auth)';
    const inOnboarding = root === '(onboarding)';

    if (!session) {
      if (!inAuth) {
        router.replace('/sign-in');
      }
      return;
    }

    // The profile row is created by a trigger, so a null here means it has not
    // loaded yet, not that onboarding is pending.
    if (!profile) {
      return;
    }

    if (!profile.onboarded_at) {
      if (!inOnboarding) {
        router.replace('/welcome');
      }
      return;
    }

    if (inAuth || inOnboarding) {
      router.replace('/');
    }
  }, [loading, session, profile, segments, router]);
}
