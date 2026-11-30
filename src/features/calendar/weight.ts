/** The range the database accepts. Anything outside it would be refused and block the queue. */
export const WEIGHT_MIN_KG = 20;
export const WEIGHT_MAX_KG = 400;

export type WeightInput =
  | { kind: 'empty' }
  | { kind: 'valid'; kg: number }
  | { kind: 'invalid' };

/**
 * Reads what was typed in the weight field once it is confirmed, never keystroke by
 * keystroke: "7" on the way to "78" is not a weighing.
 */
export function parseWeight(text: string): WeightInput {
  const clean = text.trim().replace(',', '.');

  if (clean === '') {
    return { kind: 'empty' };
  }

  if (!/^\d+(\.\d*)?$/.test(clean)) {
    return { kind: 'invalid' };
  }

  // The column keeps two decimals, so the value shown is the value stored.
  const kg = Math.round(Number(clean) * 100) / 100;

  if (!Number.isFinite(kg) || kg < WEIGHT_MIN_KG || kg > WEIGHT_MAX_KG) {
    return { kind: 'invalid' };
  }

  return { kind: 'valid', kg };
}
