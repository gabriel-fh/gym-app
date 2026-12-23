import { act, fireEvent, render } from '@testing-library/react-native';
import { router } from 'expo-router';

import WorkoutPreviewScreen from '@/app/workout/[id]';
import { loadSessionDraft } from '@/features/session/load-workout';

const mockStore = {
  draft: null as null | { localDate: string; programWorkoutId: string; workoutCode: string },
  ready: true,
  start: jest.fn((draft) => {
    mockStore.draft = draft;
  }),
  finish: jest.fn(),
};
const mockToday = {
  localDate: '2026-12-22',
  program: { id: 'phase' },
  inPhase: true,
  doneToday: false,
  weekNumber: 4,
};

jest.mock('expo-router', () => ({
  DarkTheme: { colors: {} },
  DefaultTheme: { colors: {} },
  router: { push: jest.fn(), replace: jest.fn() },
  useLocalSearchParams: () => ({ id: 'b' }),
}));
jest.mock('@/components/ui/screen', () => ({
  Screen: ({ children, footer }: { children: unknown; footer: unknown }) => [children, footer],
}));
jest.mock('@/components/ui/back', () => ({ Back: () => null }));
jest.mock('@/components/ui/button', () => {
  const { Text } = jest.requireActual('react-native');
  return {
    Button: ({ label, onPress }: { label: string; onPress: () => void }) => (
      <Text onPress={onPress}>{label}</Text>
    ),
  };
});
jest.mock('@/features/today/exercise-row', () => ({ ExerciseRow: () => null }));
jest.mock('@/features/today/workout-skeleton', () => ({ WorkoutSkeleton: () => null }));
jest.mock('@/features/auth/session-provider', () => ({
  useSession: () => ({ session: { user: { id: 'me' } }, profile: null }),
}));
jest.mock('@/features/settings/settings', () => ({
  parseSettings: () => ({ restSound: 'soft' }),
}));
jest.mock('@/features/session/load-workout', () => ({
  loadSessionDraft: jest.fn(async (options) => options),
  PrescriptionUnavailableError: class extends Error {},
}));
jest.mock('@/features/session/store', () => ({
  useSessionStore: Object.assign((read: (state: unknown) => unknown) => read(mockStore), {
    getState: () => mockStore,
  }),
}));
jest.mock('./use-today', () => ({
  usePlan: () => ({ data: {}, isLoading: false }),
  useToday: () => ({ data: mockToday }),
  workoutOn: () => ({ id: 'b', code: 'B', name: 'Perna', exerciseCount: 0, exercises: [] }),
}));

beforeEach(() => {
  jest.clearAllMocks();
  mockStore.draft = null;
});

const tap = async (label: string) => {
  const screen = await render(<WorkoutPreviewScreen />);
  await act(async () => {
    fireEvent.press(screen.getByText(label));
  });
};

it('starts the workout being read, written for the week of today', async () => {
  await tap('Começar treino');

  expect(loadSessionDraft).toHaveBeenCalledWith(
    expect.objectContaining({ programWorkoutId: 'b', localDate: '2026-12-22', weekNumber: 4 }),
  );
  expect(router.replace).toHaveBeenCalledWith('/session');
});

it('goes back to it once it is open', async () => {
  mockStore.draft = { localDate: '2026-12-22', programWorkoutId: 'b', workoutCode: 'B' };
  await tap('Continuar treino');

  expect(loadSessionDraft).not.toHaveBeenCalled();
  expect(router.replace).toHaveBeenCalledWith('/session');
});

it('leads to the other workout when that is the one open', async () => {
  mockStore.draft = { localDate: '2026-12-22', programWorkoutId: 'a', workoutCode: 'A' };
  await tap('Continuar treino A');

  expect(mockStore.start).not.toHaveBeenCalled();
  expect(router.replace).toHaveBeenCalledWith('/session');
});
