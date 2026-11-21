import { Stack } from 'expo-router';

import { ErrorScreen } from '@/components/ui/error-screen';
import { recordError } from '@/lib/error-reporting';

export function ErrorBoundary({ error, retry }: { error: Error; retry: () => void }) {
  recordError('onboarding', error);
  return <ErrorScreen error={error} retry={retry} origin="onboarding" />;
}

export default function OnboardingLayout() {
  return <Stack screenOptions={{ headerShown: false }} />;
}
