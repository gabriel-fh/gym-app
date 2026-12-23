import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { Pressable, View } from 'react-native';

import { StepButton } from '@/components/ui/step-button';
import { Body, Caption } from '@/components/ui/typography';
import { haptics } from '@/lib/haptics';
import { strings } from '@/strings';
import { useThemeColors } from '@/theme';

import type { DayHabit } from './use-day';

/** What the row needs of a habit, wherever it was read from. */
type Asked = Pick<DayHabit, 'name' | 'min' | 'max' | 'minutes'>;

/** Beyond this a row of blocks stops being countable at a glance. */
const BLOCK_LIMIT = 6;

/** Up to this many blocks fit beside the name; more take a line of their own. */
const BESIDE_LIMIT = 3;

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
 * One habit of the phase on one day. The count is set by filling blocks, one per time
 * the phase asks for it, because the answer is almost always one, two or three and a
 * stepper spends two controls and a number on saying so.
 *
 * Pressing the last filled block takes it back, which is the only way to undo a tap that
 * was not meant.
 */
export function HabitRow({ habit, count, onChange }: Props) {
  const colors = useThemeColors();
  const change = (next: number) => {
    haptics.mark(next > count);
    onChange(next);
  };

  const beside = habit.max <= BESIDE_LIMIT || habit.max > BLOCK_LIMIT;

  return (
    <View className={beside ? 'min-h-12 flex-row items-center gap-3' : 'gap-2'}>
      <View className={beside ? 'min-w-0 flex-1' : ''}>
        <Body>{habit.name}</Body>
        <Caption>{target(habit)}</Caption>
      </View>

      {habit.max <= BLOCK_LIMIT ? (
        <View className="flex-row gap-2">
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
                className={`h-12 items-center justify-center rounded-md active:opacity-70 ${
                  beside ? 'w-12' : 'max-w-[48px] flex-1'
                } ${filled ? 'bg-text' : 'bg-surface-muted'}`}
              >
                {filled ? (
                  <MaterialCommunityIcons name="check" size={22} color={colors.background} />
                ) : (
                  <Body className="font-semibold" style={{ fontVariant: ['tabular-nums'] }}>
                    {step}
                  </Body>
                )}
              </Pressable>
            );
          })}
        </View>
      ) : (
        <View className="flex-row items-center gap-1">
          <StepButton
            icon="minus"
            box={48}
            label={strings.calendar.habitLess.replace('%s', habit.name)}
            disabled={count <= 0}
            onPress={() => change(count - 1)}
          />

          <Body
            style={{ fontVariant: ['tabular-nums'] }}
            className="min-w-[48px] text-center font-semibold"
          >
            {`${count}/${habit.max}`}
          </Body>

          <StepButton
            icon="plus"
            box={48}
            label={strings.calendar.habitMore.replace('%s', habit.name)}
            disabled={count >= habit.max}
            onPress={() => change(count + 1)}
          />
        </View>
      )}
    </View>
  );
}
