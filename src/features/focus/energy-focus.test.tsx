import { act, fireEvent, render, screen } from '@testing-library/react-native';

import { queueHabit } from '@/features/calendar/persist';
import { writeCheckin } from '@/features/diet/persist';

import { EnergyFocus } from './energy-focus';

type Bar = {
  accessibilityLabel: string;
  value: number;
  onValueChange: (value: number) => void;
  onRelease: () => void;
};
const mockBars: Record<string, Bar> = {};

jest.mock('@/components/ui/reacticx/molecules/range-slider', () => ({
  __esModule: true,
  default: (props: Bar) => {
    mockBars[props.accessibilityLabel] = props;
    return null;
  },
}));
jest.mock('@/components/ui/skeleton', () => ({ Skeleton: () => null, SkeletonScreen: () => null }));
jest.mock('@/features/diet/persist', () => ({ writeCheckin: jest.fn() }));
jest.mock('@/features/calendar/persist', () => ({ queueHabit: jest.fn() }));
jest.mock('@/lib/supabase', () => ({ supabase: {} }));
jest.mock('@/lib/use-local-date', () => ({ useLocalDate: () => '2026-12-22' }));
let mockCount = 1;
jest.mock('@/features/diet/use-diet', () => ({
  useDiet: () => ({
    diet: {
      phases: [{ id: 'phase-1', starts_on: '2026-12-18', ends_on: '2027-01-28', status: 'active' }],
      habits: [
        { id: 'floor', programId: 'phase-1', name: 'Assoalho pélvico', times: 3, minutes: 5 },
      ],
      habitLogs: [{ habitId: 'floor', date: '2026-12-22', count: mockCount, version: 4 }],
      checkins: [],
    },
    isLoading: false,
    refetch: jest.fn(),
  }),
}));
jest.mock('expo-router', () => ({ DarkTheme: { colors: {} }, DefaultTheme: { colors: {} } }));

it('writes the answer once, when the hand leaves the bar', async () => {
  await render(<EnergyFocus userId="me" />);

  for (const step of [2, 3, 4, 5, 6]) {
    await act(async () => mockBars.Energia.onValueChange(step));
  }
  expect(writeCheckin).not.toHaveBeenCalled();
  expect(screen.getByText('5')).toBeTruthy();

  await act(async () => mockBars.Energia.onRelease());
  expect(writeCheckin).toHaveBeenCalledTimes(1);
  expect(writeCheckin).toHaveBeenCalledWith('me', expect.objectContaining({ energy: 5 }));
});

it('counts a habit of today one tap at a time and takes the last one back when full', async () => {
  await render(<EnergyFocus userId="me" />);
  expect(screen.getByText('Hoje: 1 de 3')).toBeTruthy();
  expect(screen.getByText('5 minutos cada')).toBeTruthy();

  await act(async () => fireEvent.press(screen.getByText('Fiz agora')));
  expect(queueHabit).toHaveBeenLastCalledWith({
    userId: 'me',
    habitId: 'floor',
    date: '2026-12-22',
    count: 2,
    shown: 4,
  });

  mockCount = 3;
  await screen.rerender(<EnergyFocus userId="me" />);
  await act(async () => fireEvent.press(screen.getByText('Desfazer')));
  expect(queueHabit).toHaveBeenLastCalledWith(expect.objectContaining({ count: 2 }));
});
