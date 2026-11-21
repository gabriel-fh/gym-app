import * as Notifications from 'expo-notifications';
import { router } from 'expo-router';
import { useEffect } from 'react';

import { REST_EXTEND_ACTION, REST_EXTEND_SECONDS } from '@/lib/notifications';

import { useSessionStore } from './store';

/**
 * What the rest alarm does when it is answered. Tapping it lands on the exercise the
 * rest belongs to, not on whatever screen the app happened to be left on, and the one
 * button on it buys thirty seconds more before the next set.
 */
export function useAlarmDeepLink(): void {
  useEffect(() => {
    const answer = (response: Notifications.NotificationResponse | null) => {
      if (!response) {
        return;
      }

      const data = response.notification.request.content.data;
      const exerciseId = typeof data?.exerciseId === 'string' ? data.exerciseId : null;

      if (response.actionIdentifier === REST_EXTEND_ACTION) {
        void useSessionStore.getState().extend(REST_EXTEND_SECONDS, exerciseId);
      }

      if (exerciseId) {
        router.push({ pathname: '/exercise/[id]', params: { id: exerciseId } });
      }
    };

    // The notification that started the app is not delivered to the listener.
    void Notifications.getLastNotificationResponseAsync().then(answer);

    const subscription = Notifications.addNotificationResponseReceivedListener(answer);
    return () => subscription.remove();
  }, []);
}
