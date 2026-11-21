import '../global.css';

import { Stack, ThemeProvider } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { SplashTransition } from '@/components/brand/splash-transition';
import { ErrorScreen } from '@/components/ui/error-screen';
import { installGlobalErrorHandlers, recordError } from '@/lib/error-reporting';
import { navigationThemes, useScheme } from '@/theme';

SplashScreen.preventAutoHideAsync();
SplashScreen.setOptions({ duration: 200, fade: true });
installGlobalErrorHandlers();

export function ErrorBoundary({ error, retry }: { error: Error; retry: () => void }) {
  recordError('root-layout', error);
  return <ErrorScreen error={error} retry={retry} origin="root-layout" />;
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
          <StatusBar style={scheme === 'dark' ? 'light' : 'dark'} />
          <Stack screenOptions={{ headerShown: false }} />
          <SplashTransition />
        </ThemeProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}
