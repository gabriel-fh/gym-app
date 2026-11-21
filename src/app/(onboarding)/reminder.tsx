import { useRouter } from 'expo-router';

import { Button } from '@/components/ui/button';
import { Screen } from '@/components/ui/screen';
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
      footer={<Button label={strings.common.continue} onPress={() => router.push('/theme')} />}
    >
      <TimeStepper
        label={strings.onboarding.reminderTime}
        hour={reminderHour}
        minute={reminderMinute}
        onChange={({ hour, minute }) => set({ reminderHour: hour, reminderMinute: minute })}
      />
    </Screen>
  );
}
