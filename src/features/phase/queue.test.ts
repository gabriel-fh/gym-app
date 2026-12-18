import { queueOf, rhythmOf, type CycleWorkout, type FinishedSession } from './queue';

const A = { id: 'wa', code: 'A', position: 0 };
const B = { id: 'wb', code: 'B', position: 1 };
const C = { id: 'wc', code: 'C', position: 2 };
const workouts: CycleWorkout[] = [A, B, C];

const program = {
  id: 'p1',
  starts_on: '2026-12-18',
  ends_on: '2027-01-14',
};

const code = new Map(workouts.map((workout) => [workout.id, workout.code]));

/** A finished session, by the code of its workout. */
function did(localDate: string, workout: string | null): FinishedSession {
  return {
    id: `${localDate}-${workout ?? 'x'}`,
    localDate,
    workoutId: workouts.find((row) => row.code === workout)?.id ?? null,
  };
}

function run(
  today: string,
  finished: FinishedSession[],
  extra: Partial<Parameters<typeof queueOf>[0]['program']> = {},
  list: CycleWorkout[] = workouts,
) {
  return queueOf({ program: { ...program, ...extra }, workouts: list, finished, today });
}

/** What the days ahead ask for, as date and workout code or rest. */
function shown(queue: ReturnType<typeof queueOf>, days: number) {
  return queue.ahead
    .slice(0, days)
    .map((day) => `${day.date}:${day.workoutId ? code.get(day.workoutId) : 'rest'}`);
}

