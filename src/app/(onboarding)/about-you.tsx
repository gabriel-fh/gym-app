import { useRouter } from 'expo-router';

import { Button } from '@/components/ui/button';
import { Screen } from '@/components/ui/screen';
import { TextField } from '@/components/ui/text-field';
import { useOnboardingDraft } from '@/features/onboarding/store';
import { strings } from '@/strings';

export default function AboutYouScreen() {
  const router = useRouter();
  const draft = useOnboardingDraft();

  return (
    <Screen
      title={strings.onboarding.profileTitle}
      subtitle={strings.onboarding.profileBody}
      footer={
        <Button label={strings.common.continue} onPress={() => router.push('/equipment')} />
      }
    >
      <TextField
        label={strings.onboarding.displayName}
        value={draft.displayName}
        onChangeText={(displayName) => draft.set({ displayName })}
        autoCapitalize="words"
        autoComplete="name"
      />

      <TextField
        label={`${strings.onboarding.heightCm} (${strings.common.optional})`}
        value={draft.heightCm}
        onChangeText={(heightCm) => draft.set({ heightCm: heightCm.replace(/[^0-9]/g, '') })}
        keyboardType="number-pad"
        inputMode="numeric"
        maxLength={3}
      />

      <TextField
        label={`${strings.onboarding.weightKg} (${strings.common.optional})`}
        value={draft.weightKg}
        onChangeText={(weightKg) => draft.set({ weightKg: weightKg.replace(/[^0-9.,]/g, '') })}
        keyboardType="decimal-pad"
        inputMode="decimal"
        maxLength={6}
      />
    </Screen>
  );
}
