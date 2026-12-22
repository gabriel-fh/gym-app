import { useRouter } from 'expo-router';
import { View } from 'react-native';

import { Mark } from '@/components/brand/mark';
import { Button } from '@/components/ui/button';
import { Screen } from '@/components/ui/screen';
import { Muted, ScreenTitle } from '@/components/ui/typography';
import { strings } from '@/strings';
import { useThemeColors } from '@/theme';

export default function WelcomeScreen() {
  const router = useRouter();
  const colors = useThemeColors();

  return (
    <Screen
      footer={<Button label={strings.onboarding.start} onPress={() => router.push('/about-you')} />}
    >
      <View className="gap-8 pt-6">
        <Mark size={88} bars={colors.text} stroke={colors.accent} label={strings.app.name} />

        <View className="gap-3">
          <ScreenTitle>{strings.onboarding.welcomeTitle}</ScreenTitle>
          <Muted>{strings.onboarding.welcomeBody}</Muted>
        </View>
      </View>
    </Screen>
  );
}
