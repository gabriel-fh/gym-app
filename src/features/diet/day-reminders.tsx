import { useEffect } from 'react';

import { useSession } from '@/features/auth/session-provider';
import { parseSettings } from '@/features/settings/settings';
import { useWorkoutReminders } from '@/features/settings/use-reminders';
import { usePlan, useToday } from '@/features/today/use-today';
import {
  cancelScheduled,
  DAY_CHANNEL_ID,
  getNotificationPermission,
  scheduleReminder,
} from '@/lib/notifications';
import { useLocalDate } from '@/lib/use-local-date';

import { planOn } from './model';
import { dayNotices, type Notice } from './routine';
import { queueDay, workoutDates } from './training';
import { hardDates, useDiet } from './use-diet';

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

/** Keeps every notice of the days ahead in step with the plan and the menu. Draws nothing. */
export function DayReminders() {
  const { session, profile } = useSession();
  const userId = session?.user.id;
  const settings = parseSettings(profile?.settings);
  const on = Boolean(userId) && settings.dayReminders;
  const { diet } = useDiet(userId);
  const today = useLocalDate();
  const queue = useToday(userId);
  const plan = usePlan(userId);

  // The days the queue offers a workout on, so a carried one still rings and a day whose
  // workout is already done does not. A hard day moves today's to tomorrow.
  const hardToday = diet ? hardDates(diet).includes(today) : false;
  const from = plan.data ? queueDay(plan.data, today, hardToday) : today;
  useWorkoutReminders(
    settings,
    plan.data && from !== today ? workoutDates(plan.data, from) : (queue.data?.workoutDates ?? []),
  );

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
              silent: hardDates(diet),
            })
          : [],
      );
    }, SETTLE_MS);

    return () => clearTimeout(timer);
  }, [on, diet, today]);

  return null;
}
