import { addDays, type LocalDate } from '@/lib/local-date';
import { strings } from '@/strings';

import {
  firstWholeDay,
  isShoppingDay,
  listWeekOn,
  mealsOn,
  minutesOf,
  shoppingRows,
  walkMinutes,
  type Clock,
  type Meal,
  type MealPlan,
  type ShoppingLog,
} from './model';
import { DAY_SLOTS, isMealSlot, type DaySlot, type MealSlot } from './schema';
import { fill } from './words';

/** What I changed about one line of the day. A line never touched has no row. */
export type Reminder = { slot: DaySlot; time: Clock; enabled: boolean };

export type Schedule = Record<DaySlot, { time: Clock; enabled: boolean }>;

type RoutineSlot = Exclude<DaySlot, MealSlot>;

/** Waking up and the walk are shown and ring only when asked to. */
const ROUTINE: Record<RoutineSlot, { time: Clock; enabled: boolean }> = {
  wake: { time: '06:15', enabled: false },
  walk: { time: '07:00', enabled: false },
  workout: { time: '17:30', enabled: true },
  sleep: { time: '22:00', enabled: true },
  shopping: { time: '09:00', enabled: true },
};

/** The hours in force: mine where I changed one, the plan's where I did not. */
export function scheduleOf(plan: MealPlan, reminders: readonly Reminder[]): Schedule {
  const entries = DAY_SLOTS.map((slot) => {
    const mine = reminders.find((row) => row.slot === slot);
    const own = isMealSlot(slot)
      ? { time: plan.meals.find((meal) => meal.slot === slot)?.time ?? '12:00', enabled: true }
      : ROUTINE[slot];

    return [slot, mine ? { time: mine.time, enabled: mine.enabled } : own] as const;
  });

  return Object.fromEntries(entries) as Schedule;
}

/** The meals of a day at the hours in force. */
export function mealsAt(plan: MealPlan, schedule: Schedule, date: LocalDate): Meal[] {
  return mealsOn(plan, date).map((meal) => ({ ...meal, time: schedule[meal.slot].time }));
}

/** Going to bed after midnight still closes the day before. */
const NIGHT_ENDS_MIN = 4 * 60;

function passesMidnight(slot: DaySlot, time: Clock): boolean {
  return slot === 'sleep' && minutesOf(time) < NIGHT_ENDS_MIN;
}

export type RoutineLine = 'wake' | 'walk' | 'workout' | 'sleep';

export type DayLine =
  | { kind: 'meal'; slot: MealSlot; time: Clock; meal: Meal }
  | { kind: 'routine'; slot: RoutineLine; time: Clock };

/**
 * The day in the order of the clock, meals and routine together. The routine starts on the
 * first whole day of the plan, and the workout is there only when the day has one.
 */
export function dayLines(
  plan: MealPlan,
  schedule: Schedule,
  date: LocalDate,
  trains: boolean,
): DayLine[] {
  const meals = mealsAt(plan, schedule, date).map((meal): DayLine => ({
    kind: 'meal',
    slot: meal.slot,
    time: meal.time,
    meal,
  }));
  const routine: RoutineLine[] =
    date < firstWholeDay(plan)
      ? []
      : trains
        ? ['wake', 'walk', 'workout', 'sleep']
        : ['wake', 'walk', 'sleep'];
  const order = (line: DayLine) =>
    minutesOf(line.time) + (passesMidnight(line.slot, line.time) ? 24 * 60 : 0);

  return [
    ...meals,
    ...routine.map((slot): DayLine => ({ kind: 'routine', slot, time: schedule[slot].time })),
  ].sort((a, b) => order(a) - order(b));
}

export type Notice = { at: Date; title: string; body: string };

type NoticeInput = {
  now: Date;
  today: LocalDate;
  /** The menu each date eats from. */
  planFor: (date: LocalDate) => MealPlan | null;
  reminders: readonly Reminder[];
  shoppingLogs: readonly ShoppingLog[];
  /** Days that ask for nothing: they stay silent. */
  silent: readonly LocalDate[];
  days?: number;
};

/**
 * Every notice of the days ahead: one per line of the day that is on, never in the past.
 * The workout is not here, because it already has a notice of its own.
 */
export function dayNotices({
  now,
  today,
  planFor,
  reminders,
  shoppingLogs,
  silent,
  days = 7,
}: NoticeInput): Notice[] {
  const out: Notice[] = [];

  for (let ahead = 0; ahead < days; ahead += 1) {
    const date = addDays(today, ahead);
    const plan = planFor(date);

    if (!plan || silent.includes(date)) {
      continue;
    }

    const schedule = scheduleOf(plan, reminders);
    const add = (slot: DaySlot, title: string, body: string) => {
      const { time, enabled } = schedule[slot];
      const [year, month, day] = date.split('-').map(Number);
      const minutes = minutesOf(time);
      const at = new Date(
        year,
        month - 1,
        day + (passesMidnight(slot, time) ? 1 : 0),
        Math.floor(minutes / 60),
        minutes % 60,
      );

      if (enabled && at.getTime() > now.getTime()) {
        out.push({ at, title, body });
      }
    };

    for (const meal of mealsOn(plan, date)) {
      add(
        meal.slot,
        fill(
          strings.notifications.dayMeal[meal.slot],
          meal.title.charAt(0).toLowerCase() + meal.title.slice(1),
        ),
        meal.items.map((item) => item.text).join(', '),
      );
    }

    if (date >= firstWholeDay(plan)) {
      add(
        'wake',
        strings.notifications.dayWake,
        fill(strings.notifications.dayWakeBody, schedule.breakfast.time),
      );
      add(
        'walk',
        strings.notifications.dayWalk,
        fill(strings.notifications.dayWalkBody, walkMinutes(plan, date)),
      );
      add('sleep', strings.notifications.daySleep, strings.notifications.daySleepBody);
    }

    if (isShoppingDay(plan, date)) {
      const missing = shoppingRows(plan, shoppingLogs, listWeekOn(plan, date)).filter(
        (row) => !row.checked,
      );

      if (missing.length > 0) {
        add(
          'shopping',
          strings.notifications.dayShopping,
          fill(
            strings.notifications.dayShoppingBody,
            missing.map((row) => row.item.name.toLowerCase()).join(', '),
          ),
        );
      }
    }
  }

  return out.sort((a, b) => a.at.getTime() - b.at.getTime());
}

type WorkoutHour = { dayReminders: boolean; reminderEnabled: boolean } & Record<
  'reminderHour' | 'reminderMinute',
  number
>;

/**
 * The hours of the day with the workout at the one that rings. While the reminders are on
 * that is the hour of the profile, so the line here and the notice there never disagree.
 */
export function withWorkoutHour(schedule: Schedule, settings: WorkoutHour): Schedule {
  return settings.dayReminders
    ? {
        ...schedule,
        workout: {
          time: clockOf(settings.reminderHour, settings.reminderMinute),
          enabled: settings.reminderEnabled,
        },
      }
    : schedule;
}

export function clockOf(hour: number, minute: number): Clock {
  return `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`;
}
