/**
 * A set held for time, counted as state rather than as a running number. Everything is
 * derived from `startedAt`, an instant on the wall clock, so the count survives the app
 * being backgrounded and nothing drifts because an interval was missed.
 *
 * It counts up, not down. The target is a mark it passes, because a hold often goes
 * past what the phase asked for and the set is worth what it really lasted; a countdown
 * would have to either lie at zero or run negative.
 */

export type HoldReading = {
  /** Whole seconds held so far. */
  seconds: number;
  /** The target was reached. */
  reached: boolean;
};

export function readHold(
  startedAt: number,
  now: number,
  targetSeconds: number | null,
): HoldReading {
  const seconds = Math.max(0, Math.floor((now - startedAt) / 1000));

  return {
    seconds,
    reached: targetSeconds !== null && targetSeconds > 0 && seconds >= targetSeconds,
  };
}
