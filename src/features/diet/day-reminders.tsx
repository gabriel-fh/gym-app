import { useEffect } from 'react';

import { useSession } from '@/features/auth/session-provider';
import { parseSettings } from '@/features/settings/settings';
import {
  cancelScheduled,
  DAY_CHANNEL_ID,
  getNotificationPermission,
  scheduleReminder,
} from '@/lib/notifications';
import { useLocalDate } from '@/lib/use-local-date';

import { planOn } from './model';
import { dayNotices, type Notice } from './routine';
import { useDiet } from './use-diet';

/** Marking a list writes many times in a row, and one booking at the end is enough. */
const SETTLE_MS = 800;

let booking: Promise<void> = Promise.resolve();
let booked: string | null = null;

/**
 * Swaps every notice of the day for these. One booking at a time: two at once would each
 * clear before the other wrote, and the same meal would ring twice.
 */
export function bookDay(notices: readonly Notice[]): Promise<void> {
  const key = JSON.stringify(notices);

  booking = booking
    .then(async () => {
      if (key === booked || !(await getNotificationPermission())) {
        return;
      }

      booked = null;
      await cancelScheduled(DAY_CHANNEL_ID);
      for (const notice of notices) {
        await scheduleReminder({ ...notice, channelId: DAY_CHANNEL_ID });
      }
      booked = key;
    })
    // A build without the module, or Android refusing: the next change tries again.
    .catch(() => undefined);

  return booking;
}

/** Keeps the notices of the days ahead in step with the menu. Draws nothing. */
export function DayReminders() {
  const { session, profile } = useSession();
  const userId = session?.user.id;
  const on = Boolean(userId) && parseSettings(profile?.settings).dayReminders;
  const { diet } = useDiet(userId);
  const today = useLocalDate();

  useEffect(() => {
    if (on && !diet) {
      return;
    }

    const timer = setTimeout(() => {
      void bookDay(
        on && diet
          ? dayNotices({
              now: new Date(),
              today,
              planFor: (date) => planOn(diet.phases, diet.plans, date),
              reminders: diet.reminders,
              shoppingLogs: diet.shoppingLogs,
              silent: [],
            })
          : [],
      );
    }, SETTLE_MS);

    return () => clearTimeout(timer);
  }, [on, diet, today]);

  return null;
}
