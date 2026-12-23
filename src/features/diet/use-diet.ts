import { useQuery } from '@tanstack/react-query';
import { useMemo } from 'react';
import { z } from 'zod';

import type { PhaseSpan } from '@/features/phase/schedule';
import { isWaiting } from '@/lib/is-waiting';
import { addDays, localDateToday, type LocalDate } from '@/lib/local-date';
import { supabase } from '@/lib/supabase';
import { writesSince, type SyncOperation, type SyncTable, type Writes } from '@/lib/sync-queue';
import { useMenuWrites } from '@/lib/use-writes';

import type { Food, MealPlan, ShoppingLog } from './model';
import { USER_PHOTOS } from './photo-bucket';
import type { Reminder } from './routine';
import {
  DAY_SLOTS,
  firstPurchaseSchema,
  ideaSchema,
  itemSchema,
  recipeSchema,
  SMALL_THINGS,
  type SmallThing,
} from './schema';

/** A habit of a phase, kept with the menu so the routine of the day opens without signal. */
export type Habit = {
  id: string;
  programId: string;
  name: string;
  times: number;
  /** Absent, with the minutes, from a menu saved before the Treino tab showed habits. */
  min?: number;
  minutes?: number | null;
};

export type HabitLog = {
  habitId: string;
  date: LocalDate;
  count: number;
  /** The server version the count was read at, which an edit of it is made on. */
  version: number | null;
};

export type HardDayLog = { date: LocalDate; done: SmallThing[]; cancelledAt: string | null };

/** How a week felt, from 0 to 10. What was left blank is null. */
export type Checkin = {
  weekStart: LocalDate;
  energy: number | null;
  sleep: number | null;
  mood: number | null;
  libido: number | null;
};

export type MealLog = { mealId: string; date: LocalDate; done: boolean };

/** Everything the Dieta tab reads, whole, so any day opens from the saved copy. */
export type Diet = {
  phases: PhaseSpan[];
  plans: MealPlan[];
  foods: Food[];
  mealLogs: MealLog[];
  shoppingLogs: ShoppingLog[];
  reminders: Reminder[];
  habits: Habit[];
  habitLogs: HabitLog[];
  hardDays: HardDayLog[];
  checkins: Checkin[];
  /** When the read began, in milliseconds. Writes that landed later are not in it. */
  readAt: number;
};

/** The same shape for a row of the server and for one still in the phone's queue. */
const mealLogRow = z
  .object({ meal_id: z.string(), local_date: z.string(), done: z.boolean() })
  .transform((row): MealLog => ({ mealId: row.meal_id, date: row.local_date, done: row.done }));

const shoppingLogRow = z
  .object({
    shopping_item_id: z.string(),
    week_start: z.string(),
    checked: z.boolean(),
    leftover: z.number().nullable(),
    paid_price: z.number().nullable(),
  })
  .transform((row): ShoppingLog => ({
    itemId: row.shopping_item_id,
    weekStart: row.week_start,
    checked: row.checked,
    leftover: row.leftover,
    paid: row.paid_price,
  }));

const reminderRow = z
  .object({ slot: z.enum(DAY_SLOTS), time: z.string(), enabled: z.boolean() })
  .transform((row): Reminder => ({ ...row, time: row.time.slice(0, 5) }));

const habitLogRow = z
  .object({
    habit_id: z.string(),
    local_date: z.string(),
    count: z.number(),
    version: z.number().nullish(),
  })
  .transform((row): HabitLog => ({
    habitId: row.habit_id,
    date: row.local_date,
    count: row.count,
    version: row.version ?? null,
  }));

const rating = z.number().nullable();

const checkinRow = z
  .object({
    week_start: z.string(),
    energy: rating,
    sleep: rating,
    mood: rating,
    libido: rating,
  })
  .transform(({ week_start, ...row }): Checkin => ({ weekStart: week_start, ...row }));

const hardDayRow = z
  .object({
    local_date: z.string(),
    done: z.array(z.enum(SMALL_THINGS)),
    cancelled_at: z.string().nullable(),
  })
  .transform((row): HardDayLog => ({
    date: row.local_date,
    done: row.done,
    cancelledAt: row.cancelled_at,
  }));

