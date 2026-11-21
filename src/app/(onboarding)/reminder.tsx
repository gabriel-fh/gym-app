import { useRouter } from 'expo-router';
import { View } from 'react-native';

import { Button } from '@/components/ui/button';
import { Screen } from '@/components/ui/screen';
import { Steps } from '@/components/ui/steps';
import { TimeStepper } from '@/components/ui/time-stepper';
import { useOnboardingDraft } from '@/features/onboarding/store';
import { strings } from '@/strings';

export default function ReminderScreen() {
  const router = useRouter();
  const { reminderHour, reminderMinute, set } = useOnboardingDraft();

  return (
    <Screen
      title={strings.onboarding.reminderTitle}
      subtitle={strings.onboarding.reminderBody}
      headerRight={<Steps current={3} total={6} />}
      footer={<Button label={strings.common.continue} onPress={() => router.push('/theme')} />}
    >
      <View className="rounded-md border border-border bg-surface px-5 py-7">
        <TimeStepper
          label={strings.onboarding.reminderTime}
          hour={reminderHour}
          minute={reminderMinute}
          onChange={({ hour, minute }) => set({ reminderHour: hour, reminderMinute: minute })}
        />
      </View>
    </Screen>
  );
}
