import { useRouter } from 'expo-router';
import { View } from 'react-native';

import { Button } from '@/components/ui/button';
import { IconBadge } from '@/components/ui/icon-badge';
import { Screen } from '@/components/ui/screen';
import { Muted } from '@/components/ui/typography';
import { strings } from '@/strings';

export default function CheckEmailScreen() {
  const router = useRouter();

  return (
    <Screen
      title={strings.auth.confirmTitle}
      footer={
        <Button
          label={strings.auth.signIn}
          variant="secondary"
          onPress={() => router.replace('/sign-in')}
        />
      }
    >
      <View className="gap-6 py-2">
        <IconBadge name="email-fast-outline" size={64} accent />
        <Muted className="text-[17px]">{strings.auth.confirmBody}</Muted>
      </View>
    </Screen>
  );
}
