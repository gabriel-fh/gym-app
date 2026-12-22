import type { LocalDate } from '@/lib/local-date';
import { enqueue, enqueueMany } from '@/lib/sync-queue';

import type { ShoppingLog } from './model';
import type { Reminder } from './routine';
import type { Checkin, HardDayLog } from './use-diet';

/**
 * What is marked on the menu goes to the same queue a set does. Every row is written
 * whole, because rows of one table are sent together and have to carry the same columns.
 */
export function markMeal(input: {
  userId: string;
  mealId: string;
  date: LocalDate;
  done: boolean;
}): void {
  enqueue('meal_logs', `${input.mealId}:${input.date}`, {
    user_id: input.userId,
    meal_id: input.mealId,
    local_date: input.date,
    done: input.done,
  });
}

export function writeShopping(userId: string, logs: readonly ShoppingLog[]): void {
  enqueueMany(
    logs.map((log) => ({
      table: 'shopping_logs',
      rowId: `${log.itemId}:${log.weekStart}`,
      payload: {
        user_id: userId,
        shopping_item_id: log.itemId,
        week_start: log.weekStart,
        checked: log.checked,
        leftover: log.leftover,
        paid_price: log.paid,
      },
    })),
  );
}

export function writeReminder(userId: string, reminder: Reminder): void {
  enqueue('meal_reminders', reminder.slot, {
    user_id: userId,
    slot: reminder.slot,
    time: reminder.time,
    enabled: reminder.enabled,
  });
}

export function writeHardDay(userId: string, day: HardDayLog): void {
  enqueue('hard_days', day.date, {
    user_id: userId,
    local_date: day.date,
    done: day.done,
    cancelled_at: day.cancelledAt,
  });
}

export function writeCheckin(userId: string, week: Checkin): void {
  enqueue('weekly_checkins', week.weekStart, {
    user_id: userId,
    week_start: week.weekStart,
    energy: week.energy,
    sleep: week.sleep,
    mood: week.mood,
    libido: week.libido,
  });
}
