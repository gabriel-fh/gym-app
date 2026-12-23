import { useRouter } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { Button } from '@/components/ui/button';
import { Screen } from '@/components/ui/screen';
import { Steps } from '@/components/ui/steps';
import { TextAction } from '@/components/ui/text-action';
import { Body, Muted } from '@/components/ui/typography';
import { useOnboardingDraft } from '@/features/onboarding/store';
import { hasExactAlarmPermission, requestNotificationPermission } from '@/lib/notifications';
import { strings } from '@/strings';

/** Explains the alarm before Android asks, so the prompt is not a surprise. */
export default function NotificationsScreen() {
  const router = useRouter();
  const { set } = useOnboardingDraft();
  const [denied, setDenied] = useState(false);
  const [exactAlarmMissing, setExactAlarmMissing] = useState(false);
  const [asking, setAsking] = useState(false);

  const ask = async () => {
    setAsking(true);
    const granted = await requestNotificationPermission();
    set({ notificationsGranted: granted });
    setDenied(!granted);

    if (granted) {
      setExactAlarmMissing(!(await hasExactAlarmPermission()));
    }

    setAsking(false);

    if (granted) {
      router.push('/test-alarm');
    }
  };

  return (
    <Screen
      title={strings.onboarding.notificationTitle}
      headerRight={<Steps current={5} total={6} />}
      footer={
        denied ? (
          <Button label={strings.common.continue} onPress={() => router.push('/test-alarm')} />
        ) : (
          <View className="flex-row items-center justify-between gap-4">
            <TextAction
              label={strings.common.skip}
              tone="muted"
              onPress={() => router.push('/test-alarm')}
            />
            <Button
              label={strings.onboarding.notificationAsk}
              fullWidth={false}
              onPress={ask}
              loading={asking}
            />
          </View>
        )
      }
    >
      <View className="gap-6">
        <Muted>{strings.onboarding.notificationBody}</Muted>

        {denied ? (
          <View accessibilityLiveRegion="polite" className="rounded-md bg-surface p-4">
            <Body>{strings.onboarding.notificationDenied}</Body>
          </View>
        ) : null}

        {exactAlarmMissing ? (
          <View accessibilityLiveRegion="polite" className="rounded-md bg-surface p-4">
            <Body>{strings.notifications.exactAlarmMissing}</Body>
          </View>
        ) : null}
      </View>
    </Screen>
  );
}
