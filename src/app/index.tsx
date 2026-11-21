import Constants from 'expo-constants';
import { Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Mark } from '@/components/brand/mark';
import { ErrorScreen } from '@/components/ui/error-screen';
import { recordError } from '@/lib/error-reporting';
import { brand, useScheme } from '@/theme';

export function ErrorBoundary({ error, retry }: { error: Error; retry: () => void }) {
  recordError('today', error);
  return <ErrorScreen error={error} retry={retry} origin="today" />;
}

/** Placeholder for the Today screen. The real one arrives with the workout step. */
export default function TodayScreen() {
  const scheme = useScheme();

  return (
    <SafeAreaView className="flex-1 bg-background">
      <View className="flex-1 items-center justify-center gap-6 px-6">
        <Mark
          size={96}
          bars={scheme === 'dark' ? brand.chalk : brand.iron}
          stroke={brand.ember}
          label="Gym App"
        />
        <Text className="font-bold text-3xl text-text">{Constants.expoConfig?.name}</Text>
        <Text className="font-sans text-base text-text-muted">Fundação pronta.</Text>
        <Text className="font-medium text-5xl text-text" style={{ fontVariant: ['tabular-nums'] }}>
          01:30
        </Text>
        <Text className="font-medium text-5xl text-text" style={{ fontVariant: ['tabular-nums'] }}>
          11:11
        </Text>
      </View>
    </SafeAreaView>
  );
}
