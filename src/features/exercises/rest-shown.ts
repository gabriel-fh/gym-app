/**
 * The rest the movement screen shows. Opened from a workout, it is the one of the date's
 * week, which only the plan knows: while the plan is not on the phone, or was saved
 * before rests were kept, the screen shows none rather than the catalog's base rest,
 * which may not be that week's. Without a workout, the base rest is the only one there is.
 */
export function restShown(input: {
  fromWorkout: boolean;
  planned: { restSeconds?: number | null } | null;
  baseRest: number | null | undefined;
}): number | null {
  if (input.fromWorkout) {
    return input.planned?.restSeconds ?? null;
  }

  return input.baseRest ?? null;
}
