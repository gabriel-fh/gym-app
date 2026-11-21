import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { useRouter } from 'expo-router';
import { Text, View } from 'react-native';

import { Mark } from '@/components/brand/mark';
import { Button } from '@/components/ui/button';
import { Screen } from '@/components/ui/screen';
import { Muted } from '@/components/ui/typography';
import { strings } from '@/strings';
import { useThemeColors } from '@/theme';

const PROMISES = [
  { icon: 'timer-outline', text: strings.onboarding.promiseTimer },
  { icon: 'calendar-check-outline', text: strings.onboarding.promiseLog },
  { icon: 'chart-line', text: strings.onboarding.promiseProgress },
] as const;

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
          <Text
            style={{ letterSpacing: -1.2 }}
            accessibilityRole="header"
            className="font-bold text-[40px] leading-[42px] text-text"
          >
            {strings.onboarding.welcomeTitle}
          </Text>
          <Muted className="text-[17px]">{strings.onboarding.welcomeBody}</Muted>
        </View>

        <View className="gap-4 pt-2">
          {PROMISES.map((promise) => (
            <View key={promise.text} className="flex-row items-center gap-4">
              <View className="h-10 w-10 items-center justify-center rounded-sm bg-surface-muted">
                <MaterialCommunityIcons name={promise.icon} size={20} color={colors.text} />
              </View>
              <Text className="flex-1 font-medium text-base text-text">{promise.text}</Text>
            </View>
          ))}
        </View>
      </View>
    </Screen>
  );
}
