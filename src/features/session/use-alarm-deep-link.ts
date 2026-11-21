import * as Notifications from 'expo-notifications';
import { router } from 'expo-router';
import { useEffect } from 'react';

/**
 * Tapping the rest alarm lands on the exercise the rest belongs to, not on whatever
 * screen the app happened to be left on. The alarm carries the id; this reads it, both
 * for a tap while the app is alive and for the tap that opened it from cold.
 */
export function useAlarmDeepLink(): void {
  useEffect(() => {
    const open = (response: Notifications.NotificationResponse | null) => {
      const data = response?.notification.request.content.data;
      const exerciseId = typeof data?.exerciseId === 'string' ? data.exerciseId : null;

      if (exerciseId) {
        router.push({ pathname: '/exercise/[id]', params: { id: exerciseId } });
      }
    };

    // The notification that started the app is not delivered to the listener.
    void Notifications.getLastNotificationResponseAsync().then(open);

    const subscription = Notifications.addNotificationResponseReceivedListener(open);
    return () => subscription.remove();
  }, []);
}
