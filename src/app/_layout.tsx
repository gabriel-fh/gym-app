import '../global.css';

import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Stack, ThemeProvider } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { LogBox } from 'react-native';
import { BottomSheetModalProvider } from '@gorhom/bottom-sheet';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { SplashTransition } from '@/components/brand/splash-transition';
import { ErrorScreen } from '@/components/ui/error-screen';
import { SessionProvider, useSession } from '@/features/auth/session-provider';
import { applyStoredTheme } from '@/features/settings/theme-preference';
import { useAuthGuard } from '@/features/auth/use-auth-guard';
import { usePhaseChannel } from '@/features/phase/use-proposed';
import { parseSettings } from '@/features/settings/settings';
import { useWorkoutReminders } from '@/features/settings/use-reminders';
import { useToday } from '@/features/today/use-today';
import { useAlarmDeepLink } from '@/features/session/use-alarm-deep-link';
import { useRestEnds } from '@/features/session/use-rest-ends';
import { installGlobalErrorHandlers, recordError } from '@/lib/error-reporting';
import { isoWeekday } from '@/lib/local-date';
import { migrateStorage } from '@/lib/storage';
import { BugSheet } from '@/features/bugs/bug-sheet';
import { useBugFlush } from '@/features/bugs/use-bug-flush';
import { useFlushOnReconnect } from '@/lib/sync';
import { navigationThemes, useScheme } from '@/theme';

SplashScreen.preventAutoHideAsync();
SplashScreen.setOptions({ duration: 200, fade: true });
installGlobalErrorHandlers();
migrateStorage();

if (__DEV__) {
  // Comes from the development client's own interface, not from this app, and its
  // toast sits on top of the tab bar.
  LogBox.ignoreLogs(['ImageBackground is deprecated']);
}

// Before the first frame, so the app never opens in the wrong theme.
applyStoredTheme();

// Training data is read far more often than it changes, and the phone is often
// offline in the middle of a set.
const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 60_000,
      retry: 2,
      refetchOnWindowFocus: false,
    },
  },
});

export function ErrorBoundary({ error, retry }: { error: Error; retry: () => void }) {
  recordError('root-layout', error);
  return <ErrorScreen error={error} retry={retry} origin="root-layout" />;
}

function Routes() {
  const { session, profile } = useSession();
  const today = useToday(session?.user.id);

  const weekdays = (today.data?.week ?? [])
    .filter((day) => day.kind === 'workout')
    .map((day) => isoWeekday(day.date));

  useAuthGuard();
  useWorkoutReminders(parseSettings(profile?.settings), weekdays);
  useAlarmDeepLink();
  usePhaseChannel(session?.user.id);
  useRestEnds();
  // Everything the session writes waits in the queue until someone sends it, and
  // only a signed-in app has rows the server will accept.
  useFlushOnReconnect(session !== null);
  useBugFlush(session?.user.id ?? null);

  return <Stack screenOptions={{ headerShown: false }} />;
}

export default function RootLayout() {
  const scheme = useScheme();

  useEffect(() => {
    SplashScreen.hide();
  }, []);

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider>
        <ThemeProvider value={navigationThemes[scheme]}>
          <QueryClientProvider client={queryClient}>
            <BottomSheetModalProvider>
              <SessionProvider>
                <StatusBar style={scheme === 'dark' ? 'light' : 'dark'} />
                <Routes />
                <BugSheet />
                <SplashTransition />
              </SessionProvider>
            </BottomSheetModalProvider>
          </QueryClientProvider>
        </ThemeProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}
