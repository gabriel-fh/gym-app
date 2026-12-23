import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { Alert, FlatList } from 'react-native';

import { strings } from '@/strings';

import { BodyPhotos } from './body-photos';

const mockDrawn: string[] = [];
const mockDeleted: string[] = [];
let mockLeave: (() => void) | undefined;

// Dragging and pinching only exist on a phone; what they compute is tested in zoom.test.ts.
jest.mock('react-native-reanimated', () => ({
  __esModule: true,
  default: { View: jest.requireActual('react-native').View },
  Easing: { bezier: () => undefined },
  useAnimatedStyle: () => ({}),
  useReducedMotion: () => true,
  useSharedValue: () => ({ get: () => 1, set: () => undefined }),
}));
jest.mock('react-native-worklets', () => ({ scheduleOnRN: jest.fn() }));
jest.mock('react-native-gesture-handler', () => ({
  GestureDetector: ({ children }: { children: unknown }) => children,
  GestureHandlerRootView: jest.requireActual('react-native').View,
  usePanGesture: jest.fn(),
  usePinchGesture: jest.fn(),
  useSimultaneousGestures: jest.fn(),
  useTapGesture: jest.fn(),
}));
jest.mock('@/components/ui/reacticx/atoms/pressable', () => ({
  Pressable: jest.requireActual('react-native').Pressable,
}));

jest.mock('expo-router', () => {
  const { useEffect } = jest.requireActual('react');
  return {
    DarkTheme: { colors: {} },
    DefaultTheme: { colors: {} },
    useFocusEffect: (effect: () => () => void) =>
      useEffect(() => {
        mockLeave = effect();
      }, [effect]),
  };
});

jest.mock('@/features/diet/own-photo', () => ({
  readBodyPhotos: async () =>
    [
      { month: '2026-11', path: 'user-photos:me/body/2026-11-a.jpg' },
      { month: '2026-12', path: 'user-photos:me/body/2026-12-a.jpg' },
      { month: '2026-12', path: 'user-photos:me/body/2026-12-b.jpg' },
    ].filter(({ path }) => !mockDeleted.includes(path)),
  removeBodyPhoto: async (path: string) => mockDeleted.push(path) > 0,
}));

jest.mock('@/features/diet/photos', () => ({
  DietImage: ({ path }: { path: string }) => {
    mockDrawn.push(path);
    return null;
  },
}));

jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));

async function open() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
  await render(
    <QueryClientProvider client={client}>
      <BodyPhotos userId="me" />
    </QueryClientProvider>,
  );
  return screen.findByText(strings.focus.openGallery);
}

beforeEach(() => {
  mockDrawn.length = 0;
  mockDeleted.length = 0;
});

it('draws no photo until the gallery is asked for, and closes it on leaving', async () => {
  const toggle = await open();
  expect(screen.getByText('3 fotos')).toBeTruthy();
  expect(mockDrawn).toEqual([]);

  await fireEvent.press(toggle);
  expect(new Set(mockDrawn).size).toBe(3);

  await act(async () => mockLeave?.());
  expect(screen.queryByText(strings.focus.closeGallery)).toBeNull();
  expect(screen.getByText(strings.focus.openGallery)).toBeTruthy();
});

it('opens the photo touched and steps through them, across the months', async () => {
  await fireEvent.press(await open());
  await fireEvent.press(screen.getByLabelText('Abrir a foto 2 de Dezembro 2026'));
  expect(screen.getByText('Foto 2 de 2')).toBeTruthy();

  await fireEvent.press(screen.getByLabelText(strings.focus.nextPhoto));
  expect(screen.getByText('Foto 1 de 1')).toBeTruthy();
  expect(screen.getByLabelText(strings.focus.nextPhoto)).toBeDisabled();

  await fireEvent.press(screen.getByLabelText(strings.focus.previousPhoto));
  expect(screen.getByText('Foto 2 de 2')).toBeTruthy();

  await fireEvent.press(screen.getByLabelText(strings.common.close));
  expect(screen.queryByText('Foto 2 de 2')).toBeNull();
});

it('draws the pages once it knows its size, and turns to where the swipe stopped', async () => {
  await fireEvent.press(await open());
  await fireEvent.press(screen.getByLabelText('Abrir a foto 1 de Dezembro 2026'));
  await fireEvent(screen.getByTestId('photo-pager'), 'layout', {
    nativeEvent: { layout: { width: 400, height: 700, x: 0, y: 0 } },
  });

  await fireEvent(screen.getByTestId('photo-pages'), 'momentumScrollEnd', {
    nativeEvent: { contentOffset: { x: 400, y: 0 } },
  });
  expect(screen.getByText('Foto 2 de 2')).toBeTruthy();
});

it('goes to the photo before when the last one is deleted', async () => {
  const scroll = jest.spyOn(FlatList.prototype, 'scrollToIndex').mockImplementation(() => {});
  jest.spyOn(Alert, 'alert').mockImplementation((_title, _message, buttons) => {
    buttons?.find(({ style }) => style === 'destructive')?.onPress?.();
  });

  await fireEvent.press(await open());
  await fireEvent.press(screen.getByLabelText('Abrir a foto 1 de Novembro 2026'));
  await fireEvent(screen.getByTestId('photo-pager'), 'layout', {
    nativeEvent: { layout: { width: 400, height: 700, x: 0, y: 0 } },
  });
  await fireEvent.press(screen.getByLabelText(strings.focus.deletePhoto));

  expect(await screen.findByText('Foto 2 de 2')).toBeTruthy();
  expect(scroll).toHaveBeenCalledWith({ index: 1, animated: false });
});