const FOOD_BUCKET = 'food-media';

/** How far back the marks are read: the month being summed and the one before it. */
const LOGS_DAYS = 62;

function rows<T>(result: { data: T[] | null; error: unknown }): T[] {
  if (result.error) {
    throw result.error;
  }
  return result.data ?? [];
}

function read<T>(schema: z.ZodType<T>, value: unknown, fallback: T): T {
  const parsed = schema.safeParse(value);
  return parsed.success ? parsed.data : fallback;
}

/** One read of the menu. Any part that fails fails the whole, so a gap never gets saved. */
async function fetchDiet(): Promise<Diet> {
  const readAt = Date.now();
  const since = addDays(localDateToday(), -LOGS_DAYS);

  const [
    phases,
    plans,
    meals,
    shopping,
    foods,
    mealLogs,
    shoppingLogs,
    reminders,
    habits,
    habitLogs,
    hardDays,
    checkins,
  ] = await Promise.all([
    supabase
      .from('programs')
      .select('id, starts_on, ends_on, status')
      .in('status', ['scheduled', 'active', 'completed'])
      .then(rows),
    supabase.from('meal_plans').select('*').then(rows),
    supabase.from('meals').select('*').order('position').then(rows),
    supabase.from('shopping_items').select('*').order('position').then(rows),
    supabase.from('foods').select('*').order('name').then(rows),
    supabase
      .from('meal_logs')
      .select('meal_id, local_date, done')
      .gte('local_date', since)
      .then(rows),
    supabase
      .from('shopping_logs')
      .select('shopping_item_id, week_start, checked, leftover, paid_price')
      .gte('week_start', since)
      .then(rows),
    supabase.from('meal_reminders').select('slot, time, enabled').then(rows),
    supabase
      .from('habits')
      .select('id, program_id, name, times_per_day_min, times_per_day_max, minutes')
      .order('position')
      .then(rows),
    // Every column, so the version comes along when the server has one.
    supabase.from('habit_logs').select('*').gte('local_date', since).then(rows),
    supabase
      .from('hard_days')
      .select('local_date, done, cancelled_at')
      .gte('local_date', since)
      .then(rows),
    supabase
      .from('weekly_checkins')
      .select('week_start, energy, sleep, mood, libido')
      .gte('week_start', since)
      .then(rows),
  ]);

  return {
    phases,
    plans: plans.map((plan) => ({
      id: plan.id,
      programId: plan.program_id,
      name: plan.name,
      notes: plan.notes,
      startDate: plan.start_date,
      startSlot: plan.start_slot,
      budget: plan.monthly_budget,
      shoppingWeekday: plan.shopping_weekday,
      cooked: read(recipeSchema, plan.cooked_reference, []),
      firstPurchase: read(firstPurchaseSchema.nullable(), plan.first_purchase, null),
      meals: meals
        .filter((meal) => meal.meal_plan_id === plan.id)
        .map((meal) => ({
          id: meal.id,
          weekday: meal.weekday,
          slot: meal.slot,
          title: meal.title,
          items: read(z.array(itemSchema), meal.items, []),
          why: meal.why,
          recipe: read(recipeSchema, meal.recipe, []),
          time: meal.time.slice(0, 5),
          imagePath: meal.image_path && `${USER_PHOTOS}:${meal.image_path}`,
          idea: read(ideaSchema.nullable(), meal.idea, null),
        })),
      shopping: shopping
        .filter((item) => item.meal_plan_id === plan.id)
        .map((item) => ({
          id: item.id,
          name: item.name,
          quantity: item.quantity,
          estimate: item.estimated_price,
        })),
    })),
    foods: foods.map((food) => ({
      slug: food.slug,
      name: food.name,
      nutrients: food.main_nutrients,
      why: food.why,
      tip: food.tip,
      imagePath: food.image_path && `${FOOD_BUCKET}:${food.image_path}`,
      credit: food.image_credit,
      sourceUrl: food.image_source_url,
    })),
    mealLogs: mealLogs.map((row) => mealLogRow.parse(row)),
    shoppingLogs: shoppingLogs.map((row) => shoppingLogRow.parse(row)),
    reminders: reminders.map((row) => reminderRow.parse(row)),
    habits: habits.map((row) => ({
      id: row.id,
      programId: row.program_id,
      name: row.name,
      times: row.times_per_day_max,
      min: row.times_per_day_min,
      minutes: row.minutes,
    })),
    habitLogs: habitLogs.map((row) => habitLogRow.parse(row)),
    hardDays: hardDays.map((row) => hardDayRow.parse(row)),
    checkins: checkins.map((row) => checkinRow.parse(row)),
    readAt,
  };
}

