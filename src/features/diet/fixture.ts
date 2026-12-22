import { readFileSync } from 'node:fs';
import path from 'node:path';

import type { Food, MealPlan } from './model';
import { MEAL_SLOTS } from './schema';

const file = path.join(__dirname, '..', '..', '..', 'supabase', 'seed', 'diet', 'phase-1.json');
export const menu = JSON.parse(readFileSync(file, 'utf8'));

/** The foods an item names, by the word that names them, as the seed finds them. */
function namedIn(text: string): string[] {
  const words = { ovo: 'ovo', folhas: 'folhas', repolho: 'repolho', frango: 'frango' };
  return menu.foods
    .filter(({ slug, name }: { slug: string; name: string }) =>
      text.toLowerCase().includes(words[slug as keyof typeof words] ?? name.toLowerCase()),
    )
    .map(({ slug }: { slug: string }) => slug);
}

export const foods: Food[] = menu.foods.map(
  (food: { slug: string; name: string; main_nutrients: string[]; why: string; tip: string }) => ({
    slug: food.slug,
    name: food.name,
    nutrients: food.main_nutrients,
    why: food.why,
    tip: food.tip,
    imagePath: null,
    credit: null,
    sourceUrl: null,
  }),
);

/** For tests: the menu of Phase 1 as the app holds it, read from the file the seed sends. */
export const plan: MealPlan = {
  id: 'plan',
  programId: 'phase-1',
  name: menu.name,
  notes: menu.notes,
  startDate: menu.start_date,
  startSlot: menu.start_slot,
  budget: menu.monthly_budget,
  shoppingWeekday: menu.shopping_weekday,
  cooked: menu.cooked_reference,
  firstPurchase: {
    ...menu.first_purchase,
    items: menu.shopping.map((item: { name: string }) => ({ name: item.name, quantity: '1' })),
  },
  meals: [1, 2, 3, 4, 5, 6, 7].flatMap((weekday) =>
    MEAL_SLOTS.map((slot) => {
      const meal = menu.days[weekday][slot] ?? menu.every_day[slot];
      return {
        id: `${weekday}-${slot}`,
        weekday,
        slot,
        title: meal.title,
        items: meal.items.map((text: string) => ({ text, foods: namedIn(text) })),
        why: meal.why,
        recipe: meal.recipe,
        time: menu.times[slot],
        imagePath: null,
        idea: null,
      };
    }),
  ),
  shopping: menu.shopping.map(
    (item: { name: string; quantity: string; estimated_price: number }) => ({
      id: item.name,
      name: item.name,
      quantity: item.quantity,
      estimate: item.estimated_price,
    }),
  ),
};
