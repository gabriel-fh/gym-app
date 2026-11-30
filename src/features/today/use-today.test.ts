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
    { program_id: 'p', weekday: 1, kind: 'workout', title: null, notes: null, program_workout_id: 'a' },
    { program_id: 'p', weekday: 2, kind: 'workout', title: null, notes: null, program_workout_id: 'b' },
    { program_id: 'p', weekday: 3, kind: 'rest', title: null, notes: null, program_workout_id: null },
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
});
