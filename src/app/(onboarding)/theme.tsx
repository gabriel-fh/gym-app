import { useRouter } from 'expo-router';

import { Button } from '@/components/ui/button';
import { Choice } from '@/components/ui/choice';
import { Screen } from '@/components/ui/screen';
import { useOnboardingDraft } from '@/features/onboarding/store';
import { setThemePreference, type ThemePreference } from '@/features/settings/theme-preference';
import { strings } from '@/strings';

const OPTIONS: readonly { value: ThemePreference; label: string }[] = [
  { value: 'system', label: strings.onboarding.themeSystem },
  { value: 'dark', label: strings.onboarding.themeDark },
  { value: 'light', label: strings.onboarding.themeLight },
];

export default function ThemeScreen() {
  const router = useRouter();
  const { theme, set } = useOnboardingDraft();

  return (
    <Screen
      title={strings.onboarding.themeTitle}
      subtitle={strings.onboarding.themeBody}
      footer={
        <Button label={strings.common.continue} onPress={() => router.push('/notifications')} />
      }
    >
      <Choice
        label={strings.onboarding.themeTitle}
        options={OPTIONS}
        selected={[theme]}
        onToggle={(value) => {
          set({ theme: value });
          // Applied straight away: the choice is the preview.
          setThemePreference(value);
        }}
      />
    </Screen>
  );
}
