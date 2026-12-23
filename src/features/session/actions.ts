import { adjustRest, extendRest, skipRest, startRest, type RestState } from './rest-timer';
import {
  isComplete,
  setsDone,
  type SessionDraft,
  type SessionExercise,
  type SetLog,
} from './model';

/**
 * Every change the session screen can make, as a function from one draft to the next.
 * None of it touches storage, the clock or the notification service, so the rules can
 * be read and tested on their own: the store wires the side effects around them.
 */

/** Two taps inside this window are one tap. The button is large and gloves are clumsy. */
export const DOUBLE_TAP_GUARD_MS = 700;

export type NextSet = {
  setNumber: number;
  /** `null` unless the exercise is done one side at a time. */
  side: 'left' | 'right' | null;
};

/**
 * What the next press of "Série feita" records. An exercise done per side owes a left
 * and a right before the set number moves on, and the rest only starts once both are in.
 */
export function nextSet(exercise: SessionExercise): NextSet {
  if (!exercise.perSide) {
    return { setNumber: exercise.sets.length + 1, side: null };
  }

  const last = exercise.sets[exercise.sets.length - 1];

  if (last && last.side === 'left') {
    return { setNumber: last.setNumber, side: 'right' };
  }

  return { setNumber: setsDone(exercise) + 1, side: 'left' };
}

/**
 * What a tap on an exercise's rest row in the list records: a set, or one side of it, as
 * the phase asks for it. Nothing once every set asked for is in, or once the exercise was
 * closed by hand, until it is opened again: then the row only rests.
 */
export function plannedLog(exercise: SessionExercise): 'set' | 'left' | 'right' | null {
  if (exercise.status !== 'pending') {
    return null;
  }
  if (exercise.target.sets !== null && setsDone(exercise) >= exercise.target.sets) {
    return null;
  }
  if (!exercise.perSide) {
    return 'set';
  }
  return nextSet(exercise).side === 'right' ? 'right' : 'left';
}

/**
 * What the button of an exercise does from the list. A hold and a set to the maximum are
 * worth what came out of them, which the list has no way to ask, so it opens the exercise
 * instead of writing down a number nobody measured.
 */
export function listAction(exercise: SessionExercise): 'log' | 'open' | 'rest' | null {
  if (plannedLog(exercise) === null) {
    return (exercise.target.restSeconds ?? 0) > 0 ? 'rest' : null;
  }
  return exercise.tracking === 'reps' ? 'log' : 'open';
}

/**
 * True when the next set logged is the one that reaches what the phase asks for. An extra
 * set past it, even after an undo opened the exercise again, closes nothing.
 */
export function closesExercise(exercise: SessionExercise): boolean {
  if (exercise.status !== 'pending' || exercise.target.sets === null) {
    return false;
  }
  return closesTheSet(exercise) && setsDone(exercise) + 1 === exercise.target.sets;
}

/** True once both sides of the current set number are in, or for a plain exercise. */
export function closesTheSet(exercise: SessionExercise): boolean {
  return !exercise.perSide || nextSet(exercise).side === 'right';
}

function replace(
  draft: SessionDraft,
  exerciseId: string,
  change: (exercise: SessionExercise) => SessionExercise,
): SessionDraft {
  return {
    ...draft,
    exercises: draft.exercises.map((exercise) =>
      exercise.id === exerciseId ? change(exercise) : exercise,
    ),
  };
}

export type LogInput = {
  exerciseId: string;
  setId: string;
  /** Reps or seconds, whichever the exercise tracks. */
  value: number;
  addedLoadKg?: number | null;
  rir?: number | null;
  completedAt: string;
};

