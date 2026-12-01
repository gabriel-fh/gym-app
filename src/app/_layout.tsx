import '../global.css';

import { PersistQueryClientProvider } from '@tanstack/react-query-persist-client';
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
import { livePlan, useToday, type TodayPlan } from '@/features/today/use-today';
import { useAlarmDeepLink } from '@/features/session/use-alarm-deep-link';
import { useRestEnds } from '@/features/session/use-rest-ends';
import { installGlobalErrorHandlers, recordError } from '@/lib/error-reporting';
import { persistOptions, queryClient } from '@/lib/query-client';
import { migrateStorage } from '@/lib/storage';
import { BugSheet } from '@/features/bugs/bug-sheet';
import { useBugFlush } from '@/features/bugs/use-bug-flush';
import { onLanded, useFlushOnReconnect } from '@/lib/sync';
import { onEnqueue } from '@/lib/sync-queue';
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

export function ErrorBoundary({ error, retry }: { error: Error; retry: () => void }) {
  recordError('root-layout', error);
  return <ErrorScreen error={error} retry={retry} origin="root-layout" />;
}

function Routes() {
  const { session, profile } = useSession();
  const today = useToday(session?.user.id);

  // The days the queue offers a workout on, so a carried one still rings and a day whose
  // workout is already done does not.
  const workoutDates = today.data?.workoutDates ?? [];

  useAuthGuard();
  useWorkoutReminders(parseSettings(profile?.settings), workoutDates);
  useAlarmDeepLink();
  usePhaseChannel(session?.user.id);
  useRestEnds();
  // Everything the session writes waits in the queue until someone sends it, and
  // only a signed-in app has rows the server will accept.
  useFlushOnReconnect(session !== null);
  useBugFlush(session?.user.id ?? null);

  // A finished workout or a skip that reached the server leaves the phone's queue, which
  // the plan was read with, so the screens of the schedule read the plan again.
  // What the phone writes is folded into the saved plan at once, so it stays there after
  // the queue hands it to the server and until the plan is read again.
  useEffect(
    () =>
      onEnqueue(() => {
        queryClient.setQueriesData<TodayPlan>({ queryKey: ['today'] }, (plan) =>
          plan ? livePlan(plan) : plan,
        );
      }),
    [],
  );

  useEffect(
    () =>
      onLanded((tables) => {
        if (tables.includes('sessions') || tables.includes('day_changes')) {
          for (const key of ['today', 'month', 'day', 'progress']) {
            void queryClient.invalidateQueries({ queryKey: [key] });
          }
        }
      }),
    [],
  );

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
          <PersistQueryClientProvider client={queryClient} persistOptions={persistOptions}>
            <BottomSheetModalProvider>
              <SessionProvider>
                <StatusBar style={scheme === 'dark' ? 'light' : 'dark'} />
                <Routes />
                <BugSheet />
                <SplashTransition />
              </SessionProvider>
            </BottomSheetModalProvider>
          </PersistQueryClientProvider>
        </ThemeProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}
