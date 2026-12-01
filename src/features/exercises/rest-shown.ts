/**
 * The rest the movement screen shows. Opened from a workout, it is the one of the date's
 * week, which only the plan knows; a plan saved before rests were kept shows none until
 * it is read again, because the catalog's base rest may not be that week's. Without a
 * workout to go by, the base rest is the only one there is.
 */
export function restShown(
  planned: { restSeconds?: number | null } | null,
  baseRest: number | null | undefined,
): number | null {
  if (planned) {
    return planned.restSeconds ?? null;
  }

  return baseRest ?? null;
}
