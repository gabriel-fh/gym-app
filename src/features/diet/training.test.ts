import type { TodayPlan } from '@/features/today/use-today';
import { calendarWeek } from '@/lib/local-date';

import { trainingOn } from './training';

jest.mock('@/lib/supabase', () => ({ supabase: {} }));
jest.mock('@/lib/storage', () => ({ appStorage: {}, readJson: () => null, writeJson: () => {} }));

const workout = (code: string) => ({
  id: code,
  programId: 'phase-1',
  code,
  name: code,
  focus: [],
  estimatedMinutes: null,
  exercises: [],
});

const finished = [
  { id: '1', programId: 'phase-1', localDate: '2026-12-18', workoutId: 'A' },
  { id: '2', programId: 'phase-1', localDate: '2026-12-21', workoutId: 'B' },
  { id: '3', programId: 'phase-1', localDate: '2026-12-22', workoutId: 'C' },
];

const plan: TodayPlan = {
  programs: [
    {
      id: 'phase-1',
      name: 'Fase 1',
      phase_number: 1,
      weeks: 6,
      starts_on: '2026-12-18',
      ends_on: '2027-01-28',
      status: 'active',
      week_offset: 0,
      queue_from: '2026-12-18',
      workouts_in_a_row: 3,
      rest_days: 1,
    },
  ],
  overrides: [],
  workouts: ['A', 'B', 'C'].map(workout),
  doneDates: finished.map(({ programId, localDate }) => ({ programId, localDate })),
  finished,
};

const letters = (today: string, from: string, using = plan) =>
  Array.from(trainingOn(using, calendarWeek(from), today).values(), (day) =>
    day.kind === 'rest' ? '-' : day.code,
  );

it('shows the week the way the sequence has it', () => {
  // Sunday 20 to Saturday 26: rested, B and C done, then A, a day off, B and C.
  expect(letters('2026-12-22', '2026-12-22')).toEqual(['-', 'B', 'C', 'A', '-', 'B', 'C']);
});

it('moves the workout on when a day passes with nothing marked', () => {
  // On the 24th, with nothing on the 23rd, that day was the rest and A is asked for now.
  expect(letters('2026-12-24', '2026-12-22')).toEqual(['-', 'B', 'C', '-', 'A', 'B', 'C']);
});

it('says nothing of a date outside the phase', () => {
  expect(trainingOn(plan, ['2026-12-17'], '2026-12-22').size).toBe(0);
});
