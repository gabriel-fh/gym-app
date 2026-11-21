import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Linking, View } from 'react-native';

import { Button } from '@/components/ui/button';
import { FormError } from '@/components/ui/form-error';
import { IconBadge } from '@/components/ui/icon-badge';
import { Screen } from '@/components/ui/screen';
import { Steps } from '@/components/ui/steps';
import { Body, Muted } from '@/components/ui/typography';
import { useSession } from '@/features/auth/session-provider';
import { completeOnboarding } from '@/features/onboarding/complete';
import { useOnboardingDraft } from '@/features/onboarding/store';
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
      headerRight={<Steps current={6} total={6} />}
      footer={
        stage === 'ready' ? (
          <>
            <Button label={strings.onboarding.testAlarm} icon="alarm" onPress={fire} />
            <Button
              label={strings.common.skip}
              variant="ghost"
              size="md"
              onPress={finish}
              loading={saving}
            />
          </>
        ) : stage === 'scheduled' ? (
          <>
            <Button
              label={strings.onboarding.testAlarmHeard}
              icon="check"
              onPress={finish}
              loading={saving}
            />
            <Button
              label={strings.onboarding.testAlarmNotHeard}
              variant="secondary"
              size="md"
              onPress={() => setStage('help')}
            />
          </>
        ) : (
          <>
            <Button
              label={strings.onboarding.openSettings}
              variant="secondary"
              icon="cog-outline"
              onPress={() => Linking.openSettings()}
            />
            <Button
              label={strings.onboarding.finish}
              variant="ghost"
              size="md"
              onPress={finish}
              loading={saving}
            />
          </>
        )
      }
    >
      <View className="gap-6">
        <IconBadge
          name={stage === 'scheduled' ? 'alarm-check' : stage === 'help' ? 'alarm-off' : 'alarm'}
          size={64}
          accent={stage !== 'help'}
        />

        {stage === 'help' ? (
          <View className="gap-3">
            <Body className="font-bold text-xl">{strings.onboarding.testAlarmHelpTitle}</Body>
            <Muted className="text-[17px]">{strings.onboarding.testAlarmHelp}</Muted>
          </View>
        ) : (
          <Muted className="text-[17px]">
            {stage === 'scheduled'
              ? strings.onboarding.testAlarmScheduled
              : strings.onboarding.testAlarmBody}
          </Muted>
        )}

        <FormError message={failure} />
      </View>
    </Screen>
  );
}
