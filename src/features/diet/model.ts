import { phaseOn, type PhaseSpan } from '@/features/phase/schedule';
import {
  addDays,
  calendarWeek,
  daysBetween,
  isoWeekday,
  monthKey,
  type LocalDate,
} from '@/lib/local-date';

import { MEAL_SLOTS, type FirstPurchase, type Idea, type MealItem, type MealSlot } from './schema';

/** "HH:MM", on the clock of the phone. */
export type Clock = string;

export type Meal = {
  id: string;
  /** ISO weekday, 1 Monday to 7 Sunday. */
  weekday: number;
  slot: MealSlot;
  title: string;
  items: MealItem[];
  why: string;
  recipe: string[];
  time: Clock;
  /** The picture I took of the dish. */
  imagePath: string | null;
  idea: Idea | null;
};

export type ShoppingItem = { id: string; name: string; quantity: string; estimate: number };

export type MealPlan = {
  id: string;
  programId: string;
  name: string;
  notes: string | null;
  startDate: LocalDate;
  startSlot: MealSlot;
  budget: number | null;
  shoppingWeekday: number;
  cooked: string[];
  firstPurchase: FirstPurchase | null;
  meals: Meal[];
  shopping: ShoppingItem[];
};

export type Food = {
  slug: string;
  name: string;
  nutrients: string[];
  why: string;
  tip: string | null;
  imagePath: string | null;
  credit: string | null;
  sourceUrl: string | null;
};

export type ShoppingLog = {
  itemId: string;
  weekStart: LocalDate;
  checked: boolean;
  /** The share still at home, or null when it was never asked. */
  leftover: number | null;
  paid: number | null;
};

/**
 * The menu a date eats from: the one of the phase in force, or, when that phase has none,
 * the last phase before it that has one. Before any of them, the next one to start.
 */
export function planOn(
  phases: readonly PhaseSpan[],
  plans: readonly MealPlan[],
  date: LocalDate,
): MealPlan | null {
  const phase = phaseOn(phases, date);
  const own = phase ? plans.find((plan) => plan.programId === phase.id) : undefined;

  if (own) {
    return own;
  }

  const starts = new Map(phases.map((row) => [row.id, row.starts_on]));
  const dated = plans
    .flatMap((plan) => {
      const from = starts.get(plan.programId);
      return from ? [{ plan, from }] : [];
    })
    .sort((a, b) => a.from.localeCompare(b.from));

  return (
    dated.filter((row) => row.from <= date).pop()?.plan ??
    dated.find((row) => row.from > date)?.plan ??
    null
  );
}

/**
 * What a date eats, in the order of the clock. The plan can start in the middle of a day,
 * and the meals before that were never part of it: they are left out, not missed.
 */
export function mealsOn(plan: MealPlan, date: LocalDate): Meal[] {
  if (date < plan.startDate) {
    return [];
  }

  const weekday = isoWeekday(date);
  const first = date === plan.startDate ? MEAL_SLOTS.indexOf(plan.startSlot) : 0;

  return plan.meals
    .filter((meal) => meal.weekday === weekday && MEAL_SLOTS.indexOf(meal.slot) >= first)
    .sort((a, b) => MEAL_SLOTS.indexOf(a.slot) - MEAL_SLOTS.indexOf(b.slot));
}

export function minutesOf(time: Clock): number {
  const [hour, minute] = time.split(':').map(Number);
  return hour * 60 + minute;
}

/** How long after its hour a meal is still the one coming up. */
const STILL_ON_MIN = 120;

/**
 * The meal to put forward: the first one not eaten whose hour has not long gone. One
 * whose hour passed only stops being put forward; nothing says it was missed. The last
 * meal of the day has nothing after it to give way to, so it stays until it is eaten.
 */
export function nextMeal<T extends { time: Clock; done: boolean }>(
  meals: readonly T[],
  nowMinutes: number,
): T | null {
  const last = meals[meals.length - 1];

  return (
    meals.find((meal) => !meal.done && minutesOf(meal.time) + STILL_ON_MIN >= nowMinutes) ??
    (last && !last.done ? last : null)
  );
}

/** The shopping day that opens the week a date is in: that day itself, or the last one. */
export function shoppingWeekOf(date: LocalDate, shoppingWeekday: number): LocalDate {
  return addDays(date, -((isoWeekday(date) - shoppingWeekday + 7) % 7));
}

/** Whether a shopping week is the short one the first purchase covers. */
export function isFirstWeek(plan: MealPlan, weekStart: LocalDate): boolean {
  return (
    plan.firstPurchase !== null &&
    shoppingWeekOf(plan.firstPurchase.date, plan.shoppingWeekday) === weekStart
  );
}

/** The shopping week the list shows: this one, or the first when the plan is still ahead. */
export function listWeekOn(plan: MealPlan, date: LocalDate): LocalDate {
  const from = plan.firstPurchase?.date ?? plan.startDate;
  return shoppingWeekOf(date < from ? from : date, plan.shoppingWeekday);
}

const UNIT = /^([\d.,]+)\s*(.*)$/;

