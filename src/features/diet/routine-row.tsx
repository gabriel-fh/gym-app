import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { Pressable, View } from 'react-native';

import { Muted } from '@/components/ui/typography';
import { useThemeColors } from '@/theme';

import { TIME_WIDTH } from './meal-card';

type Props = {
  time: string;
  title: string;
  past: boolean;
  done?: boolean;
  /** Where the line leads, when it has a screen of its own. */
  onOpen?: () => void;
};

/** A line of the routine: loose on the page, so the food in its cards stands out. */
export function RoutineRow({ time, title, past, done = false, onOpen }: Props) {
  const colors = useThemeColors();
  const line = (
    <>
      <Muted style={{ width: TIME_WIDTH, fontVariant: ['tabular-nums'] }}>{time}</Muted>
      <View className="flex-1 flex-row items-center gap-1.5">
        <Muted className={`shrink ${past || done ? '' : 'text-text'}`}>{title}</Muted>
        {done ? <MaterialCommunityIcons name="check" size={16} color={colors.textMuted} /> : null}
      </View>
    </>
  );

  return onOpen ? (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${time}, ${title}`}
      accessibilityState={{ checked: done }}
      onPress={onOpen}
      className="min-h-[44px] flex-row items-center px-4 active:opacity-60"
    >
      {line}
      <MaterialCommunityIcons name="chevron-right" size={20} color={colors.textMuted} />
    </Pressable>
  ) : (
    <View accessible className="min-h-[44px] flex-row items-center px-4">
      {line}
    </View>
  );
}
