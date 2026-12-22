import { readFileSync } from 'node:fs';
import path from 'node:path';

import {
  canHalve,
  isFirstWeek,
  isShoppingDay,
  leftoversAsked,
  listWeekOn,
  mealsOn,
  menuWeek,
  monthSpent,
  nextMeal,
  planOn,
  scaleQuantity,
  shoppingRows,
  shoppingTotals,
  shoppingWeekOf,
  walkMinutes,
  type MealPlan,
  type ShoppingLog,
} from './model';
import { MEAL_SLOTS } from './schema';

const file = path.join(__dirname, '..', '..', '..', 'supabase', 'seed', 'diet', 'phase-1.json');
const menu = JSON.parse(readFileSync(file, 'utf8'));

/** The menu of Phase 1 as the app holds it, read from the file the seed sends. */
const plan: MealPlan = {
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
        items: [],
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

const log = (itemId: string, weekStart: string, change: Partial<ShoppingLog> = {}) => ({
  itemId,
  weekStart,
  checked: true,
  leftover: null,
  paid: null,
  ...change,
});

describe('the menu of a day', () => {
  it('starts on the dinner of 22/12 and has no meal before it', () => {
    expect(mealsOn(plan, '2026-12-21')).toEqual([]);
    expect(mealsOn(plan, '2026-12-22').map((meal) => meal.title)).toEqual([
      'Ovos cozidos com batata-doce',
    ]);
  });

  it('has the four meals, in order, on every day after', () => {
    for (let day = 23; day <= 31; day += 1) {
      expect(mealsOn(plan, `2026-12-${day}`).map((meal) => meal.slot)).toEqual([...MEAL_SLOTS]);
    }
  });

  it('runs its week from Sunday to Saturday', () => {
    const week = menuWeek('2026-12-22');
    expect([week[0], week[6]]).toEqual(['2026-12-20', '2026-12-26']);
  });
});

describe('the menu of a phase', () => {
  const phase = (id: string, starts_on: string, ends_on: string) => ({
    id,
    starts_on,
    ends_on,
    status: 'scheduled' as const,
  });
  const one = phase('phase-1', '2026-12-18', '2027-01-28');
  const two = phase('phase-2', '2027-01-29', '2027-03-11');

  it('changes with the phase', () => {
    const other = { ...plan, id: 'other', programId: 'phase-2' };
    expect(planOn([one, two], [plan, other], '2027-01-28')?.id).toBe('plan');
    expect(planOn([one, two], [plan, other], '2027-01-29')?.id).toBe('other');
  });

  it('stays the last one when the new phase has none', () => {
    expect(planOn([one, two], [plan], '2027-02-10')?.id).toBe('plan');
  });

  it('is nothing when no phase has one', () => {
    expect(planOn([one, two], [], '2027-02-10')).toBeNull();
  });
});

describe('the next meal', () => {
  const meals = mealsOn(plan, '2026-12-23').map((meal) => ({ ...meal, done: false }));

  it('is the first not eaten whose hour is not long gone', () => {
    expect(nextMeal(meals, 6 * 60)?.slot).toBe('breakfast');
    expect(nextMeal(meals, 11 * 60)?.slot).toBe('lunch');
    expect(nextMeal(meals, 13 * 60)?.slot).toBe('lunch');
    expect(nextMeal(meals, 23 * 60)).toBeNull();
  });

  it('moves on once it is eaten', () => {
    const eaten = meals.map((meal) => ({ ...meal, done: meal.slot === 'lunch' }));
    expect(nextMeal(eaten, 12 * 60)?.slot).toBe('snack');
  });
});

describe('the shopping week', () => {
  it('opens on Saturday', () => {
    expect(shoppingWeekOf('2026-12-26', 6)).toBe('2026-12-26');
    expect(shoppingWeekOf('2026-12-25', 6)).toBe('2026-12-19');
    expect(shoppingWeekOf('2027-01-01', 6)).toBe('2026-12-26');
  });

  it('is the first purchase until the Friday before', () => {
    expect(isFirstWeek(plan, listWeekOn(plan, '2026-12-22'))).toBe(true);
    expect(isFirstWeek(plan, listWeekOn(plan, '2026-12-25'))).toBe(true);
    expect(isFirstWeek(plan, listWeekOn(plan, '2026-12-26'))).toBe(false);
  });

  it('asks for shopping on 22/12 and on Saturdays', () => {
    const days = Array.from({ length: 14 }, (_, index) => 20 + index)
      .map((day) => (day > 31 ? `2027-01-0${day - 31}` : `2026-12-${day}`))
      .filter((date) => isShoppingDay(plan, date));
    expect(days).toEqual(['2026-12-22', '2026-12-26', '2027-01-02']);
  });
});

describe('the shopping list', () => {
  it('has 11 items that come to R$ 114', () => {
    const rows = shoppingRows(plan, [], '2026-12-26');
    expect(rows).toHaveLength(11);
    expect(shoppingTotals(rows).estimate).toBe(114);
  });

  it('comes to the total of the first purchase on the first week', () => {
    const rows = shoppingRows(plan, [], '2026-12-19');
    expect(rows).toHaveLength(11);
    expect(shoppingTotals(rows).estimate).toBeCloseTo(90);
  });

  it('drops what is all at home and halves what is half', () => {
    const logs = [
      log('Feijão', '2026-12-26', { checked: false, leftover: 1 }),
      log('Peito de frango', '2026-12-26', { checked: false, leftover: 0.5 }),
      log('Ovos', '2026-12-26', { checked: false, leftover: 0 }),
    ];
    const rows = shoppingRows(plan, logs, '2026-12-26');

    expect(rows.map((row) => row.item.name)).not.toContain('Feijão');
    expect(rows[0]).toMatchObject({ quantity: '600 g', estimate: 11.5 });
    expect(rows[1]).toMatchObject({ quantity: '21 unidades', estimate: 25 });
    expect(leftoversAsked(logs, '2026-12-26')).toBe(true);
    expect(leftoversAsked(logs, '2027-01-02')).toBe(false);
  });

  it('starts the marks over each week and keeps the old ones', () => {
    const logs = [log('Ovos', '2026-12-26')];
    expect(shoppingRows(plan, logs, '2026-12-26')[1].checked).toBe(true);
    expect(shoppingRows(plan, logs, '2027-01-02')[1].checked).toBe(false);
  });

  it('writes a smaller quantity the way it is bought', () => {
    expect(scaleQuantity('21 unidades', 0.5)).toBe('11 unidades');
    expect(scaleQuantity('3 L', 0.5)).toBe('1,5 L');
    expect(scaleQuantity('1,5 kg', 0.5)).toBe('750 g');
    expect(canHalve('1 unidade')).toBe(false);
    expect(canHalve('1 maço')).toBe(false);
    expect(canHalve('1 kg')).toBe(true);
  });
});

describe('the spending of a month', () => {
  it('takes the price paid, or the estimate when none was written', () => {
    const logs = [
      log('Ovos', '2026-12-26', { paid: 23.9 }),
      log('Leite', '2026-12-26'),
      log('Arroz', '2026-12-26', { checked: false, paid: 9 }),
      log('Ovos', '2027-01-02', { paid: 20 }),
    ];
    expect(monthSpent([plan], logs, '2026-12')).toBeCloseTo(39.9);
    expect(monthSpent([plan], logs, '2027-01')).toBeCloseTo(20);
  });

  it('counts the first purchase in the month it was made', () => {
    const logs = plan.shopping.map((item) => log(item.id, '2026-12-19'));
    expect(monthSpent([plan], logs, '2026-12')).toBeCloseTo(90);
  });
});

it('walks 20 minutes from 23/12 to 29/12 and 30 after', () => {
  expect(walkMinutes(plan, '2026-12-23')).toBe(20);
  expect(walkMinutes(plan, '2026-12-29')).toBe(20);
  expect(walkMinutes(plan, '2026-12-30')).toBe(30);
});
