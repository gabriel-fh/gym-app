import { useRouter } from 'expo-router';
import { useWindowDimensions, View } from 'react-native';

import { Mark } from '@/components/brand/mark';
import { Button } from '@/components/ui/button';
import { Screen } from '@/components/ui/screen';
import { Muted, ScreenTitle } from '@/components/ui/typography';
import { strings } from '@/strings';
import { useThemeColors } from '@/theme';

const MARK_WIDTH = 264;

export default function WelcomeScreen() {
  const router = useRouter();
  const colors = useThemeColors();
  const { height, fontScale } = useWindowDimensions();

  // The mark takes what the words leave: on a short phone or with large letters it gives in
  // first, since this page has nothing to scroll.
  const mark = Math.min(MARK_WIDTH, height * 0.32) / Math.max(1, fontScale);

  return (
    <Screen
      scroll={false}
      fill
      plainFooter
      footer={<Button label={strings.onboarding.start} onPress={() => router.push('/about-you')} />}
    >
      <View className="flex-1 justify-end gap-14 pb-3">
        <Mark width={mark} bars={colors.text} stroke={colors.accent} label={strings.app.name} />

        <View className="gap-2">
          <ScreenTitle>{strings.onboarding.welcomeTitle}</ScreenTitle>
          <Muted>{strings.onboarding.welcomeBody}</Muted>
        </View>
      </View>
    </Screen>
  );
}
