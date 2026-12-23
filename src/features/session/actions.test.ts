import {
  closesTheSet,
  currentExercise,
  editSet,
  isSessionComplete,
  logSet,
  closesExercise,
  exerciseInHand,
  listAction,
  nextSet,
  plannedLog,
  progress,
  sectionsOf,
  setLoadOn,
  skipExercise,
  undoLastSet,
} from './actions';
import { buildDraft, type DraftContext, type WorkoutExerciseRow } from './build-draft';
import type { SessionDraft, SessionExercise } from './model';

function row(
  id: string,
  position: number,
  overrides: Partial<WorkoutExerciseRow> = {},
  exercise: Partial<WorkoutExerciseRow['exercise']> = {},
): WorkoutExerciseRow {
  return {
    id: `pwe-${id}`,
    exercise_id: `ex-${id}`,
    position,
    sets: 3,
    reps_min: 8,
    reps_max: 12,
    seconds_min: null,
    seconds_max: null,
    rest_seconds: 90,
    rir_target: null,
    tempo: null,
    notes: null,
    ...overrides,
    exercise: {
      id: `ex-${id}`,
      name: `Exercício ${id}`,
      cues: [],
      tracking: 'reps',
      per_side: false,
      ...exercise,
    },
  };
}

function context(overrides: Partial<DraftContext> = {}): DraftContext {
  return {
    sessionId: 'session-1',
    userId: 'user-1',
    programId: 'program-1',
    programWorkoutId: 'workout-1',
    workoutCode: 'A',
    workoutName: 'Barra e empurrar',
    localDate: '2026-11-23',
    weekNumber: 1,
    startedAt: '2026-11-23T10:00:00.000Z',
    exerciseIds: ['se-a', 'se-b', 'se-c'],
    ...overrides,
  };
}

function draftOf(rows: WorkoutExerciseRow[]): SessionDraft {
  return buildDraft(rows, [], context());
}

/** Logs `count` presses of "Série feita" on one exercise, a minute apart. */
function press(draft: SessionDraft, exerciseId: string, count: number, value = 10): SessionDraft {
  let next = draft;
  for (let index = 0; index < count; index += 1) {
    next = logSet(next, {
      exerciseId,
      setId: `set-${exerciseId}-${index}`,
      value,
      completedAt: new Date(Date.UTC(2026, 10, 23, 10, index)).toISOString(),
    });
  }
  return next;
}

function find(draft: SessionDraft, id: string): SessionExercise {
  const exercise = draft.exercises.find((entry) => entry.id === id);
  if (!exercise) {
    throw new Error(`no exercise ${id}`);
  }
  return exercise;
}

describe('setLoadOn', () => {
  it('puts one load on every set of the exercise', () => {
    const draft = press(draftOf([row('a', 1), row('b', 2)]), 'se-a', 3);
    const next = setLoadOn(draft, 'se-a', 12.5);

    expect(find(next, 'se-a').sets.map((set) => set.addedLoadKg)).toEqual([12.5, 12.5, 12.5]);
  });

  it('takes the load back off', () => {
    const draft = setLoadOn(press(draftOf([row('a', 1)]), 'se-a', 2), 'se-a', 20);

    expect(find(setLoadOn(draft, 'se-a', null), 'se-a').sets.map((set) => set.addedLoadKg)).toEqual(
      [null, null],
    );
  });

  it('leaves the other exercises alone', () => {
    const draft = press(press(draftOf([row('a', 1), row('b', 2)]), 'se-a', 1), 'se-b', 1);

    expect(find(setLoadOn(draft, 'se-a', 10), 'se-b').sets[0].addedLoadKg).toBeNull();
  });
});

describe('nextSet', () => {
  it('counts up one set at a time on a plain exercise', () => {
    const draft = press(draftOf([row('a', 1)]), 'se-a', 2);

    expect(nextSet(find(draft, 'se-a'))).toEqual({ setNumber: 3, side: null });
  });

  it('asks for the left side first, then the right, keeping the set number', () => {
    const draft = draftOf([row('a', 1, {}, { per_side: true })]);

    expect(nextSet(find(draft, 'se-a'))).toEqual({ setNumber: 1, side: 'left' });

    const afterLeft = press(draft, 'se-a', 1);
    expect(nextSet(find(afterLeft, 'se-a'))).toEqual({ setNumber: 1, side: 'right' });

    const afterRight = press(afterLeft, 'se-a', 2);
    expect(nextSet(find(afterRight, 'se-a'))).toEqual({ setNumber: 2, side: 'right' });
  });

  it('only closes the set once the second side is in', () => {
    const draft = draftOf([row('a', 1, {}, { per_side: true })]);

    expect(closesTheSet(find(draft, 'se-a'))).toBe(false);
    expect(closesTheSet(find(press(draft, 'se-a', 1), 'se-a'))).toBe(true);
  });
});

