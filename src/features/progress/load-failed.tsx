import { View } from 'react-native';

import { Button } from '@/components/ui/button';
import { Muted } from '@/components/ui/typography';
import { strings } from '@/strings';

/** Nothing came and nothing is on the way: the read failed, or there is no network. */
export function LoadFailed({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <View className="gap-4">
      <Muted>{message}</Muted>
      <Button
        label={strings.common.tryAgain}
        variant="secondary"
        size="md"
        fullWidth={false}
        onPress={onRetry}
      />
    </View>
  );
}
