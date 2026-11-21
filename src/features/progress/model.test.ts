import { buildWeeks, recordsOf, streakOf, type SetReading } from './model';

const PHASE = { startsOn: '2026-11-23', endsOn: '2026-12-18', weeks: 4 };
// Monday, Tuesday, Wednesday, Thursday, Friday.
const WEEKDAYS = [1, 2, 3, 4, 5];

describe('buildWeeks', () => {
  it('counts only the days the phase actually covers', () => {
    const weeks = buildWeeks(PHASE, WEEKDAYS, new Set(['2026-11-23', '2026-11-24']));

    expect(weeks).toHaveLength(4);
    expect(weeks[0]).toMatchObject({ number: 1, from: '2026-11-23', planned: 5, done: 2 });
    // The phase ends on a Friday, so the last week owes five and not seven days of its own.
    expect(weeks[3]).toMatchObject({ number: 4, to: '2026-12-18', planned: 5, done: 0 });
  });

  it('leaves out a week the phase never reaches', () => {
    const short = { startsOn: '2026-11-23', endsOn: '2026-11-27', weeks: 4 };

    expect(buildWeeks(short, WEEKDAYS, new Set())).toHaveLength(1);
  });
});

describe('streakOf', () => {
  it('counts the days in a row that were owed and done', () => {
    const done = new Set(['2026-11-25', '2026-11-26', '2026-11-27']);

    expect(streakOf('2026-11-27', WEEKDAYS, done)).toBe(3);
  });

  it('does not break on a day the phase asked nothing of', () => {
    // 28 and 29 November 2026 are the Saturday and the Sunday.
    const done = new Set(['2026-11-27', '2026-11-30']);

    expect(streakOf('2026-11-30', WEEKDAYS, done)).toBe(2);
  });

  it('does not break on a today that is still open', () => {
    const done = new Set(['2026-11-25', '2026-11-26']);

    expect(streakOf('2026-11-27', WEEKDAYS, done)).toBe(2);
  });

  it('breaks on a day that was owed and never came', () => {
    const done = new Set(['2026-11-24', '2026-11-26']);

    expect(streakOf('2026-11-26', WEEKDAYS, done)).toBe(1);
  });
});

describe('recordsOf', () => {
  const set = (over: Partial<SetReading>): SetReading => ({
    exerciseId: 'a',
    name: 'Barra pronada',
    reps: null,
    seconds: null,
    addedLoadKg: null,
    at: '2026-11-23',
    ...over,
  });

  it('keeps the best set of each movement', () => {
    const records = recordsOf([
      set({ reps: 3 }),
      set({ reps: 6, at: '2026-11-25' }),
      set({ reps: 4, at: '2026-11-27' }),
    ]);

    expect(records).toHaveLength(1);
    expect(records[0]).toMatchObject({ best: 6, unit: 'reps', at: '2026-11-25' });
  });

  it('measures a held movement in seconds', () => {
    const records = recordsOf([set({ exerciseId: 'b', name: 'Prancha', seconds: 45 })]);

    expect(records[0]).toMatchObject({ unit: 'seconds', best: 45 });
  });

  it('falls back to the load only when nothing else was counted', () => {
    const records = recordsOf([
      set({ exerciseId: 'c', name: 'Peso extra', addedLoadKg: 8 }),
      set({ exerciseId: 'd', name: 'Barra com peso', reps: 5, addedLoadKg: 10 }),
    ]);

    expect(records.find((r) => r.exerciseId === 'c')).toMatchObject({ unit: 'kg', best: 8 });
    expect(records.find((r) => r.exerciseId === 'd')).toMatchObject({ unit: 'reps', best: 5 });
  });

  it('ignores a set with nothing measured in it', () => {
    expect(recordsOf([set({})])).toHaveLength(0);
  });
});
