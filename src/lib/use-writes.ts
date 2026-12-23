import { useSyncExternalStore } from 'react';

import { onWritesChange, writesOf, type Writes } from './sync-queue';

const schedule = writesOf(['sessions', 'session_exercises', 'set_logs', 'day_changes']);
const menu = writesOf([
  'meal_logs',
  'shopping_logs',
  'meal_reminders',
  'habit_logs',
  'hard_days',
  'weekly_checkins',
]);

/**
 * What the phone wrote of the workouts and a saved read may not hold, kept current as the
 * queue moves. A mark on the menu does not wake who reads this.
 */
export function useScheduleWrites(): Writes {
  return useSyncExternalStore(onWritesChange, schedule);
}

/** The same for what is marked on the menu, the habits and the week. */
export function useMenuWrites(): Writes {
  return useSyncExternalStore(onWritesChange, menu);
}
