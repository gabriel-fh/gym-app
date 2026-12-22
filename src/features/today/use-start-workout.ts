import { router } from 'expo-router';
import { useState } from 'react';
import { Alert } from 'react-native';

import { useSession } from '@/features/auth/session-provider';
import { loadSessionDraft, PrescriptionUnavailableError } from '@/features/session/load-workout';
import { useSessionStore } from '@/features/session/store';
import { parseSettings } from '@/features/settings/settings';
import { haptics } from '@/lib/haptics';
import { strings } from '@/strings';

import type { Today } from './use-today';

type Startable = { id: string; code: string; name: string };

/**
 * Starts a workout today, or goes back to the one that is open. Hoje and the preview of a
 * workout share it, so an open workout is never written over from either of them.
 */
export function useStartWorkout(today: Today | null | undefined) {
  const { session, profile } = useSession();
  const draft = useSessionStore((state) => state.draft);
  const start = useSessionStore((state) => state.start);
  const ready = useSessionStore((state) => state.ready);
  const finish = useSessionStore((state) => state.finish);
  const [starting, setStarting] = useState(false);

  // A draft from an earlier day is not today's workout: it has to be settled first.
  const open = draft && today && draft.localDate === today.localDate ? draft : null;
  const stale = Boolean(draft && today && !open);

  const settle = () =>
    Alert.alert(strings.today.staleTitle, strings.today.staleBody, [
      { text: strings.common.cancel, style: 'cancel' },
      {
        text: strings.today.stalePartial,
        onPress: () =>
          void finish('partial', { effort: null, energy: null, sleep: null, notes: null }),
      },
      {
        text: strings.today.staleDiscard,
        style: 'destructive',
        onPress: () => void useSessionStore.getState().discard(),
      },
    ]);

  const begin = async (
    workout: Startable,
    weekNumber: number | null,
    enter: () => void = () => router.push('/session'),
  ) => {
    // Until the account is confirmed, the workout saved on the phone is not loaded yet.
    if (!session || !today?.program || !ready || starting) {
      return;
    }

    if (stale) {
      settle();
      return;
    }

    if (open) {
      enter();
      return;
    }

    setStarting(true);

    try {
      const next = await loadSessionDraft({
        userId: session.user.id,
        programId: today.program.id,
        programWorkoutId: workout.id,
        workoutCode: workout.code,
        workoutName: workout.name,
        localDate: today.localDate,
        weekNumber,
        occurrenceDate: null,
      });

      // Refused when a workout turned up while this one was being built: that one is
      // resumed instead, and nothing is written over it.
      start(next, parseSettings(profile?.settings).restSound);
      if (useSessionStore.getState().draft) {
        haptics.confirm();
        enter();
      }
    } catch (error) {
      Alert.alert(
        strings.errors.title,
        error instanceof PrescriptionUnavailableError
          ? strings.today.startOffline
          : strings.errors.unexpected,
      );
    } finally {
      setStarting(false);
    }
  };

  return { begin, open, busy: starting || !ready };
}
