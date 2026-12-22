import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { Pressable, Text, View } from 'react-native';

import { Body, Caption } from '@/components/ui/typography';
import { haptics } from '@/lib/haptics';
import { strings } from '@/strings';
import { useThemeColors } from '@/theme';
import { typeScale } from '@/theme/tokens';

import type { DayHabit } from './use-day';

/** What the row needs of a habit, wherever it was read from. */
type Asked = Pick<DayHabit, 'name' | 'min' | 'max' | 'minutes'>;

/** Beyond this a row of pips stops being countable at a glance. */
const PIP_LIMIT = 6;

function target(habit: Asked): string {
  const times =
    habit.min === habit.max
      ? strings.calendar.habitTimes.replace('%s', String(habit.max))
      : strings.calendar.habitRange
          .replace('%s', String(habit.min))
          .replace('%s', String(habit.max));

  return habit.minutes
    ? `${strings.calendar.habitMinutes.replace('%s', String(habit.minutes))}, ${times}`
    : times;
}

type Props = {
  habit: Asked;
  count: number;
  onChange: (count: number) => void;
};

/**
 * One habit of the phase on one day. The count is set by filling pips, one per time
 * the phase asks for it, because the answer is almost always one, two or three and a
 * stepper spends two controls and a number on saying so.
 *
 * Pressing the last filled pip takes it back, which is the only way to undo a tap that
 * was not meant.
 */
export function HabitRow({ habit, count, onChange }: Props) {
  const colors = useThemeColors();
  const change = (next: number) => {
    haptics.mark(next > count);
    onChange(next);
  };

  return (
    <View className="flex-row items-center gap-3">
      <View className="min-w-0 flex-1 gap-0.5">
        <Body numberOfLines={1} className="font-medium">
          {habit.name}
        </Body>
        <Caption numberOfLines={1}>{target(habit)}</Caption>
      </View>

      {habit.max <= PIP_LIMIT ? (
        <View className="flex-row items-center">
          {Array.from({ length: habit.max }, (_, index) => {
            const step = index + 1;
            const filled = count >= step;

            return (
              <Pressable
                key={step}
                accessibilityRole="checkbox"
                accessibilityState={{ checked: filled }}
                accessibilityLabel={`${habit.name}, ${step}`}
                onPress={() => change(count === step ? step - 1 : step)}
                className="h-11 w-8 items-center justify-center active:opacity-60"
              >
                <View
                  style={{ width: 16, height: 16, borderRadius: 8 }}
                  className={filled ? 'bg-accent-fill' : 'border-2 border-text-muted'}
                />
              </Pressable>
            );
          })}
        </View>
      ) : (
        <View className="flex-row items-center gap-1">
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Menos ${habit.name}`}
            disabled={count <= 0}
            onPress={() => change(count - 1)}
            className="h-11 w-9 items-center justify-center active:opacity-60"
          >
            <MaterialCommunityIcons
              name="minus"
              size={18}
              color={count <= 0 ? colors.border : colors.text}
            />
          </Pressable>

          <Text
            style={{ fontSize: typeScale.body.size, fontVariant: ['tabular-nums'] }}
            className="w-10 text-center font-semibold text-text"
          >
            {`${count}/${habit.max}`}
          </Text>

          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Mais ${habit.name}`}
            disabled={count >= habit.max}
            onPress={() => change(count + 1)}
            className="h-11 w-9 items-center justify-center active:opacity-60"
          >
            <MaterialCommunityIcons
              name="plus"
              size={18}
              color={count >= habit.max ? colors.border : colors.text}
            />
          </Pressable>
        </View>
      )}
    </View>
  );
}
