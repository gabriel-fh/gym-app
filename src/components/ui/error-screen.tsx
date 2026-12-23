import * as Clipboard from 'expo-clipboard';
import { useState } from 'react';
import { View } from 'react-native';

import { describeError } from '@/lib/error-reporting';
import { strings } from '@/strings';

import { Button } from './button';
import { TextAction } from './text-action';
import { Muted, ScreenTitle } from './typography';

type ErrorScreenProps = {
  error: Error;
  retry: () => void;
  title?: string;
  body?: string;
  origin?: string;
};

export function ErrorScreen({ error, retry, title, body, origin }: ErrorScreenProps) {
  const [copied, setCopied] = useState(false);

  async function copyDetails() {
    await Clipboard.setStringAsync(describeError(error, origin));
    setCopied(true);
  }

  return (
    <View className="flex-1 justify-center gap-6 bg-background px-5">
      <View className="gap-2">
        <ScreenTitle>{title ?? strings.errors.title}</ScreenTitle>
        <Muted>{body ?? strings.errors.body}</Muted>
      </View>

      <View className="flex-row items-center justify-between gap-4">
        <TextAction
          label={copied ? strings.common.copied : strings.common.copyDetails}
          onPress={() => void copyDetails()}
        />
        <Button label={strings.common.tryAgain} fullWidth={false} onPress={retry} />
      </View>
    </View>
  );
}