/** A package bought whole: half a cabbage left still asks for a cabbage or for none. */
export function canHalve(quantity: string): boolean {
  const [, number, unit] = quantity.match(UNIT) ?? [];
  return number !== undefined && (Number(number) !== 1 || /^(kg|L)$/.test(unit));
}

function written(value: number): string {
  return String(Math.round(value * 100) / 100).replace('.', ',');
}

/** The quantity still to buy. Units are counted whole, and under a kilo is read in grams. */
export function scaleQuantity(quantity: string, share: number): string {
  const [, number, unit] = quantity.match(UNIT) ?? [];

  if (number === undefined || share === 1) {
    return quantity;
  }

  const value = Number(number.replace(',', '.')) * share;

  if (unit === 'kg' && value < 1) {
    return `${written(value * 1000)} g`;
  }

  return /^(kg|g|ml|L)$/.test(unit)
    ? `${written(value)} ${unit}`
    : `${Math.ceil(value)} ${unit}`.trim();
}

export type ShoppingRow = {
  item: ShoppingItem;
  quantity: string;
  estimate: number;
  checked: boolean;
  paid: number | null;
};

/** The list of a week: what the week needs, less what was still at home. */
export function shoppingRows(
  plan: MealPlan,
  logs: readonly ShoppingLog[],
  weekStart: LocalDate,
): ShoppingRow[] {
  const first = isFirstWeek(plan, weekStart) ? plan.firstPurchase : null;
  const whole = plan.shopping.reduce((sum, item) => sum + item.estimate, 0);
  const byItem = new Map(
    logs.filter((log) => log.weekStart === weekStart).map((log) => [log.itemId, log]),
  );

  return plan.shopping.flatMap((item) => {
    const log = byItem.get(item.id);
    const bought = first?.items.find((row) => row.name === item.name);

    if (first && !bought) {
      return [];
    }

    const share = first ? 1 : 1 - (log?.leftover ?? 0);
    if (share <= 0) {
      return [];
    }

    return [
      {
        item,
        quantity: bought?.quantity ?? scaleQuantity(item.quantity, share),
        // The first purchase only has a total, so each item takes its usual share of it.
        estimate:
          first && whole > 0
            ? (first.estimated_total * item.estimate) / whole
            : item.estimate * share,
        checked: log?.checked ?? false,
        paid: log?.paid ?? null,
      },
    ];
  });
}

/** Whether the week was already told what was left at home. */
export function leftoversAsked(logs: readonly ShoppingLog[], weekStart: LocalDate): boolean {
  return logs.some((log) => log.weekStart === weekStart && log.leftover !== null);
}

/** What a set of rows comes to: the estimate of all, and what was paid for the bought ones. */
export function shoppingTotals(rows: readonly ShoppingRow[]): { estimate: number; paid: number } {
  return {
    estimate: rows.reduce((sum, row) => sum + row.estimate, 0),
    paid: rows.reduce((sum, row) => sum + (row.checked ? (row.paid ?? 0) : 0), 0),
  };
}

/**
 * What the month spent: every item bought in it, by the price paid or, with none written
 * down, by the estimate. A week counts in the month of the day it was bought on.
 */
export function monthSpent(
  plans: readonly MealPlan[],
  logs: readonly ShoppingLog[],
  month: string,
): number {
  let spent = 0;

  for (const plan of plans) {
    const own = new Set(plan.shopping.map((item) => item.id));
    const mine = logs.filter((log) => own.has(log.itemId));

    for (const weekStart of new Set(mine.map((log) => log.weekStart))) {
      const first = isFirstWeek(plan, weekStart) ? plan.firstPurchase : null;

      if (monthKey(first?.date ?? weekStart) === month) {
        for (const row of shoppingRows(plan, mine, weekStart)) {
          spent += row.checked ? (row.paid ?? row.estimate) : 0;
        }
      }
    }
  }

  return spent;
}

/** The days the first purchase is due on, or the weekly one. */
export function isShoppingDay(plan: MealPlan, date: LocalDate): boolean {
  if (plan.firstPurchase && date <= plan.firstPurchase.date) {
    return date === plan.firstPurchase.date;
  }

  return date >= plan.startDate && isoWeekday(date) === plan.shoppingWeekday;
}

/** Sunday to Saturday around a date. */
export function menuWeek(date: LocalDate): LocalDate[] {
  return calendarWeek(date);
}

/** The first day the plan holds from the morning on. The routine starts there. */
export function firstWholeDay(plan: MealPlan): LocalDate {
  return plan.startSlot === MEAL_SLOTS[0] ? plan.startDate : addDays(plan.startDate, 1);
}

const EASY_WALK_MIN = 20;
const WALK_MIN = 30;

/** The walk is shorter over the first seven whole days of the plan. */
export function walkMinutes(plan: MealPlan, date: LocalDate): number {
  const elapsed = daysBetween(firstWholeDay(plan), date);
  return elapsed >= 0 && elapsed < 7 ? EASY_WALK_MIN : WALK_MIN;
}
