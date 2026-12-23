import { act, render, screen } from '@testing-library/react-native';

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
jest.mock('@/lib/supabase', () => ({ supabase: {} }));
jest.mock('@/lib/use-local-date', () => ({ useLocalDate: () => '2026-12-22' }));
jest.mock('@/features/diet/use-diet', () => ({
  useDiet: () => ({
    diet: { phases: [], habits: [], habitLogs: [], checkins: [] },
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
