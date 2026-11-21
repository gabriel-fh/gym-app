import { useRouter } from 'expo-router';
import { View } from 'react-native';

import { Mark } from '@/components/brand/mark';
import { Button } from '@/components/ui/button';
import { Screen } from '@/components/ui/screen';
import { strings } from '@/strings';
import { useThemeColors } from '@/theme';

export default function WelcomeScreen() {
  const router = useRouter();
  const colors = useThemeColors();

  return (
    <Screen
      title={strings.onboarding.welcomeTitle}
      subtitle={strings.onboarding.welcomeBody}
      footer={<Button label={strings.onboarding.start} onPress={() => router.push('/about-you')} />}
    >
      <View className="items-center py-10">
        <Mark size={120} bars={colors.text} stroke={colors.accent} label={strings.app.name} />
      </View>
    </Screen>
  );
}
