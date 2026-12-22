import { useQuery } from '@tanstack/react-query';
import { useMemo } from 'react';
import { z } from 'zod';

import type { PhaseSpan } from '@/features/phase/schedule';
import { addDays, localDateToday, type LocalDate } from '@/lib/local-date';
import { supabase } from '@/lib/supabase';
import { writesSince, type SyncOperation, type SyncTable } from '@/lib/sync-queue';
import { useWrites } from '@/lib/use-writes';

import type { Food, MealPlan, ShoppingLog } from './model';
import { firstPurchaseSchema, ideaSchema, itemSchema, recipeSchema } from './schema';

export type MealLog = { mealId: string; date: LocalDate; done: boolean };

/** Everything the Dieta tab reads, whole, so any day opens from the saved copy. */
export type Diet = {
  phases: PhaseSpan[];
  plans: MealPlan[];
  foods: Food[];
  mealLogs: MealLog[];
  shoppingLogs: ShoppingLog[];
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

const FOOD_BUCKET = 'food-media';
/** Photos of mine, which no other account can read. */
export const DISH_BUCKET = 'user-photos';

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

  const [phases, plans, meals, shopping, foods, mealLogs, shoppingLogs] = await Promise.all([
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
          imagePath: meal.image_path && `${DISH_BUCKET}:${meal.image_path}`,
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
    readAt,
  };
}

/** The rows of a read with what the phone wrote since laid over them, the last write winning. */
function lay<T>(
  saved: readonly T[],
  writes: readonly SyncOperation[],
  table: SyncTable,
  schema: z.ZodType<T>,
  key: (row: T) => string,
): T[] {
  const all = new Map(saved.map((row) => [key(row), row]));

  for (const write of writes) {
    const parsed = write.table === table ? schema.safeParse(write.payload) : null;
    if (parsed?.success) {
      all.set(key(parsed.data), parsed.data);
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
  };
}

/** The menu, live: a mark made without signal shows at once and is still there on reopening. */
export function useDiet(userId: string | undefined) {
  const writes = useWrites();
  const query = useQuery({
    queryKey: ['diet', userId],
    enabled: Boolean(userId),
    queryFn: fetchDiet,
  });

  const saved = query.data;
  const diet = useMemo(
    () => (saved ? liveDiet(saved, writesSince(saved.readAt, writes)) : null),
    [saved, writes],
  );

  return { diet, isLoading: query.isLoading, isError: query.isError, refetch: query.refetch };
}
