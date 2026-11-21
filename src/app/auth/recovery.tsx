import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Text, View } from 'react-native';

import { Button } from '@/components/ui/button';
import { Screen } from '@/components/ui/screen';
import { exchangeLink } from '@/features/auth/exchange';
import { strings } from '@/strings';

/** Where the password reset link lands. The session it opens is only good for
 * setting a new password, so it goes straight to that screen. */
export default function AuthRecoveryScreen() {
  const params = useLocalSearchParams();
  const router = useRouter();
  const [failure, setFailure] = useState<string | null>(null);

  useEffect(() => {
    let active = true;

    exchangeLink(params).then((message) => {
      if (!active) {
        return;
      }

      if (message) {
        setFailure(message);
        return;
      }

      router.replace('/new-password');
    });

    return () => {
      active = false;
    };
    // The link is read once, on arrival.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (failure) {
    return (
      <Screen
        title={strings.auth.forgotTitle}
        subtitle={failure}
        footer={
          <Button
            label={strings.auth.forgotPassword}
            onPress={() => router.replace('/forgot-password')}
            variant="secondary"
          />
        }
      >
        {null}
      </Screen>
    );
  }

  return (
    <View className="flex-1 items-center justify-center gap-4 bg-background">
      <ActivityIndicator />
      <Text className="font-sans text-lg text-text-muted">{strings.auth.confirming}</Text>
    </View>
  );
}
