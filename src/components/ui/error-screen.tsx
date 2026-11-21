import * as Clipboard from 'expo-clipboard';
import { useState } from 'react';
import { Pressable, View } from 'react-native';

import { describeError } from '@/lib/error-reporting';
import { strings } from '@/strings';
import { Body, Muted, ScreenTitle } from './typography';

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
    <View className="flex-1 justify-center gap-6 bg-background px-6">
      <View className="gap-3">
        <ScreenTitle>{title ?? strings.errors.title}</ScreenTitle>
        <Muted>{body ?? strings.errors.body}</Muted>
      </View>

      <View className="gap-3">
        <Pressable
          accessibilityRole="button"
          onPress={retry}
          className="min-h-[56px] items-center justify-center rounded-md bg-accent active:opacity-80"
        >
          <Body className="font-semibold text-on-accent">{strings.common.tryAgain}</Body>
        </Pressable>

        <Pressable
          accessibilityRole="button"
          onPress={copyDetails}
          className="min-h-[56px] items-center justify-center rounded-md bg-surface-muted active:opacity-80"
        >
          <Body className="font-semibold">
            {copied ? strings.common.copied : strings.common.copyDetails}
          </Body>
        </Pressable>
      </View>
    </View>
  );
}