describe('closesExercise', () => {
  it('is true for the last set the phase asks for, and only then', () => {
    const draft = draftOf([row('a', 1)]);
    expect(closesExercise(find(press(draft, 'se-a', 1), 'se-a'))).toBe(false);
    expect(closesExercise(find(press(draft, 'se-a', 2), 'se-a'))).toBe(true);
    expect(closesExercise(find(press(draft, 'se-a', 3), 'se-a'))).toBe(false);
  });

  it('closes nothing on an extra set after an undo opened the exercise again', () => {
    const extra = press(draftOf([row('a', 1)]), 'se-a', 4);
    const undone = undoLastSet(extra, 'se-a');

    expect(find(undone, 'se-a').status).toBe('pending');
    expect(closesExercise(find(undone, 'se-a'))).toBe(false);
  });

  it('waits for the second side of the last set', () => {
    const draft = draftOf([row('a', 1, { sets: 1 }, { per_side: true })]);
    expect(closesExercise(find(draft, 'se-a'))).toBe(false);
    expect(closesExercise(find(press(draft, 'se-a', 1), 'se-a'))).toBe(true);
  });
});

describe('plannedLog', () => {
  it('records a set, or the side the set still owes', () => {
    expect(plannedLog(find(draftOf([row('a', 1)]), 'se-a'))).toBe('set');

    const sided = draftOf([row('a', 1, {}, { per_side: true })]);
    expect(plannedLog(find(sided, 'se-a'))).toBe('left');
    expect(plannedLog(find(press(sided, 'se-a', 1), 'se-a'))).toBe('right');
  });

  it('records nothing once every set asked for is in', () => {
    expect(plannedLog(find(press(draftOf([row('a', 1)]), 'se-a', 3), 'se-a'))).toBeNull();
  });
});

describe('listAction', () => {
  it('logs a set of reps, and one owed to a target in reserve', () => {
    const reserve = { reps_min: null, reps_max: null, rir_target: 2 };

    expect(listAction(find(draftOf([row('a', 1)]), 'se-a'))).toBe('log');
    expect(listAction(find(draftOf([row('a', 1, reserve)]), 'se-a'))).toBe('log');
  });

  it('opens the exercise when only its own screen can measure the set', () => {
    for (const tracking of ['time', 'max_time', 'max_reps'] as const) {
      expect(listAction(find(draftOf([row('a', 1, {}, { tracking })]), 'se-a'))).toBe('open');
    }
  });

  it('only rests once every set is in, and does nothing without a rest', () => {
    expect(listAction(find(press(draftOf([row('a', 1)]), 'se-a', 3), 'se-a'))).toBe('rest');

    const restless = draftOf([row('a', 1, { rest_seconds: null })]);
    expect(listAction(find(press(restless, 'se-a', 3), 'se-a'))).toBeNull();
  });
});

describe('the parts of the list', () => {
  const day = () => draftOf([row('a', 1), row('b', 2), row('c', 3)]);
  const ids = (list: SessionExercise[]) => list.map((entry) => entry.id);

  it('puts the first pending exercise in front', () => {
    const parts = sectionsOf(day());

    expect(parts.current?.id).toBe('se-a');
    expect(ids(parts.next)).toEqual(['se-b', 'se-c']);
    expect(parts.settled).toEqual([]);
  });

  it('keeps in front the exercise the last set went to, out of order', () => {
    const parts = sectionsOf(press(day(), 'se-c', 1));

    expect(parts.current?.id).toBe('se-c');
    expect(ids(parts.next)).toEqual(['se-a', 'se-b']);
  });

  it('goes back to the first pending once that one is finished', () => {
    expect(exerciseInHand(press(day(), 'se-c', 3))?.id).toBe('se-a');
  });

  it('keeps what is settled in the order of the phase, whatever the order it was done', () => {
    const parts = sectionsOf(skipExercise(press(day(), 'se-c', 3), 'se-a', null));

    expect(ids(parts.settled)).toEqual(['se-a', 'se-c']);
    expect(parts.current?.id).toBe('se-b');
  });
});

