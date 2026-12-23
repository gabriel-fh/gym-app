import { act, fireEvent, render, screen } from '@testing-library/react-native';

import { HabitRow } from './habit-row';
import { MonthGrid } from './month-grid';
import type { MonthDay } from './use-month';

jest.mock('@/lib/supabase', () => ({ supabase: {} }));
jest.mock('@/lib/haptics', () => ({ haptics: { mark: jest.fn() } }));
jest.mock('@/lib/reduce-motion', () => ({ useReduceMotion: () => true }));
jest.mock('react-native-reanimated', () => {
  const { View } = jest.requireActual('react-native');
  return {
    __esModule: true,
    default: { View },
    Easing: { inOut: () => undefined, ease: undefined },
    cancelAnimation: () => undefined,
    useAnimatedStyle: (style: () => object) => style(),
    useSharedValue: (value: number) => ({ get: () => value, set: () => undefined }),
    withRepeat: () => 1,
    withTiming: () => 1,
  };
});
jest.mock('expo-router', () => ({ DarkTheme: { colors: {} }, DefaultTheme: { colors: {} } }));

const TODAY = '2026-12-22';

const days: MonthDay[] = Array.from({ length: 42 }, (_, index) => {
  const at = new Date(2026, 10, 29 + index);
  const date = [at.getFullYear(), at.getMonth() + 1, at.getDate()]
    .map((part) => String(part).padStart(2, '0'))
    .join('-');
  const planned = date === '2026-12-23';

  return {
    date,
    inMonth: date.startsWith('2026-12'),
    outcome: date === '2026-12-21' || date === TODAY ? 'done' : planned ? 'planned' : 'rest',
    isToday: date === TODAY,
    kind: null,
    code: planned ? 'B' : null,
    title: null,
  };
});

const grid = (isWaiting: (date: string) => boolean, onPick = jest.fn()) => (
  <MonthGrid days={days} today={TODAY} open={null} isWaiting={isWaiting} onPick={onPick} />
);

it('has every date in place and says nothing of a day still loading', async () => {
  await render(grid(() => true));

  expect(screen.getAllByRole('button')).toHaveLength(42);
  expect(screen.getByLabelText('Dia 21')).toBeTruthy();
  expect(screen.getByLabelText('Dia 22, hoje')).toBeTruthy();
  expect(screen.queryByText('B')).toBeNull();
});

it('says what each day was, and that today is both today and done', async () => {
  const onPick = jest.fn();
  await render(grid(() => false, onPick));

  expect(screen.getByLabelText('Dia 21, feito')).toBeTruthy();
  expect(screen.getByLabelText('Dia 22, hoje, feito')).toBeTruthy();
  expect(screen.getByText('B')).toBeTruthy();

  await act(async () => fireEvent.press(screen.getByLabelText('Dia 23, treino B')));
  expect(onPick).toHaveBeenCalledWith(expect.objectContaining({ date: '2026-12-23' }));
});

it('waits for the days ahead alone when only the plan is missing', async () => {
  await render(grid((date) => date >= TODAY));

  expect(screen.getByLabelText('Dia 21, feito')).toBeTruthy();
  expect(screen.queryByText('B')).toBeNull();
});

it('takes the last marked block of a habit back', async () => {
  const onChange = jest.fn();
  await render(
    <HabitRow
      habit={{ name: 'Assoalho pélvico', min: 2, max: 3, minutes: 5 }}
      count={2}
      onChange={onChange}
    />,
  );

  await act(async () => fireEvent.press(screen.getByLabelText('Assoalho pélvico, 2')));
  expect(onChange).toHaveBeenLastCalledWith(1);
  await act(async () => fireEvent.press(screen.getByLabelText('Assoalho pélvico, 3')));
  expect(onChange).toHaveBeenLastCalledWith(3);
});
