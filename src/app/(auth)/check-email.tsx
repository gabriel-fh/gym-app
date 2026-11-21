import { useRouter } from 'expo-router';

import { Button } from '@/components/ui/button';
import { Screen } from '@/components/ui/screen';
import { strings } from '@/strings';

export default function CheckEmailScreen() {
  const router = useRouter();

  return (
    <Screen
      title={strings.auth.confirmTitle}
      subtitle={strings.auth.confirmBody}
      footer={
        <Button
          label={strings.auth.signIn}
          variant="secondary"
          onPress={() => router.replace('/sign-in')}
        />
      }
    >
      {null}
    </Screen>
  );
}
