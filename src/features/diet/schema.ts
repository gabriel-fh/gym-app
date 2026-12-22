import { z } from 'zod';

/**
 * The shapes the menu keeps in jsonb. They come from the server and from the saved copy
 * on the phone, so both are read through here: a piece that does not fit is left empty
 * and the rest of the menu still opens.
 */

export const itemSchema = z.object({ text: z.string(), foods: z.array(z.string()).default([]) });

export const recipeSchema = z.array(z.string());

export const ideaSchema = z.object({
  steps: z.array(z.string()).min(1).max(6),
  minutes: z.number().int().positive(),
  at: z.string(),
});

export const firstPurchaseSchema = z.object({
  date: z.string(),
  covers: z.string(),
  estimated_total: z.number(),
  items: z.array(z.object({ name: z.string(), quantity: z.string() })),
});

export type MealItem = z.infer<typeof itemSchema>;
export type Idea = z.infer<typeof ideaSchema>;
export type FirstPurchase = z.infer<typeof firstPurchaseSchema>;

export const MEAL_SLOTS = ['breakfast', 'lunch', 'snack', 'dinner'] as const;
export type MealSlot = (typeof MEAL_SLOTS)[number];

/** Every line of the day that has an hour, and the shopping day's notice. */
export const DAY_SLOTS = [
  'wake',
  'breakfast',
  'walk',
  'lunch',
  'snack',
  'workout',
  'dinner',
  'sleep',
  'shopping',
] as const;
export type DaySlot = (typeof DAY_SLOTS)[number];

export function isMealSlot(slot: string): slot is MealSlot {
  return (MEAL_SLOTS as readonly string[]).includes(slot);
}

/** What a hard day asks for in place of the plan, as the database names each. */
export const SMALL_THINGS = ['eat', 'shower', 'walk'] as const;
export type SmallThing = (typeof SMALL_THINGS)[number];
