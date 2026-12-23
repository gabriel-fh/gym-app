import { useRouter } from 'expo-router';
import { View } from 'react-native';

import { Button } from '@/components/ui/button';
import { Screen } from '@/components/ui/screen';
import { Steps } from '@/components/ui/steps';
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
      headerRight={<Steps current={1} total={6} />}
      footer={<Button label={strings.common.continue} onPress={() => router.push('/equipment')} />}
    >
      <View className="gap-[18px]">
        <TextField
          label={strings.onboarding.displayName}
          icon="account-outline"
          value={draft.displayName}
          onChangeText={(displayName) => draft.set({ displayName })}
          autoCapitalize="words"
          autoComplete="name"
        />

        <View className="flex-row gap-4">
          <View className="flex-1">
            <TextField
              label={strings.profile.height}
              placeholder="cm"
              icon="human-male-height"
              value={draft.heightCm}
              onChangeText={(heightCm) => draft.set({ heightCm: heightCm.replace(/[^0-9]/g, '') })}
              keyboardType="number-pad"
              inputMode="numeric"
              maxLength={3}
            />
          </View>
          <View className="flex-1">
            <TextField
              label={strings.profile.weight}
              placeholder="kg"
              icon="scale-bathroom"
              value={draft.weightKg}
              onChangeText={(weightKg) =>
                draft.set({ weightKg: weightKg.replace(/[^0-9.,]/g, '') })
              }
              keyboardType="decimal-pad"
              inputMode="decimal"
              maxLength={6}
            />
          </View>
        </View>
      </View>
    </Screen>
  );
}
