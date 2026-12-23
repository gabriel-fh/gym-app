import { plan } from '@/features/diet/fixture';
import { menuWeek } from '@/features/diet/model';
import type { Diet } from '@/features/diet/use-diet';

import { checkinOf, habitWeeks } from './energy';

const habit = (id: string, name: string, times = 1) => ({
  id,
  programId: 'phase-1',
  name,
  times,
});

const diet: Diet = {
  phases: [{ id: 'phase-1', starts_on: '2026-12-18', ends_on: '2027-01-28', status: 'active' }],
  plans: [plan],
  foods: [],
  mealLogs: [],
  shoppingLogs: [],
  reminders: [],
  habits: [
    habit('floor', 'Assoalho pélvico', 2),
    habit('hiit', 'HIIT de 7 minutos'),
    habit('walk', 'Caminhada rápida'),
    habit('sleep', 'Sono de 7 h ou mais'),
    { ...habit('old', 'Caminhada leve'), programId: 'phase-0' },
  ],
  habitLogs: [
    { habitId: 'floor', date: '2026-12-20', count: 1, version: null },
    { habitId: 'floor', date: '2026-12-21', count: 2, version: null },
  ],
  hardDays: [],
  checkins: [{ weekStart: '2026-12-20', energy: 7, sleep: null, mood: null, libido: null }],
  readAt: 0,
};

it('gathers sleep, walks and pelvic floor of the phase, and nothing else', () => {
  const rows = habitWeeks(diet, menuWeek('2026-12-22'), '2026-12-22');
  expect(rows.map((row) => row.habit.id)).toEqual(['sleep', 'walk', 'floor']);
  expect(rows[2].cells).toEqual(['part', 'done', 'none', 'ahead', 'ahead', 'ahead', 'ahead']);
  expect(rows[2].counts).toEqual([1, 2, 0, 0, 0, 0, 0]);
});

it('leaves blank what was not answered', () => {
  expect(checkinOf(diet, '2026-12-20')).toMatchObject({ energy: 7, sleep: null });
  expect(checkinOf(diet, '2026-12-27').energy).toBeNull();
});
