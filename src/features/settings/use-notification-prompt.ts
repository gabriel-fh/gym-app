import { useEffect } from 'react';

import { getNotificationPermission, requestNotificationPermission } from '@/lib/notifications';

/**
 * Onboarding asks once. Whoever said no there, or signed in on a phone that never saw
 * that step, is left with a rest alarm that cannot ring, and nothing ever asks again.
 * So the home screen asks on its own when the permission is missing. Android shows the
 * system dialog only while it is still allowed to, so after a firm no this costs a
 * check and nothing else.
 */
export function useNotificationPrompt(): void {
  useEffect(() => {
    let cancelled = false;

    const ask = async () => {
      try {
        if ((await getNotificationPermission()) || cancelled) {
          return;
        }

        await requestNotificationPermission();
      } catch {
        // No permission module on this build, or the dialog was taken away. The
        // settings screen still offers the same switch.
      }
    };

    void ask();

    return () => {
      cancelled = true;
    };
  }, []);
}
