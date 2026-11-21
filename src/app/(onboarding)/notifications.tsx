import { useRouter } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { Button } from '@/components/ui/button';
import { IconBadge } from '@/components/ui/icon-badge';
import { Screen } from '@/components/ui/screen';
import { Steps } from '@/components/ui/steps';
import { Muted } from '@/components/ui/typography';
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
        <>
          <Button
            label={strings.onboarding.notificationAsk}
            icon="bell-ring-outline"
            onPress={ask}
            loading={asking}
            disabled={denied}
          />
          <Button
            label={denied ? strings.common.continue : strings.common.skip}
            variant="ghost"
            size="md"
            onPress={() => router.push('/test-alarm')}
          />
        </>
      }
    >
      <View className="gap-6">
        <IconBadge name="bell-ring-outline" size={64} accent />
        <Muted className="text-[17px]">{strings.onboarding.notificationBody}</Muted>

        {denied ? (
          <View
            accessibilityLiveRegion="polite"
            className="rounded-sm bg-surface-muted p-4"
          >
            <Muted className="text-[15px]">{strings.onboarding.notificationDenied}</Muted>
          </View>
        ) : null}

        {exactAlarmMissing ? (
          <View
            accessibilityLiveRegion="polite"
            className="rounded-sm bg-surface-muted p-4"
          >
            <Muted className="text-[15px]">{strings.notifications.exactAlarmMissing}</Muted>
          </View>
        ) : null}
      </View>
    </Screen>
  );
}