/** The dates marked as hard and not taken back. */
export function hardDates(diet: Diet): LocalDate[] {
  return diet.hardDays.filter((day) => !day.cancelledAt).map((day) => day.date);
}

const parsedRows = new WeakMap<object, unknown>();

/** A write is checked once: its payload never changes, and every new write lays them all again. */
function rowOf<T>(payload: SyncOperation['payload'], schema: z.ZodType<T>): T | null {
  if (!parsedRows.has(payload)) {
    const parsed = schema.safeParse(payload);
    parsedRows.set(payload, parsed.success ? parsed.data : null);
  }
  return parsedRows.get(payload) as T | null;
}

/** The rows of a read with what the phone wrote since laid over them, the last write winning. */
function lay<T>(
  saved: readonly T[],
  writes: readonly SyncOperation[],
  table: SyncTable,
  schema: z.ZodType<T>,
  key: (row: T) => string,
  over: (row: T, before: T | undefined) => T = (row) => row,
): T[] {
  const all = new Map(saved.map((row) => [key(row), row]));

  for (const write of writes) {
    const row = write.table === table ? rowOf(write.payload, schema) : null;
    if (row) {
      const at = key(row);
      all.set(at, over(row, all.get(at)));
    }
  }

  return Array.from(all.values());
}

export function liveDiet(diet: Diet, writes: readonly SyncOperation[]): Diet {
  return {
    ...diet,
    mealLogs: lay(
      diet.mealLogs,
      writes,
      'meal_logs',
      mealLogRow,
      (row) => `${row.mealId}:${row.date}`,
    ),
    shoppingLogs: lay(
      diet.shoppingLogs,
      writes,
      'shopping_logs',
      shoppingLogRow,
      (row) => `${row.itemId}:${row.weekStart}`,
    ),
    reminders: lay(diet.reminders, writes, 'meal_reminders', reminderRow, (row) => row.slot),
    hardDays: lay(diet.hardDays, writes, 'hard_days', hardDayRow, (row) => row.date),
    checkins: lay(diet.checkins, writes, 'weekly_checkins', checkinRow, (row) => row.weekStart),
    // What the phone writes carries no version, so the one that was read stays with it.
    habitLogs: lay(
      diet.habitLogs,
      writes,
      'habit_logs',
      habitLogRow,
      (row) => `${row.habitId}:${row.date}`,
      (row, before) => ({ ...row, version: before?.version ?? null }),
    ),
  };
}

let laid: { saved: Diet; writes: Writes; diet: Diet } | null = null;

/** Four places read the menu at once; the work of laying the writes is done for the first. */
function dietWith(saved: Diet, writes: Writes): Diet {
  if (laid?.saved !== saved || laid.writes !== writes) {
    laid = { saved, writes, diet: liveDiet(saved, writesSince(saved.readAt, writes)) };
  }
  return laid.diet;
}

/** The menu, live: a mark made without signal shows at once and is still there on reopening. */
export function useDiet(userId: string | undefined) {
  const writes = useMenuWrites();
  const query = useQuery({
    queryKey: ['diet', userId],
    enabled: Boolean(userId),
    queryFn: fetchDiet,
  });

  const saved = query.data;
  const diet = useMemo(() => (saved ? dietWith(saved, writes) : null), [saved, writes]);

  return { diet, isLoading: isWaiting(query), isError: query.isError, refetch: query.refetch };
}
