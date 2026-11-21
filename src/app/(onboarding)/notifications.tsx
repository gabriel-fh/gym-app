import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Text, View } from 'react-native';

import { Button } from '@/components/ui/button';
import { Screen } from '@/components/ui/screen';
import { useOnboardingDraft } from '@/features/onboarding/store';
import {
  hasExactAlarmPermission,
  requestNotificationPermission,
} from '@/lib/notifications';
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
      subtitle={strings.onboarding.notificationBody}
      footer={
        <>
          <Button
            label={strings.onboarding.notificationAsk}
            onPress={ask}
            loading={asking}
            disabled={denied}
          />
          <Button
            label={denied ? strings.common.continue : strings.common.skip}
            variant="ghost"
            onPress={() => router.push('/test-alarm')}
          />
        </>
      }
    >
      <View className="gap-4">
        {denied ? (
          <Text accessibilityLiveRegion="polite" className="font-sans text-lg text-text-muted">
            {strings.onboarding.notificationDenied}
          </Text>
        ) : null}

        {exactAlarmMissing ? (
          <Text accessibilityLiveRegion="polite" className="font-sans text-lg text-text-muted">
            {strings.notifications.exactAlarmMissing}
          </Text>
        ) : null}
      </View>
    </Screen>
  );
}
