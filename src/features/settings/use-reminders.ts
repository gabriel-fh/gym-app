import { useEffect } from 'react';

import {
  REMINDER_CHANNEL_ID,
  cancelScheduled,
  getNotificationPermission,
  scheduleReminder,
} from '@/lib/notifications';
import { strings } from '@/strings';

import type { LocalDate } from '@/lib/local-date';

import { nextReminders } from './reminders';
import type { UserSettings } from './settings';

/**
 * Keeps the week of reminders in step with the phase and with the settings. They are
 * rewritten rather than added to: scheduling the same evening twice would ring twice.
 */
export function useWorkoutReminders(settings: UserSettings, dates: readonly LocalDate[]): void {
  const key = dates.join(',');

  useEffect(() => {
    let cancelled = false;

    const sync = async () => {
      if (!(await getNotificationPermission()) || cancelled) {
        return;
      }

      await cancelScheduled(REMINDER_CHANNEL_ID);

      if (!settings.reminderEnabled || cancelled) {
        return;
      }

      const dates = nextReminders({
        now: new Date(),
        hour: settings.reminderHour,
        minute: settings.reminderMinute,
        dates: key.length > 0 ? key.split(',') : [],
        quiet: { fromHour: settings.quietFromHour, toHour: settings.quietToHour },
      });

      for (const at of dates) {
        if (cancelled) {
          return;
        }

        await scheduleReminder({
          at,
          title: strings.notifications.reminderTitle,
          body: strings.notifications.reminderBodyPlain,
        });
      }
    };

    void sync();

    return () => {
      cancelled = true;
    };
  }, [
    key,
    settings.reminderEnabled,
    settings.reminderHour,
    settings.reminderMinute,
    settings.quietFromHour,
    settings.quietToHour,
  ]);
}
