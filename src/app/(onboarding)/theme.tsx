import { useRouter } from 'expo-router';

import { Button } from '@/components/ui/button';
import { Choice } from '@/components/ui/choice';
import { Screen } from '@/components/ui/screen';
import { Steps } from '@/components/ui/steps';
import { useOnboardingDraft } from '@/features/onboarding/store';
import { setThemePreference, type ThemePreference } from '@/features/settings/theme-preference';
import { strings } from '@/strings';

const OPTIONS = [
  { value: 'system', label: strings.onboarding.themeSystem, icon: 'cellphone-cog' },
  { value: 'dark', label: strings.onboarding.themeDark, icon: 'weather-night' },
  { value: 'light', label: strings.onboarding.themeLight, icon: 'white-balance-sunny' },
] as const satisfies readonly { value: ThemePreference; label: string; icon: string }[];

export default function ThemeScreen() {
  const router = useRouter();
  const { theme, set } = useOnboardingDraft();

  return (
    <Screen
      title={strings.onboarding.themeTitle}
      subtitle={strings.onboarding.themeBody}
      headerRight={<Steps current={4} total={6} />}
      footer={
        <Button label={strings.common.continue} onPress={() => router.push('/notifications')} />
      }
    >
      <Choice
        label={strings.onboarding.themeTitle}
        options={OPTIONS}
        selected={[theme]}
        columns={1}
        onToggle={(value) => {
          set({ theme: value });
          // Applied straight away: the choice is the preview.
          setThemePreference(value);
        }}
      />
    </Screen>
  );
}
