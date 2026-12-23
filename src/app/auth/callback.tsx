import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, View } from 'react-native';

import { Button } from '@/components/ui/button';
import { Screen } from '@/components/ui/screen';
import { Muted } from '@/components/ui/typography';
import { exchangeLink } from '@/features/auth/exchange';
import { strings } from '@/strings';
import { useThemeColors } from '@/theme';

/** Where the email confirmation link lands. */
export default function AuthCallbackScreen() {
  const params = useLocalSearchParams();
  const router = useRouter();
  const colors = useThemeColors();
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

      // The guard decides where a confirmed account goes next.
      router.replace('/');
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
        title={strings.auth.confirmTitle}
        subtitle={failure}
        footer={
          <Button
            label={strings.auth.signIn}
            onPress={() => router.replace('/sign-in')}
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
      <ActivityIndicator color={colors.textMuted} />
      <Muted accessibilityLiveRegion="polite">{strings.auth.confirming}</Muted>
    </View>
  );
}
