import { queueOf, type FinishedSession } from './queue';

// Mon 2026-12-07 to Sun 2026-12-20. A Mon, B Tue, C Wed, B Thu, A Fri, recovery Sat, rest Sun.
const program = { id: 'p', starts_on: '2026-12-07', ends_on: '2026-12-20', queue_from: null };
const day = (
  weekday: number,
  id: string | null,
  kind: 'workout' | 'rest' | 'recovery' = 'workout',
) => ({
  weekday,
  kind,
  title: null,
  notes: null,
  program_workout_id: id,
});
const weekly = [
  day(1, 'A'),
  day(2, 'B'),
  day(3, 'C'),
  day(4, 'B'),
  day(5, 'A'),
  day(6, null, 'recovery'),
  day(7, null, 'rest'),
];

const run = (
  today: string,
  finished: FinishedSession[] = [],
  skipped: string[] = [],
  overrides: Parameters<typeof queueOf>[0]['overrides'] = [],
  from: string | null = null,
) =>
  queueOf({
    program: { ...program, queue_from: from },
    weekly,
    overrides,
    finished,
    skipped,
    today,
  });

const done = (localDate: string, occurrenceDate: string, workoutId: string): FinishedSession => ({
  localDate,
  occurrenceDate,
  workoutId,
});

const offered = (queue: ReturnType<typeof queueOf>) =>
  queue.offers.slice(0, 5).map((offer) => `${offer.on}:${offer.workoutId}@${offer.date}`);

