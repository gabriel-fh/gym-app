import * as Notifications from 'expo-notifications';
import { router } from 'expo-router';
import { useEffect } from 'react';
import { z } from 'zod';

import { REST_EXTEND_ACTION, REST_EXTEND_SECONDS } from '@/lib/notifications';
import { appStorage, readJson, writeJson } from '@/lib/storage';

import { useSessionStore } from './store';

const ANSWERED_KEY = 'alarm.answered';
const ANSWERED_KEPT = 20;

/**
 * Android hands back the response that opened the app every time it is asked, so one
 * tap would otherwise be answered again on every launch. Each response is answered once.
 */
function firstAnswer(response: Notifications.NotificationResponse): boolean {
  const key = `${response.notification.request.identifier}:${response.actionIdentifier}:${response.notification.date}`;
  const seen = readJson(appStorage, ANSWERED_KEY, z.array(z.string())) ?? [];

  if (seen.includes(key)) {
    return false;
  }

  writeJson(appStorage, ANSWERED_KEY, [...seen, key].slice(-ANSWERED_KEPT));
  return true;
}

const dataSchema = z
  .object({
    exerciseId: z.string().optional(),
    sessionId: z.string().optional(),
    restId: z.string().optional(),
  })
  .passthrough();

/**
 * What the rest alarm does when it is answered. Tapping it lands on the exercise the
 * rest belongs to, not on whatever screen the app happened to be left on, and the one
 * button on it buys thirty seconds more before the next set.
 *
 * An alarm speaks only for the workout and the rest it was booked for: one left in the
 * shade from an earlier workout opens nothing and extends nothing.
 *
 * Nothing is answered before the account is resolved: the workout is not loaded until
 * then, and a tap that opened the app cold is kept for the owner instead of dropped.
 */
export function useAlarmDeepLink(): void {
  const ready = useSessionStore((state) => state.ready);

  useEffect(() => {
    if (!ready) {
      return;
    }

    const answer = async (response: Notifications.NotificationResponse | null) => {
      if (!response || !firstAnswer(response)) {
        return;
      }

      const parsed = dataSchema.safeParse(response.notification.request.content.data ?? {});
      if (!parsed.success) {
        return;
      }

      const { exerciseId, sessionId, restId } = parsed.data;
      const store = useSessionStore.getState();
      const draft = store.draft;

      if (!draft || !sessionId || sessionId !== draft.id) {
        return;
      }

      if (response.actionIdentifier === REST_EXTEND_ACTION && restId) {
        await store.extend(REST_EXTEND_SECONDS, exerciseId ?? null, { sessionId, restId });
      }

      if (exerciseId && draft.exercises.some((entry) => entry.id === exerciseId)) {
        router.push({ pathname: '/exercise/[id]', params: { id: exerciseId } });
      }
    };

    // The notification that started the app is not delivered to the listener.
    void Notifications.getLastNotificationResponseAsync().then(answer);

    const subscription = Notifications.addNotificationResponseReceivedListener(
      (response) => void answer(response),
    );
    return () => subscription.remove();
  }, [ready]);
}
