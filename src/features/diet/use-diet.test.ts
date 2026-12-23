import { currentWrites, setQueueOwner, writesSince } from '@/lib/sync-queue';

import { markMeal, writeShopping } from './persist';
import { liveDiet, type Diet } from './use-diet';

jest.mock('@/lib/supabase', () => ({ supabase: {} }));
jest.mock('@/lib/storage', () => {
  const kept = new Map<string, string>();
  return {
    appStorage: { getString: (key: string) => kept.get(key) },
    readJson: (_: unknown, key: string, schema: { parse: (value: unknown) => unknown }) =>
      kept.has(key) ? schema.parse(JSON.parse(kept.get(key) as string)) : null,
    writeJson: (_: unknown, key: string, value: unknown) => kept.set(key, JSON.stringify(value)),
  };
});

const saved: Diet = {
  phases: [],
  plans: [],
  foods: [],
  mealLogs: [{ mealId: 'dinner', date: '2026-12-22', done: false }],
  shoppingLogs: [],
  reminders: [],
  habits: [],
  habitLogs: [],
  hardDays: [],
  checkins: [],
  readAt: 1,
};

const live = () => liveDiet(saved, writesSince(saved.readAt, currentWrites()));

beforeAll(() => setQueueOwner('me'));

it('shows a meal marked without signal, read back from the phone', () => {
  markMeal({ userId: 'me', mealId: 'dinner', date: '2026-12-22', done: true });
  expect(live().mealLogs).toEqual([{ mealId: 'dinner', date: '2026-12-22', done: true }]);
});

it('takes the mark back', () => {
  markMeal({ userId: 'me', mealId: 'dinner', date: '2026-12-22', done: false });
  expect(live().mealLogs[0].done).toBe(false);
});

it('keeps an item bought in one week apart from the next one', () => {
  const log = { itemId: 'eggs', checked: true, leftover: null, paid: 23.9 };
  writeShopping('me', [
    { ...log, weekStart: '2026-12-19' },
    { ...log, weekStart: '2026-12-26', checked: false, paid: null },
  ]);
  expect(live().shoppingLogs.map((row) => [row.weekStart, row.checked, row.paid])).toEqual([
    ['2026-12-19', true, 23.9],
    ['2026-12-26', false, null],
  ]);
});