describe('logSet', () => {
  it('writes reps for an exercise counted in reps and seconds for one counted in time', () => {
    const draft = draftOf([
      row('a', 1),
      row('b', 2, { seconds_min: 30, seconds_max: 60 }, { tracking: 'time' }),
    ]);

    const logged = press(press(draft, 'se-a', 1, 11), 'se-b', 1, 45);

    expect(find(logged, 'se-a').sets[0]).toMatchObject({ reps: 11, seconds: null });
    expect(find(logged, 'se-b').sets[0]).toMatchObject({ reps: null, seconds: 45 });
  });

  it('keeps the rest the phase asked for on the set, so a later edit can be read against it', () => {
    const draft = press(draftOf([row('a', 1, { rest_seconds: 150 })]), 'se-a', 1);

    expect(find(draft, 'se-a').sets[0].restPlannedSeconds).toBe(150);
  });

  it('closes the exercise on its last planned set', () => {
    const draft = draftOf([row('a', 1, { sets: 3 })]);

    expect(find(press(draft, 'se-a', 2), 'se-a').status).toBe('pending');
    expect(find(press(draft, 'se-a', 3), 'se-a').status).toBe('done');
  });

  it('needs both sides of every set before it closes a per-side exercise', () => {
    const draft = draftOf([row('a', 1, { sets: 2 }, { per_side: true })]);

    expect(find(press(draft, 'se-a', 3), 'se-a').status).toBe('pending');
    expect(find(press(draft, 'se-a', 4), 'se-a').status).toBe('done');
  });

  it('refuses to log onto an exercise that was skipped', () => {
    const draft = skipExercise(draftOf([row('a', 1)]), 'se-a', 'dor no ombro');

    expect(find(press(draft, 'se-a', 1), 'se-a').sets).toHaveLength(0);
  });
});

describe('undoLastSet', () => {
  it('takes back the last set of the exercise on screen, even when another came later', () => {
    const first = press(draftOf([row('a', 1), row('b', 2)]), 'se-a', 2);
    const second = logSet(first, {
      exerciseId: 'se-b',
      setId: 'later',
      value: 9,
      completedAt: '2026-11-23T11:00:00.000Z',
    });

    const undone = undoLastSet(second, 'se-a');

    expect(find(undone, 'se-a').sets).toHaveLength(1);
    expect(find(undone, 'se-b').sets.map((set) => set.id)).toEqual(['later']);
  });

  it('reopens an exercise its last set had closed', () => {
    const done = press(draftOf([row('a', 1, { sets: 3 })]), 'se-a', 3);
    expect(find(done, 'se-a').status).toBe('done');

    expect(find(undoLastSet(done, 'se-a'), 'se-a').status).toBe('pending');
  });

  it('does nothing when the exercise has no set yet', () => {
    const draft = press(draftOf([row('a', 1), row('b', 2)]), 'se-a', 1);
    expect(undoLastSet(draft, 'se-b')).toEqual(draft);
  });
});

describe('editSet', () => {
  it('changes a registered set without touching the others', () => {
    const draft = press(draftOf([row('a', 1)]), 'se-a', 2);
    const edited = editSet(draft, 'se-a', 'set-se-a-0', { reps: 4, addedLoadKg: 5 });

    expect(find(edited, 'se-a').sets[0]).toMatchObject({ reps: 4, addedLoadKg: 5 });
    expect(find(edited, 'se-a').sets[1].reps).toBe(10);
  });
});

describe('currentExercise', () => {
  it('keeps the one in hand while it still owes sets', () => {
    const draft = press(draftOf([row('a', 1), row('b', 2)]), 'se-a', 1);

    expect(currentExercise(draft)?.id).toBe('se-a');
  });

  it('moves to the next pending one when the held exercise closes', () => {
    const draft = press(draftOf([row('a', 1, { sets: 3 }), row('b', 2)]), 'se-a', 3);

    expect(currentExercise(draft)?.id).toBe('se-b');
  });

  it('steps over an exercise that was skipped', () => {
    const draft = skipExercise(draftOf([row('a', 1), row('b', 2)]), 'se-a', null);

    expect(currentExercise(draft)?.id).toBe('se-b');
  });

  it('is empty once nothing is pending', () => {
    const draft = press(draftOf([row('a', 1, { sets: 1 })]), 'se-a', 1);

    expect(currentExercise(draft)).toBeNull();
    expect(isSessionComplete(draft)).toBe(true);
  });

  it('counts a skipped exercise as settled, so the day can be finished', () => {
    const half = press(draftOf([row('a', 1, { sets: 1 }), row('b', 2)]), 'se-a', 1);

    expect(isSessionComplete(half)).toBe(false);
    expect(isSessionComplete(skipExercise(half, 'se-b', 'sem tempo'))).toBe(true);
  });
});

describe('progress', () => {
  it('counts a per-side set once, and only once both sides are in', () => {
    // Three presses are left, right, left: one whole set and one still owing a side.
    const draft = press(
      draftOf([row('a', 1, { sets: 3 }, { per_side: true }), row('b', 2, { sets: 3 })]),
      'se-a',
      3,
    );

    expect(progress(draft)).toEqual({
      setsDone: 1,
      setsPlanned: 6,
      exercisesDone: 0,
      exercisesTotal: 2,
    });
  });
});