describe('workout queue', () => {
  it('offers each day its own workout when nothing was missed', () => {
    const queue = run('2026-12-08', [done('2026-12-07', '2026-12-07', 'A')]);

    expect(offered(queue).slice(0, 3)).toEqual([
      '2026-12-08:B@2026-12-08',
      '2026-12-09:C@2026-12-09',
      '2026-12-10:B@2026-12-10',
    ]);
    expect(queue.behind).toEqual([]);
  });

  it('carries a missed workout to the next workout day and leaves the rest in place', () => {
    // Tuesday's B was not done.
    const queue = run('2026-12-09', [done('2026-12-07', '2026-12-07', 'A')]);

    expect(offered(queue).slice(0, 3)).toEqual([
      '2026-12-09:B@2026-12-08',
      '2026-12-10:B@2026-12-10',
      '2026-12-11:A@2026-12-11',
    ]);
    expect(queue.behind.map((occurrence) => occurrence.date)).toEqual(['2026-12-08']);
    // Wednesday paid Tuesday's B, so its own C is spent, not pushed to Thursday.
    expect(queue.pending.some((occurrence) => occurrence.date === '2026-12-09')).toBe(false);
  });

  it('keeps the plan on its own days after the carried one is done', () => {
    // Wednesday's C was missed and done on Thursday: Friday still asks for its own A.
    const queue = run('2026-12-11', [
      done('2026-12-07', '2026-12-07', 'A'),
      done('2026-12-08', '2026-12-08', 'B'),
      done('2026-12-10', '2026-12-09', 'C'),
    ]);

    expect(offered(queue)[0]).toBe('2026-12-11:A@2026-12-11');
    expect(queue.behind).toEqual([]);
  });

  it('keeps the missed one at the head after a second missed day', () => {
    const queue = run('2026-12-10', [done('2026-12-07', '2026-12-07', 'A')]);

    expect(offered(queue)[0]).toBe('2026-12-10:B@2026-12-08');
    expect(queue.behind).toHaveLength(2);
  });

  it('never offers on recovery, rest or assessment days', () => {
    // Friday missed: Saturday (recovery) and Sunday (rest) offer nothing; Monday gets it.
    const finished = ['07', '08', '09', '10'].map((d, i) =>
      done(`2026-12-${d}`, `2026-12-${d}`, ['A', 'B', 'C', 'B'][i]),
    );
    const queue = run('2026-12-12', finished);

    expect(queue.offers[0]).toMatchObject({ on: '2026-12-14', date: '2026-12-11', workoutId: 'A' });
  });

  it('follows an exception on the date: a holiday takes no workout', () => {
    const holiday = [
      {
        on_date: '2026-12-09',
        kind: 'rest' as const,
        title: 'Feriado',
        notes: null,
        program_workout_id: null,
      },
    ];
    const queue = run(
      '2026-12-09',
      [done('2026-12-07', '2026-12-07', 'A'), done('2026-12-08', '2026-12-08', 'B')],
      [],
      holiday,
    );

    expect(queue.offers[0]).toMatchObject({ on: '2026-12-10', date: '2026-12-10', workoutId: 'B' });
  });

  it('takes today as used once a workout was finished on it', () => {
    // Tuesday's B was done on Wednesday, so Wednesday's own C gave up its place and
    // Thursday asks for the B the plan put on it.
    const queue = run('2026-12-09', [
      done('2026-12-07', '2026-12-07', 'A'),
      done('2026-12-09', '2026-12-08', 'B'),
    ]);

    expect(queue.offers[0]).toMatchObject({ on: '2026-12-10', date: '2026-12-10', workoutId: 'B' });
  });

  it('counts two sessions on one day as two workouts', () => {
    const queue = run('2026-12-10', [
      done('2026-12-07', '2026-12-07', 'A'),
      done('2026-12-09', '2026-12-08', 'B'),
      done('2026-12-09', '2026-12-09', 'C'),
    ]);

    expect(queue.behind).toEqual([]);
    expect(queue.offers[0]).toMatchObject({ on: '2026-12-10', date: '2026-12-10' });
  });

  it('never lets a second session for one occurrence take the next', () => {
    const queue = run('2026-12-09', [
      done('2026-12-07', '2026-12-07', 'A'),
      done('2026-12-08', '2026-12-08', 'B'),
      done('2026-12-08', '2026-12-08', 'B'),
    ]);

    expect(queue.offers[0]).toMatchObject({ date: '2026-12-09', workoutId: 'C' });
  });

  it('lets a skip drop one occurrence, and only that one', () => {
    const queue = run('2026-12-09', [done('2026-12-07', '2026-12-07', 'A')], ['2026-12-08']);

    expect(queue.offers[0]).toMatchObject({ on: '2026-12-09', date: '2026-12-09', workoutId: 'C' });
    expect(queue.behind).toEqual([]);
  });

  it('reads a session from before the queue as the oldest open one of its workout', () => {
    const queue = run('2026-12-10', [
      { localDate: '2026-12-07', occurrenceDate: null, workoutId: 'A' },
      { localDate: '2026-12-09', occurrenceDate: null, workoutId: 'B' },
    ]);

    expect(queue.done.get('2026-12-08')).toBe('2026-12-09');
    expect(queue.offers[0]).toMatchObject({ date: '2026-12-10', workoutId: 'B' });
  });

  it('carries nothing from before the day the queue was turned on', () => {
    const queue = run('2026-12-09', [], [], [], '2026-12-09');

    expect(queue.behind).toEqual([]);
    expect(queue.offers[0]).toMatchObject({ on: '2026-12-09', date: '2026-12-09' });
  });

  it('says what is left when the phase runs out of workout days', () => {
    // Nothing done in the second week: on its last workout day the queue still holds it all.
    const first = ['07', '08', '09', '10', '11'].map((d, i) =>
      done(`2026-12-${d}`, `2026-12-${d}`, ['A', 'B', 'C', 'B', 'A'][i]),
    );
    const queue = run('2026-12-18', first);

    expect(queue.offers).toHaveLength(1);
    // Friday pays Monday's A, so its own A is spent and three are owed when the phase ends.
    expect(queue.left.map((occurrence) => occurrence.date)).toEqual([
      '2026-12-15',
      '2026-12-16',
      '2026-12-17',
    ]);
  });

  it('owes nothing ahead of a phase that has not started', () => {
    const queue = run('2026-12-01');

    expect(queue.behind).toEqual([]);
    expect(queue.offers[0]).toMatchObject({ on: '2026-12-07', date: '2026-12-07' });
  });

  it('resolves the same sessions the same way whatever order they are read in', () => {
    // Thursday: one session names Tuesday's B, one from an older build names nothing.
    const named = {
      id: 's2',
      localDate: '2026-12-10',
      occurrenceDate: '2026-12-08',
      workoutId: 'B',
    };
    const legacy = { id: 's1', localDate: '2026-12-10', occurrenceDate: null, workoutId: 'B' };
    const base = [done('2026-12-07', '2026-12-07', 'A'), done('2026-12-09', '2026-12-09', 'C')];
    const one = run('2026-12-11', [...base, named, legacy]);
    const other = run('2026-12-11', [legacy, ...base, named]);

    expect([...one.done.keys()].sort()).toEqual([...other.done.keys()].sort());
    expect(one.done.has('2026-12-08')).toBe(true);
    expect(one.done.has('2026-12-10')).toBe(true);
  });

  it('lets a named occurrence stand when its workout changed, and never infers from it', () => {
    const queue = run('2026-12-10', [
      done('2026-12-07', '2026-12-07', 'A'),
      // Names Tuesday's B, done as C after the plan changed: Tuesday is done all the same.
      { localDate: '2026-12-08', occurrenceDate: '2026-12-08', workoutId: 'C' },
      // Names a later day than its own: extra, and it takes nothing else either.
      { localDate: '2026-12-08', occurrenceDate: '2026-12-09', workoutId: 'C' },
    ]);

    expect(queue.done.get('2026-12-08')).toBe('2026-12-08');
    expect(queue.done.has('2026-12-09')).toBe(false);
  });

  it('resolves sessions from before the queue by id, whatever order they come in', () => {
    // Tuesday's B and Wednesday's C are open; Thursday has two old sessions and its own B.
    const generic = { id: 'a', localDate: '2026-12-10', occurrenceDate: null, workoutId: null };
    const named = { id: 'b', localDate: '2026-12-10', occurrenceDate: null, workoutId: 'B' };
    const base = [done('2026-12-07', '2026-12-07', 'A')];
    const one = run('2026-12-11', [...base, generic, named]);
    const other = run('2026-12-11', [named, ...base, generic]);

    expect([...one.done.keys()].sort()).toEqual([...other.done.keys()].sort());
  });
});
