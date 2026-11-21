import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Linking, Text, View } from 'react-native';

import { Button } from '@/components/ui/button';
import { Screen } from '@/components/ui/screen';
import { completeOnboarding } from '@/features/onboarding/complete';
import { useOnboardingDraft } from '@/features/onboarding/store';
import { useSession } from '@/features/auth/session-provider';
import { scheduleTestAlarm } from '@/lib/notifications';
import { strings } from '@/strings';

type Stage = 'ready' | 'scheduled' | 'help';

/**
 * A notification sound is silenced by silent mode and by focus modes, so the only
 * honest check is to fire one and ask whether I heard it.
 */
export default function TestAlarmScreen() {
  const router = useRouter();
  const { session, refreshProfile } = useSession();
  const draft = useOnboardingDraft();
  const [stage, setStage] = useState<Stage>('ready');
  const [saving, setSaving] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);

  const fire = async () => {
    await scheduleTestAlarm();
    setStage('scheduled');
  };

  const finish = async () => {
    if (!session) {
      return;
    }

    setSaving(true);
    setFailure(null);

    try {
      await completeOnboarding(session.user.id, draft);
      await refreshProfile();
      draft.reset();
      router.replace('/');
    } catch {
      setFailure(strings.errors.unexpected);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Screen
      title={strings.onboarding.testAlarmTitle}
      subtitle={
        stage === 'help' ? strings.onboarding.testAlarmHelp : strings.onboarding.testAlarmBody
      }
      footer={
        stage === 'ready' ? (
          <>
            <Button label={strings.onboarding.testAlarm} onPress={fire} />
            <Button label={strings.common.skip} variant="ghost" onPress={finish} />
          </>
        ) : stage === 'scheduled' ? (
          <>
            <Button label={strings.onboarding.testAlarmHeard} onPress={finish} loading={saving} />
            <Button
              label={strings.onboarding.testAlarmNotHeard}
              variant="secondary"
              onPress={() => setStage('help')}
            />
          </>
        ) : (
          <>
            <Button
              label={strings.onboarding.openSettings}
              variant="secondary"
              onPress={() => Linking.openSettings()}
            />
            <Button label={strings.onboarding.testAlarm} variant="ghost" onPress={fire} />
            <Button label={strings.onboarding.finish} variant="ghost" onPress={finish} />
          </>
        )
      }
    >
      <View className="gap-4">
        {stage === 'scheduled' ? (
          <Text accessibilityLiveRegion="polite" className="font-medium text-lg text-text">
            {strings.onboarding.testAlarmScheduled}
          </Text>
        ) : null}

        {stage === 'help' ? (
          <Text className="font-bold text-lg text-text">
            {strings.onboarding.testAlarmHelpTitle}
          </Text>
        ) : null}

        {failure ? (
          <Text accessibilityLiveRegion="polite" className="font-medium text-base text-danger">
            {failure}
          </Text>
        ) : null}
      </View>
    </Screen>
  );
}
