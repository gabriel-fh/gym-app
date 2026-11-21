import { Stack } from 'expo-router';

import { ErrorScreen } from '@/components/ui/error-screen';
import { recordError } from '@/lib/error-reporting';

export function ErrorBoundary({ error, retry }: { error: Error; retry: () => void }) {
  recordError('auth', error);
  return <ErrorScreen error={error} retry={retry} origin="auth" />;
}

export default function AuthLayout() {
  return <Stack screenOptions={{ headerShown: false, animation: 'fade' }} />;
}
