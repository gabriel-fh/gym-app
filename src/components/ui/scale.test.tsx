import { act, render, screen } from '@testing-library/react-native';

import { Scale } from './scale';

type Bar = {
  value: number;
  valueText: string;
  labels: Record<number, string>;
  onValueChange: (value: number) => void;
};
let mockBar: Bar;

jest.mock('@/components/ui/reacticx/molecules/range-slider', () => ({
  __esModule: true,
  default: (props: Bar) => {
    mockBar = props;
    return null;
  },
}));
jest.mock('expo-router', () => ({ DarkTheme: { colors: {} }, DefaultTheme: { colors: {} } }));

const words = (count: number) => Array.from({ length: count }, (_, index) => `palavra ${index}`);

it('writes both ends and the fives on the bar, each on its own step', async () => {
  await render(
    <Scale label="Energia" words={words(11)} startsAt={0} value={null} onChange={jest.fn()} />,
  );
  expect(mockBar.labels).toEqual({ 1: '0', 6: '5', 11: '10' });

  await screen.rerender(<Scale label="Sono" words={words(5)} value={null} onChange={jest.fn()} />);
  expect(mockBar.labels).toEqual({ 1: '1', 5: '5' });
});

it('keeps blank apart from zero', async () => {
  const onChange = jest.fn();
  await render(
    <Scale label="Reps" words={words(6)} startsAt={0} value={null} onChange={onChange} />,
  );
  expect(mockBar).toMatchObject({ value: 0, valueText: 'Em branco' });

  await act(async () => mockBar.onValueChange(1));
  expect(onChange).toHaveBeenLastCalledWith(0);
  await act(async () => mockBar.onValueChange(0));
  expect(onChange).toHaveBeenLastCalledWith(null);

  await screen.rerender(
    <Scale label="Reps" words={words(6)} startsAt={0} value={0} onChange={onChange} />,
  );
  expect(mockBar).toMatchObject({ value: 1, valueText: '0, palavra 0' });
});
