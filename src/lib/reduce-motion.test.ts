import { act, renderHook } from '@testing-library/react-native';
import { AccessibilityInfo } from 'react-native';

import { useReduceMotion } from './reduce-motion';

jest.mock('react-native-reanimated', () => ({ useReducedMotion: () => false }));

describe('useReduceMotion', () => {
  it('follows the system setting changed while the app runs', async () => {
    let changed: (enabled: boolean) => void = () => undefined;
    jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(false);
    jest.spyOn(AccessibilityInfo, 'addEventListener').mockImplementation(((
      _event: string,
      listener: (enabled: boolean) => void,
    ) => {
      changed = listener;
      return { remove: () => undefined };
    }) as typeof AccessibilityInfo.addEventListener);

    const { result } = await renderHook(() => useReduceMotion());
    expect(result.current).toBe(false);

    await act(async () => {
      changed(true);
    });
    expect(result.current).toBe(true);
  });
});
