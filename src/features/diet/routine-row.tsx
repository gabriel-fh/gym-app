import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { Pressable, View } from 'react-native';

import { Tick } from '@/components/ui/tick';
import { Body, Caption, Muted } from '@/components/ui/typography';
import { strings } from '@/strings';
import { useThemeColors } from '@/theme';

import { TIME_WIDTH } from './meal-card';
import { fill } from './words';

type Props = {
  time: string;
  title: string;
  caption?: string;
  /** A line backed by a habit is marked here; one that is not, only read. */
  mark?: { done: boolean; onPress: () => void };
  /** Where the line leads, when it has a screen of its own. */
  onOpen?: () => void;
};

/** A line of the routine: loose on the page, so the food in its cards stands out. */
export function RoutineRow({ time, title, caption, mark, onOpen }: Props) {
  const colors = useThemeColors();
  const line = (
    <>
      <Muted style={{ width: TIME_WIDTH, fontVariant: ['tabular-nums'] }}>{time}</Muted>
      <View className="flex-1">
        <Body>{title}</Body>
        {caption ? <Caption>{caption}</Caption> : null}
      </View>
    </>
  );

  if (onOpen) {
    return (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={[time, title, caption].filter(Boolean).join(', ')}
        onPress={onOpen}
        className="min-h-[52px] flex-row items-center px-4 active:opacity-60"
      >
        {line}
        <MaterialCommunityIcons name="chevron-right" size={22} color={colors.textMuted} />
      </Pressable>
    );
  }

  return (
    <View className="min-h-[52px] flex-row items-center pl-4 pr-1">
      {line}
      {mark ? (
        <Tick checked={mark.done} label={fill(strings.diet.done, title)} onPress={mark.onPress} />
      ) : null}
    </View>
  );
}
