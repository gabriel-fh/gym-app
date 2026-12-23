import type { Outing } from '@/features/progress/history';

import type { SessionExercise, SetLog } from './model';
import { loggedText, setRows } from './set-rows';

function set(setNumber: number, overrides: Partial<SetLog> = {}): SetLog {
  return {
    id: `set-${setNumber}-${overrides.side ?? 'both'}`,
    setNumber,
    side: null,
    reps: 10,
    seconds: null,
    addedLoadKg: null,
    rir: null,
    restPlannedSeconds: 90,
    completedAt: '2026-12-23T10:00:00.000Z',
    ...overrides,
  };
}

function exercise(sets: SetLog[], planned: number | null, perSide = false): SessionExercise {
  return {
    id: 'se-a',
    exerciseId: 'ex-a',
    programWorkoutExerciseId: null,
    name: 'Flexão',
    cues: [],
    videoUrl: null,
    imagePath: null,
    imageUrl: null,
    animationPath: null,
    ownAnimationPath: null,
    ownImage: false,
    tracking: 'reps',
    perSide,
    position: 1,
    status: 'pending',
    skipReason: null,
    target: {
      sets: planned,
      repsMin: 8,
      repsMax: null,
      secondsMin: null,
      secondsMax: null,
      restSeconds: 90,
      rirTarget: null,
      tempo: null,
      notes: null,
    },
    note: '',
    sets,
  };
}

function outing(values: number[], loads = values.map(() => 0)): Outing {
  return { sessionId: 's-1', date: '2026-12-16', unit: 'reps', values, loads };
}

describe('setRows', () => {
  it('sets today beside last time and marks the set to log', () => {
    const rows = setRows(exercise([set(1), set(2)], 4), outing([10, 9, 8, 8]), true);

    expect(rows.map((row) => [row.setNumber, row.set !== null, row.last, row.next])).toEqual([
      [1, true, '10 reps', false],
      [2, true, '9 reps', false],
      [3, false, '8 reps', true],
      [4, false, '8 reps', false],
    ]);
  });

  it('leaves the column empty where last time had fewer sets, and gains a line where more', () => {
    expect(setRows(exercise([], 3), outing([10]), true).map((row) => row.last)).toEqual([
      '10 reps',
      null,
      null,
    ]);
    expect(setRows(exercise([], 1), outing([10, 9]), true)).toHaveLength(2);
  });

  it('opens a line for an extra set only while one is about to be logged', () => {
    const done = exercise([set(1), set(2)], 2);

    expect(setRows(done, null, false)).toHaveLength(2);
    expect(setRows(done, null, true).at(-1)).toMatchObject({ setNumber: 3, next: true });
  });

  it('alternates the sides from the one still owed', () => {
    const rows = setRows(exercise([set(1, { side: 'left' })], 2, true), outing([5, 4, 3, 2]), true);

    expect(rows.map((row) => [row.setNumber, row.side, row.last])).toEqual([
      [1, 'left', '5 reps'],
      [1, 'right', '4 reps'],
      [2, 'left', '3 reps'],
      [2, 'right', '2 reps'],
    ]);
  });

  it('says the load last time carried', () => {
    expect(setRows(exercise([], 1), outing([5], [7.5]), true)[0].last).toBe('5 reps, 7,5 kg');
  });
});

describe('loggedText', () => {
  it('writes what is there and asks for the missing rating', () => {
    expect(loggedText(set(1, { side: 'left', addedLoadKg: 2.5, rir: 3 }))).toBe(
      '10 reps, esquerda, 2,5 kg, RIR 3',
    );
    expect(loggedText(set(1, { reps: null, seconds: 40 }))).toBe('40 s, RIR?');
  });
});