describe('workout rhythm', () => {
  it('follows the example: three in a row, one off, counted from the days trained', () => {
    // Friday A, Saturday B, Sunday nothing, Monday C, Tuesday A, Wednesday B, and the
    // three days in a row make Thursday the day off, so Friday asks for C.
    const finished = [
      did('2026-12-18', 'A'),
      did('2026-12-19', 'B'),
      did('2026-12-21', 'C'),
      did('2026-12-22', 'A'),
      did('2026-12-23', 'B'),
    ];
    const queue = run('2026-12-24', finished);

    expect(queue.rhythm).toEqual({ workoutsInARow: 3, restDays: 1 });
    expect(queue.past.get('2026-12-20')).toEqual({ state: 'rest' });
    expect(shown(queue, 2)).toEqual(['2026-12-24:rest', '2026-12-25:C']);
  });

  it('asks for the workout after the last one marked, even out of order', () => {
    // C was marked on the day A was asked for, so B comes next, not B of the old order.
    const queue = run('2026-12-19', [did('2026-12-18', 'C')]);

    expect(shown(queue, 2)).toEqual(['2026-12-19:A', '2026-12-20:B']);
  });

  it('starts the phase at its first workout', () => {
    expect(shown(run('2026-12-18', []), 3)).toEqual([
      '2026-12-18:A',
      '2026-12-19:B',
      '2026-12-20:C',
    ]);
  });

  it('does not take today as a day off while it is still today', () => {
    // Two days in a row and nothing marked today: today still asks for the third workout.
    const queue = run('2026-12-20', [did('2026-12-18', 'A'), did('2026-12-19', 'B')]);

    expect(shown(queue, 2)).toEqual(['2026-12-20:C', '2026-12-21:rest']);
    expect(queue.inARow).toBe(2);
  });

  it('takes a day that passed with nothing marked as a day off and starts the count over', () => {
    const queue = run('2026-12-21', [did('2026-12-18', 'A'), did('2026-12-19', 'B')]);

    expect(queue.past.get('2026-12-20')).toEqual({ state: 'rest' });
    expect(queue.inARow).toBe(0);
    expect(shown(queue, 4)).toEqual([
      '2026-12-21:C',
      '2026-12-22:A',
      '2026-12-23:B',
      '2026-12-24:rest',
    ]);
  });

  it('carries the count on when a workout is marked on a day off', () => {
    // Thursday was the day off and was trained anyway, so Friday is the day off instead.
    const finished = [
      did('2026-12-18', 'A'),
      did('2026-12-19', 'B'),
      did('2026-12-20', 'C'),
      did('2026-12-21', 'A'),
    ];
    const queue = run('2026-12-22', finished);

    expect(queue.inARow).toBe(4);
    expect(shown(queue, 2)).toEqual(['2026-12-22:rest', '2026-12-23:B']);
  });

  it('rests as many days as the phase asks for', () => {
    const finished = [did('2026-12-18', 'A'), did('2026-12-19', 'B'), did('2026-12-20', 'C')];
    const queue = run('2026-12-21', finished, { rest_days: 2 });

    expect(shown(queue, 4)).toEqual([
      '2026-12-21:rest',
      '2026-12-22:rest',
      '2026-12-23:A',
      '2026-12-24:B',
    ]);
  });

  it('counts a day with more than one session once and follows the last of them', () => {
    const queue = run('2026-12-19', [did('2026-12-18', 'A'), did('2026-12-18', 'C')]);

    expect(queue.inARow).toBe(1);
    expect(shown(queue, 1)).toEqual(['2026-12-19:A']);
  });

  it('counts a session that names no workout as a day trained', () => {
    const queue = run('2026-12-19', [did('2026-12-18', null)]);

    expect(queue.inARow).toBe(1);
    expect(queue.past.get('2026-12-18')).toEqual({ state: 'done', workoutId: null });
    expect(shown(queue, 1)).toEqual(['2026-12-19:A']);
  });

  it('reorders what is ahead when a day that passed is edited', () => {
    const before = run('2026-12-21', [did('2026-12-18', 'A'), did('2026-12-19', 'B')]);
    const after = run('2026-12-21', [
      did('2026-12-18', 'A'),
      did('2026-12-19', 'B'),
      did('2026-12-20', 'C'),
    ]);

    expect(shown(before, 1)).toEqual(['2026-12-21:C']);
    expect(shown(after, 2)).toEqual(['2026-12-21:rest', '2026-12-22:A']);
  });

  it('counts the days in a row across phases', () => {
    // Trained the two days before the phase started, so its first day is the third.
    const queue = run('2026-12-18', [did('2026-12-16', null), did('2026-12-17', null)]);

    expect(queue.inARow).toBe(2);
    expect(shown(queue, 2)).toEqual(['2026-12-18:A', '2026-12-19:rest']);
  });

  it('takes the rhythm the phase states over the rule', () => {
    const queue = run('2026-12-20', [did('2026-12-18', 'A'), did('2026-12-19', 'B')], {
      workouts_in_a_row: 2,
      rest_days: 1,
    });

    expect(shown(queue, 2)).toEqual(['2026-12-20:rest', '2026-12-21:C']);
  });

  it('reads the rhythm of a phase that states none from how many workouts it has', () => {
    expect(rhythmOf(program, 2)).toEqual({ workoutsInARow: 3, restDays: 1 });
    expect(rhythmOf(program, 3)).toEqual({ workoutsInARow: 3, restDays: 1 });
    expect(rhythmOf(program, 4)).toEqual({ workoutsInARow: 4, restDays: 2 });
    expect(rhythmOf(program, 5)).toEqual({ workoutsInARow: 5, restDays: 2 });
  });

  it('fills every day of the phase', () => {
    const queue = run('2026-12-18', []);

    expect(queue.ahead).toHaveLength(28);
    expect(queue.ahead[27].date).toBe('2027-01-14');
  });

  it('asks for nothing when the phase has no workout', () => {
    const queue = run('2026-12-18', [], {}, []);

    expect(queue.ahead).toEqual([]);
  });

  it('starts the days written down at queue_from', () => {
    const queue = run('2026-12-21', [did('2026-12-18', 'A')], { queue_from: '2026-12-20' });

    expect(queue.past.has('2026-12-18')).toBe(false);
    expect(queue.past.get('2026-12-20')).toEqual({ state: 'rest' });
    // The count still reads the day trained before it.
    expect(shown(queue, 1)).toEqual(['2026-12-21:B']);
  });
});