export function logSet(draft: SessionDraft, input: LogInput): SessionDraft {
  const exercise = draft.exercises.find((entry) => entry.id === input.exerciseId);

  if (!exercise || exercise.status === 'skipped') {
    return draft;
  }

  const next = nextSet(exercise);
  const byTime = exercise.tracking === 'time' || exercise.tracking === 'max_time';

  const set: SetLog = {
    id: input.setId,
    setNumber: next.setNumber,
    side: next.side,
    reps: byTime ? null : input.value,
    seconds: byTime ? input.value : null,
    addedLoadKg: input.addedLoadKg ?? null,
    rir: input.rir ?? null,
    restPlannedSeconds: exercise.target.restSeconds,
    completedAt: input.completedAt,
  };

  return replace(draft, input.exerciseId, (entry) => {
    const sets = [...entry.sets, set];
    const withSet = { ...entry, sets };

    return isComplete(withSet) ? { ...withSet, status: 'done' as const } : withSet;
  });
}

/** The most recent set of one exercise, the one Undo on its screen takes back. */
export function lastSetOf(draft: SessionDraft, exerciseId: string): SetLog | null {
  const exercise = draft.exercises.find((entry) => entry.id === exerciseId);
  let latest: SetLog | null = null;

  for (const set of exercise?.sets ?? []) {
    if (!latest || set.completedAt >= latest.completedAt) {
      latest = set;
    }
  }

  return latest;
}

/**
 * Takes back the most recent set of the exercise on screen, never one of another
 * exercise logged later. An exercise that had been closed by it opens again.
 */
export function undoLastSet(draft: SessionDraft, exerciseId: string): SessionDraft {
  const latest = lastSetOf(draft, exerciseId);

  if (!latest) {
    return draft;
  }

  return replace(draft, exerciseId, (entry) => ({
    ...entry,
    status: 'pending',
    sets: entry.sets.filter((set) => set.id !== latest.id),
  }));
}

export function editSet(
  draft: SessionDraft,
  exerciseId: string,
  setId: string,
  change: Partial<Pick<SetLog, 'reps' | 'seconds' | 'addedLoadKg' | 'rir'>>,
): SessionDraft {
  return replace(draft, exerciseId, (entry) => ({
    ...entry,
    sets: entry.sets.map((set) => (set.id === setId ? { ...set, ...change } : set)),
  }));
}

/**
 * The same load on every set of an exercise that is already in. The load belongs to the
 * exercise far more often than to the set: it is the vest, the plate or the band worn
 * for all of them, and it is remembered after the fact, when the weight was logged
 * wrong or not at all. A single set that really differs is still corrected on its own.
 */
export function setLoadOn(
  draft: SessionDraft,
  exerciseId: string,
  addedLoadKg: number | null,
): SessionDraft {
  return replace(draft, exerciseId, (entry) => ({
    ...entry,
    sets: entry.sets.map((set) => ({ ...set, addedLoadKg })),
  }));
}

/** What the movement shows after I put a picture of mine in, or took it back out. */
export type ImageChange = {
  imagePath: string | null;
  ownAnimationPath: string | null;
  ownImage: boolean;
};

export function setImage(
  draft: SessionDraft,
  exerciseId: string,
  change: ImageChange,
): SessionDraft {
  return replace(draft, exerciseId, (entry) => ({ ...entry, ...change, imageUrl: null }));
}

export function writeNote(draft: SessionDraft, exerciseId: string, note: string): SessionDraft {
  return replace(draft, exerciseId, (entry) => ({ ...entry, note }));
}

export function skipExercise(
  draft: SessionDraft,
  exerciseId: string,
  reason: string | null,
): SessionDraft {
  return replace(draft, exerciseId, (entry) => ({
    ...entry,
    status: 'skipped',
    skipReason: reason,
  }));
}

/**
 * Closes an exercise by hand, whatever its sets say. A day where the bar was slippery
 * and four sets was the honest answer is still a day that was done, and the count that
 * was logged stays exactly as it was logged.
 */
export function markExerciseDone(draft: SessionDraft, exerciseId: string): SessionDraft {
  return replace(draft, exerciseId, (entry) => ({ ...entry, status: 'done', skipReason: null }));
}

export function resumeExercise(draft: SessionDraft, exerciseId: string): SessionDraft {
  return replace(draft, exerciseId, (entry) => ({
    ...entry,
    status: 'pending',
    skipReason: null,
  }));
}

