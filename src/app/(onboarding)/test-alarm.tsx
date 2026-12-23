import { useRouter } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, Linking, View } from 'react-native';

import { Button } from '@/components/ui/button';
import { FormError } from '@/components/ui/form-error';
import { Screen } from '@/components/ui/screen';
import { Steps } from '@/components/ui/steps';
import { TextAction } from '@/components/ui/text-action';
import { Headline, Muted } from '@/components/ui/typography';
import { useSession } from '@/features/auth/session-provider';
import { completeOnboarding } from '@/features/onboarding/complete';
import { useOnboardingDraft } from '@/features/onboarding/store';
import { scheduleTestAlarm } from '@/lib/notifications';
import { strings } from '@/strings';
import { useThemeColors } from '@/theme';

type Stage = 'ready' | 'scheduled' | 'help';

/**
 * A notification sound is silenced by silent mode and by focus modes, so the only
 * honest check is to fire one and ask whether I heard it.
 */
export default function TestAlarmScreen() {
  const router = useRouter();
  const { session, refreshProfile } = useSession();
  const draft = useOnboardingDraft();
  const colors = useThemeColors();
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
        <View className="flex-row items-center justify-between gap-4">
          {stage === 'scheduled' ? (
            <TextAction
              label={strings.onboarding.testAlarmNotHeard}
              disabled={saving}
              onPress={() => setStage('help')}
            />
          ) : saving ? (
            <View
              accessible
              accessibilityRole="progressbar"
              accessibilityLabel={strings.common.loading}
              className="h-12 justify-center"
            >
              <ActivityIndicator color={colors.textMuted} />
            </View>
          ) : (
            <TextAction
              label={stage === 'ready' ? strings.common.skip : strings.onboarding.finish}
              tone="muted"
              onPress={() => void finish()}
            />
          )}

          {stage === 'ready' ? (
            <Button label={strings.onboarding.testAlarm} fullWidth={false} onPress={fire} />
          ) : stage === 'scheduled' ? (
            <Button
              label={strings.onboarding.testAlarmHeard}
              fullWidth={false}
              onPress={finish}
              loading={saving}
            />
          ) : (
            <Button
              label={strings.onboarding.openSettings}
              variant="secondary"
              fullWidth={false}
              onPress={() => Linking.openSettings()}
            />
          )}
        </View>
      }
    >
      <View className="gap-6">
        {stage === 'help' ? (
          <View className="gap-3">
            <Headline>{strings.onboarding.testAlarmHelpTitle}</Headline>
            <Muted>{strings.onboarding.testAlarmHelp}</Muted>
          </View>
        ) : (
          <Muted>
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
