import { useRouter } from 'expo-router';

import { Button } from '@/components/ui/button';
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
      <Muted>{strings.auth.confirmBody}</Muted>
    </Screen>
  );
}
