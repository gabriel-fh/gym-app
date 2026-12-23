import type { MealItem } from './schema';

/** The words under a picture: how much in the first line, of what in the second. */
export type Portion = { amount: string; name: string };

const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

/** "150 g de frango" is an amount of a food; "3 ovos" is all amount; "repolho cru" has none. */
export function portionOf(text: string): Portion {
  const [, amount, food] = text.match(/^(\d\S*(?:\s+\S+)?)\s+de\s+(.+)$/) ?? [];

  if (amount && food) {
    return { amount, name: food };
  }
  if (/^\d/.test(text)) {
    return { amount: text, name: '' };
  }

  const [first, ...rest] = text.split(' ');
  return { amount: capital(first), name: rest.join(' ') };
}

/** Raw grams a unit and a side dish stand for. They size a picture and are never shown. */
const UNIT_GRAMS = 50;
const SIDE_GRAMS = 80;

/**
 * How wide a picture is beside the others. It follows the square root of the weight, so
 * the larger portion is seen as larger and the smallest one is still a picture.
 */
export function shareOf(text: string): number {
  const [, number, unit] = text.match(/^([\d.,]+)\s*(kg|g|ml|l)?\b/i) ?? [];
  const value = Number(number?.replace(',', '.'));

  if (!number || !Number.isFinite(value) || value <= 0) {
    return Math.sqrt(SIDE_GRAMS);
  }

  const grams = !unit
    ? Math.max(value * UNIT_GRAMS, 2 * UNIT_GRAMS)
    : /^(kg|l)$/i.test(unit)
      ? value * 1000
      : value;

  return Math.sqrt(grams);
}

/** The items of a meal in one sentence, for whoever hears the screen. */
export function itemsText(items: readonly MealItem[]): string {
  return items.map((item) => item.text).join(', ');
}
