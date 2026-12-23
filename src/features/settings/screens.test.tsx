import { act, fireEvent, render } from '@testing-library/react-native';
import { router } from 'expo-router';
import { Alert } from 'react-native';

import ProfileScreen from '@/app/(tabs)/profile';
import SettingsScreen from '@/app/settings';
import { saveSettings } from '@/features/settings/persist';
import { requestNotificationPermission } from '@/lib/notifications';
import { strings } from '@/strings';

const mockSignOut = jest.fn(async () => true);
const mockSettings: { reminderEnabled: boolean } = { reminderEnabled: true };

jest.mock('react-native-reanimated', () => {
  const { View } = jest.requireActual('react-native');
  return {
    __esModule: true,
    default: { View, createAnimatedComponent: (component: unknown) => component },
    interpolate: () => 0,
    interpolateColor: () => 'transparent',
    useAnimatedStyle: (style: () => unknown) => style(),
    useSharedValue: (value: unknown) => ({ value }),
    withSpring: (value: unknown) => value,
    withTiming: (value: unknown) => value,
  };
});
jest.mock('expo-router', () => ({
  DarkTheme: { colors: {} },
  DefaultTheme: { colors: {} },
  router: { push: jest.fn(), back: jest.fn() },
}));
jest.mock('@/components/ui/screen', () => ({
  Screen: ({ children }: { children: unknown }) => children,
}));
jest.mock('@/features/auth/session-provider', () => ({
  useSession: () => ({
    session: { user: { id: 'me' } },
    profile: { display_name: 'Ana', settings: mockSettings },
    refreshProfile: async () => undefined,
    signOut: mockSignOut,
  }),
}));
jest.mock('@/features/bugs/use-note-bug', () => ({ useNoteBug: () => jest.fn() }));
jest.mock('@/features/profile/details-sheet', () => ({ ProfileDetailsSheet: () => null }));
jest.mock('@/features/session/store', () => ({
  useSessionStore: { getState: () => ({ setSound: jest.fn() }) },
}));
jest.mock('@/features/settings/export', () => ({ exportData: jest.fn(), shareExport: jest.fn() }));
jest.mock('@/features/settings/persist', () => ({ saveSettings: jest.fn(async () => undefined) }));
jest.mock('@/features/settings/updates', () => ({
  runningUpdate: () => null,
  checkForUpdate: jest.fn(async () => 'none'),
}));
jest.mock('@/lib/notifications', () => ({
  getNotificationPermission: jest.fn(async () => false),
  hasExactAlarmPermission: jest.fn(async () => true),
  requestNotificationPermission: jest.fn(async () => true),
  requestExactAlarmPermission: jest.fn(async () => true),
  scheduleTestAlarm: jest.fn(async () => undefined),
}));

beforeEach(() => {
  jest.clearAllMocks();
  mockSettings.reminderEnabled = true;
});

describe('profile', () => {
  it('opens the change of password', async () => {
    const screen = await render(<ProfileScreen />);

    await act(async () => {
      fireEvent.press(screen.getByText(strings.auth.changePassword));
    });

    expect(router.push).toHaveBeenCalledWith('/change-password');
  });

  it('leaves the account only after the answer', async () => {
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
    const screen = await render(<ProfileScreen />);

    await act(async () => {
      fireEvent.press(screen.getByText(strings.auth.signOut));
    });
    expect(mockSignOut).not.toHaveBeenCalled();

    const buttons = alert.mock.calls[0][2];
    mockSignOut.mockResolvedValueOnce(false);
    await act(async () => {
      buttons?.find((button) => button.text === strings.auth.signOutYes)?.onPress?.();
    });
    expect(mockSignOut).toHaveBeenCalledTimes(1);
    expect(screen.getByText(strings.auth.signOutFailed)).toBeTruthy();
  });
});

describe('settings', () => {
  it('turns a switch from anywhere on its line, and the hour goes with the reminder', async () => {
    const screen = await render(<SettingsScreen />);
    expect(screen.getByText(strings.settings.reminderTime)).toBeTruthy();

    await act(async () => {
      fireEvent.press(screen.getByText(strings.settings.reminderOn));
    });

    expect(saveSettings).toHaveBeenCalledWith('me', expect.anything(), { reminderEnabled: false });
    expect(screen.queryByText(strings.settings.reminderTime)).toBeNull();
    expect(screen.getByText(strings.settings.quiet)).toBeTruthy();
  });

  it('steps the minutes by fifteen', async () => {
    const screen = await render(<SettingsScreen />);

    await act(async () => {
      fireEvent.press(
        screen.getByLabelText(`${strings.settings.reminderTime}: ${strings.settings.minuteMore}`),
      );
    });

    const [, before, change] = jest.mocked(saveSettings).mock.calls[0];
    expect(change).toEqual({ reminderMinute: (before.reminderMinute + 15) % 60 });
  });

  it('asks for a missing permission from its line and then settles it', async () => {
    const screen = await render(<SettingsScreen />);

    await act(async () => {
      fireEvent.press(screen.getByText(strings.settings.notificationsAsk));
    });

    expect(requestNotificationPermission).toHaveBeenCalled();
    expect(screen.getByText(strings.settings.notificationsOn)).toBeTruthy();
  });

  it('answers a search for updates on its own line', async () => {
    const screen = await render(<SettingsScreen />);

    await act(async () => {
      fireEvent.press(screen.getByText(strings.settings.updateCheck));
    });

    expect(screen.getByText(strings.settings.updateNone)).toBeTruthy();
  });
});