/**
 * The exercise the screen should be showing. The one in hand stays in hand while it
 * still owes sets; otherwise the first one still pending takes over, in phase order.
 */
export function currentExercise(draft: SessionDraft): SessionExercise | null {
  const held = draft.exercises[draft.currentIndex];

  if (held && held.status === 'pending' && !isComplete(held)) {
    return held;
  }

  return draft.exercises.find((entry) => entry.status === 'pending' && !isComplete(entry)) ?? null;
}

/**
 * The exercise the list puts in front: the one resting, or else the one the last set went
 * to, while it still owes sets. Done out of order, it stays there until it is finished.
 */
export function exerciseInHand(draft: SessionDraft): SessionExercise | null {
  const restingId = draft.rest.status === 'running' ? draft.rest.exerciseId : null;
  let latest: SessionExercise | null = null;
  let at = '';

  for (const exercise of draft.exercises) {
    const last = lastSetOf(draft, exercise.id);

    if (last && last.completedAt >= at) {
      latest = exercise;
      at = last.completedAt;
    }
  }

  const held = [draft.exercises.find((entry) => entry.id === restingId), latest].find(
    (entry) => entry && entry.status === 'pending' && !isComplete(entry),
  );

  return held ?? currentExercise(draft);
}

export type SessionSections = {
  settled: SessionExercise[];
  current: SessionExercise | null;
  next: SessionExercise[];
};

/** The list in its three parts, each in the order the phase wrote it. */
export function sectionsOf(draft: SessionDraft): SessionSections {
  const current = exerciseInHand(draft);

  return {
    settled: draft.exercises.filter((entry) => entry.status !== 'pending'),
    current,
    next: draft.exercises.filter((entry) => entry.status === 'pending' && entry.id !== current?.id),
  };
}

export function focusExercise(draft: SessionDraft, exerciseId: string): SessionDraft {
  const index = draft.exercises.findIndex((entry) => entry.id === exerciseId);
  return index === -1 ? draft : { ...draft, currentIndex: index };
}

/** True once nothing is pending: every exercise is done or was skipped. */
export function isSessionComplete(draft: SessionDraft): boolean {
  return draft.exercises.every((entry) => entry.status !== 'pending' || isComplete(entry));
}

export type Progress = {
  setsDone: number;
  setsPlanned: number;
  exercisesDone: number;
  exercisesTotal: number;
};

export function progress(draft: SessionDraft): Progress {
  return draft.exercises.reduce<Progress>(
    (total, exercise) => ({
      setsDone: total.setsDone + setsDone(exercise),
      setsPlanned: total.setsPlanned + (exercise.target.sets ?? 0),
      exercisesDone: total.exercisesDone + (exercise.status === 'done' ? 1 : 0),
      exercisesTotal: total.exercisesTotal + 1,
    }),
    { setsDone: 0, setsPlanned: 0, exercisesDone: 0, exercisesTotal: 0 },
  );
}

export function withRest(draft: SessionDraft, rest: RestState): SessionDraft {
  return { ...draft, rest };
}

export function beginRest(
  draft: SessionDraft,
  seconds: number,
  now: number,
  notificationId: string | null,
  exerciseId: string | null,
  restId = '',
): SessionDraft {
  return withRest(draft, startRest(seconds, now, notificationId, exerciseId, restId));
}

export function nudgeRest(draft: SessionDraft, deltaSeconds: number, now: number): SessionDraft {
  return withRest(draft, adjustRest(draft.rest, deltaSeconds, now));
}

export function stretchRest(draft: SessionDraft, seconds: number, now: number): SessionDraft {
  return withRest(draft, extendRest(draft.rest, seconds, now));
}

export function endRest(draft: SessionDraft): SessionDraft {
  return withRest(draft, skipRest(draft.rest));
}

export function markWarmupDone(draft: SessionDraft): SessionDraft {
  return { ...draft, warmupDone: true };
}
