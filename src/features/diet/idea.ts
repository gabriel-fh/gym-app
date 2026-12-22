import type { QueryClient } from '@tanstack/react-query';

import { supabase } from '@/lib/supabase';

import type { Meal } from './model';
import { ideaSchema, type Idea } from './schema';
import type { Diet } from './use-diet';

/** Past this the saved recipe is the better answer to someone at the stove. */
const PATIENCE_MS = 45_000;

/** Another way to make a meal, from the same AI as the Coach. Throws on any failure. */
export async function askIdea(mealId: string): Promise<Idea> {
  const { data, error } = await supabase.functions.invoke<{ idea?: unknown }>('meal-idea', {
    body: { mealId },
    signal: AbortSignal.timeout(PATIENCE_MS),
  });

  if (error) {
    throw error;
  }

  return ideaSchema.parse(data?.idea);
}

/** Writes a change the server already has into the menu on the phone. */
export function patchMeal(
  client: QueryClient,
  userId: string,
  mealId: string,
  change: Partial<Pick<Meal, 'idea' | 'imagePath'>>,
): void {
  client.setQueryData<Diet>(
    ['diet', userId],
    (diet) =>
      diet && {
        ...diet,
        plans: diet.plans.map((plan) => ({
          ...plan,
          meals: plan.meals.map((meal) => (meal.id === mealId ? { ...meal, ...change } : meal)),
        })),
      },
  );
}
