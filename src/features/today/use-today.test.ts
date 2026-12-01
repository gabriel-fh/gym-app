import { buildToday, type TodayPlan } from './use-today';

jest.mock('@/lib/supabase', () => ({ supabase: {} }));

const workout = (id: string, code: string) => ({
  id,
  programId: 'p',
  code,
  name: `Treino ${code}`,
  focus: [],
  estimatedMinutes: 50,
  exercises: [{ id: `${id}-1`, name: 'Barra', imageUrl: null, prescription: '5 séries · 3 reps' }],
});

const plan: TodayPlan = {
  programs: [
    {
      id: 'p',
      name: 'Fase 1',
      phase_number: 1,
      weeks: 4,
      starts_on: '2026-11-23',
      ends_on: '2026-12-20',
      status: 'active',
      week_offset: 0,
    },
  ],
  schedule: [
    {
      program_id: 'p',
      weekday: 1,
      kind: 'workout',
      title: null,
      notes: null,
      program_workout_id: 'a',
    },
    {
      program_id: 'p',
      weekday: 2,
      kind: 'workout',
      title: null,
      notes: null,
      program_workout_id: 'b',
    },
    {
      program_id: 'p',
      weekday: 3,
      kind: 'rest',
      title: null,
      notes: null,
      program_workout_id: null,
    },
  ],
  overrides: [
    {
      program_id: 'p',
      on_date: '2026-12-08',
      kind: 'rest',
      title: 'Folga',
      notes: null,
      program_workout_id: null,
    },
  ],
  workouts: [workout('a', 'A'), workout('b', 'B')],
  doneDates: [
    { programId: 'p', localDate: '2026-11-30' },
    { programId: 'p', localDate: '2026-11-30' },
  ],
};

describe('buildToday', () => {
  it('answers a later day from the plan saved on an earlier one', () => {
    const monday = buildToday(plan, '2026-11-30');
    const tuesday = buildToday(plan, '2026-12-01');

    expect(monday.item?.workout?.code).toBe('A');
    expect(tuesday.item?.workout?.code).toBe('B');
    expect(tuesday.weekNumber).toBe(2);
  });

  it('moves to the next week and reads its exceptions', () => {
    const nextTuesday = buildToday(plan, '2026-12-08');

    expect(nextTuesday.weekNumber).toBe(3);
    expect(nextTuesday.item?.kind).toBe('rest');
    expect(nextTuesday.week.find((day) => day.date === '2026-12-08')?.kind).toBe('rest');
  });

  it('counts a day with two workouts once', () => {
    expect(buildToday(plan, '2026-12-01').weekDone).toBe(1);
  });

  it('offers nothing once the phase is over', () => {
    const after = buildToday(plan, '2026-12-22');

    expect(after.inPhase).toBe(false);
    expect(after.item).toBeNull();
    expect(after.program?.id).toBe('p');
  });

  it('runs the week from the weekday the phase started on', () => {
    const sunday = buildToday(
      { ...plan, programs: [{ ...plan.programs[0], starts_on: '2026-11-25' }] },
      '2026-11-29',
    );

    expect(sunday.week.map((day) => day.date)).toEqual([
      '2026-11-25',
      '2026-11-26',
      '2026-11-27',
      '2026-11-28',
      '2026-11-29',
      '2026-11-30',
      '2026-12-01',
    ]);
  });

  it('marks the days trained and counts only the ones the week asked for', () => {
    const withExtra: TodayPlan = {
      ...plan,
      doneDates: [...plan.doneDates, { programId: 'p', localDate: '2026-12-02' }],
    };
    const today = buildToday(withExtra, '2026-12-03');

    expect(today.week.find((day) => day.date === '2026-12-02')?.done).toBe(true);
    expect(today.weekPlanned).toBe(2);
    expect(today.weekDone).toBe(1);
  });

  it('shows the next workout on a day that asks for none', () => {
    const wednesday = buildToday(plan, '2026-12-02');

    expect(wednesday.item?.kind).toBe('rest');
    expect(wednesday.next?.date).toBe('2026-12-07');
    expect(wednesday.next?.workout.code).toBe('A');
    expect(buildToday(plan, '2026-11-30').next).toBeNull();
  });

  it('shows the first workout before the phase starts', () => {
    const before = buildToday(plan, '2026-11-20');

    expect(before.next?.date).toBe('2026-11-23');
    expect(before.week[0]?.date).toBe('2026-11-23');
  });
});
