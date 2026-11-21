/**
 * The rest between sets, as state rather than as a running count. Everything is
 * derived from `endsAt`, an instant on the wall clock, so the rest survives the
 * app being backgrounded, killed or reopened, and nothing drifts because an
 * interval was missed.
 *
 * Once the rest is over the timer keeps counting, upward, until the next set is
 * logged: how far past the planned rest I went is information, not an error.
 */

export type RestState =
  | { status: 'idle' }
  | {
      status: 'running';
      /** Wall-clock instant the rest ends, in milliseconds. */
      endsAt: number;
      /** What the phase asked for, kept so an adjustment can be read against it. */
      plannedSeconds: number;
      /** The scheduled notification, so it can be cancelled or replaced. */
      notificationId: string | null;
      /**
       * The exercise whose rest this is. One rest runs at a time, and it belongs to the
       * block that started it: every block counting down at once is every block lying.
       */
      exerciseId: string | null;
    };

export type RestReading = {
  /** Negative once the rest is over and the timer is counting up. */
  remainingSeconds: number;
  overrunSeconds: number;
  done: boolean;
};

/** Neither end of the range is useful: a rest is at least a breath and at most ten minutes. */
export const MIN_REST_SECONDS = 0;
export const MAX_REST_SECONDS = 600;

export const ADJUST_STEP_SECONDS = 15;

export function startRest(
  plannedSeconds: number,
  now: number,
  notificationId: string | null = null,
  exerciseId: string | null = null,
): RestState {
  const seconds = clampRest(plannedSeconds);

  return {
    status: 'running',
    endsAt: now + seconds * 1000,
    plannedSeconds: seconds,
    notificationId,
    exerciseId,
  };
}

export function clampRest(seconds: number): number {
  if (!Number.isFinite(seconds)) {
    return MIN_REST_SECONDS;
  }

  return Math.min(MAX_REST_SECONDS, Math.max(MIN_REST_SECONDS, Math.round(seconds)));
}

/**
 * Moves the end of the rest. The floor is the current instant: taking time off an
 * almost-finished rest ends it, it never pushes it into the past.
 */
export function adjustRest(state: RestState, deltaSeconds: number, now: number): RestState {
  if (state.status !== 'running') {
    return state;
  }

  const endsAt = Math.max(now, state.endsAt + deltaSeconds * 1000);

  return { ...state, endsAt };
}

/**
 * Buys more rest from this instant. It differs from `adjustRest`, which moves the end
 * the phase planned: once the alarm has gone off the planned end is in the past, and
 * thirty seconds more has to mean thirty seconds from now, not thirty from then.
 */
export function extendRest(state: RestState, seconds: number, now: number): RestState {
  if (state.status !== 'running') {
    return state;
  }

  return { ...state, endsAt: Math.max(now, state.endsAt) + seconds * 1000 };
}

export function skipRest(): RestState {
  return { status: 'idle' };
}

export function read(state: RestState, now: number): RestReading {
  if (state.status !== 'running') {
    return { remainingSeconds: 0, overrunSeconds: 0, done: true };
  }

  const remaining = Math.round((state.endsAt - now) / 1000);

  return {
    remainingSeconds: Math.max(0, remaining),
    overrunSeconds: Math.max(0, -remaining),
    done: remaining <= 0,
  };
}

/**
 * A device whose clock jumped forward lands past the end, which is correct; one
 * whose clock jumped backward would otherwise sit on a rest that never ends, so
 * a rest further out than the longest allowed is treated as finished.
 */
export function isClockImplausible(state: RestState, now: number): boolean {
  if (state.status !== 'running') {
    return false;
  }

  return state.endsAt - now > MAX_REST_SECONDS * 1000;
}

/** mm:ss, always two digits, for a face read from a metre away. */
export function formatClock(totalSeconds: number): string {
  const safe = Math.max(0, Math.round(totalSeconds));
  const minutes = Math.floor(safe / 60);
  const seconds = safe % 60;

  return `${minutes.toString().padStart(2, '0')}:${seconds.toString().padStart(2, '0')}`;
}
