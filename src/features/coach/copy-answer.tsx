import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import * as Clipboard from 'expo-clipboard';
import { useEffect, useState } from 'react';
import { Pressable } from 'react-native';

import { Caption } from '@/components/ui/typography';
import { haptics } from '@/lib/haptics';
import { strings } from '@/strings';
import { useThemeColors } from '@/theme';

const SAID_FOR = 2000;

export function CopyAnswer({ text }: { text: string }) {
  const colors = useThemeColors();
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!copied) {
      return;
    }
    const timer = setTimeout(() => setCopied(false), SAID_FOR);
    return () => clearTimeout(timer);
  }, [copied]);

  const copy = async () => {
    try {
      await Clipboard.setStringAsync(text);
      setCopied(true);
    } catch {
      haptics.fail();
    }
  };

  return (
    <Pressable
      accessibilityRole="button"
      onPress={() => void copy()}
      className="min-h-11 flex-row items-center gap-2 active:opacity-60"
    >
      <MaterialCommunityIcons
        name={copied ? 'check' : 'content-copy'}
        size={18}
        color={copied ? colors.text : colors.textMuted}
      />
      <Caption
        accessibilityLiveRegion="polite"
        className={`font-medium ${copied ? 'text-text' : 'text-text-muted'}`}
      >
        {copied ? strings.coach.copied : strings.coach.copy}
      </Caption>
    </Pressable>
  );
}
