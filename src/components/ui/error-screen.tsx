import * as Clipboard from 'expo-clipboard';
import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import { describeError } from '@/lib/error-reporting';
import { strings } from '@/strings';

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
        <Text className="font-bold text-2xl text-text">{title ?? strings.errors.title}</Text>
        <Text className="font-sans text-base leading-6 text-text-muted">
          {body ?? strings.errors.body}
        </Text>
      </View>

      <View className="gap-3">
        <Pressable
          accessibilityRole="button"
          onPress={retry}
          className="min-h-[56px] items-center justify-center rounded-md bg-accent active:opacity-80"
        >
          <Text className="font-medium text-base text-on-accent">{strings.common.tryAgain}</Text>
        </Pressable>

        <Pressable
          accessibilityRole="button"
          onPress={copyDetails}
          className="min-h-[56px] items-center justify-center rounded-md border border-border active:opacity-80"
        >
          <Text className="font-medium text-base text-text">
            {copied ? strings.common.copied : strings.common.copyDetails}
          </Text>
        </Pressable>
      </View>
    </View>
  );
}
