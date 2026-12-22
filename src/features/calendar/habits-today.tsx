import { View } from 'react-native';

import { Label } from '@/components/ui/typography';
import { useDiet } from '@/features/diet/use-diet';
import { phaseOn } from '@/features/phase/schedule';
import type { LocalDate } from '@/lib/local-date';
import { strings } from '@/strings';

import { HabitRow } from './habit-row';
import { queueHabit } from './persist';

/**
 * Today's habits, marked where the day is opened. They come from the read Dieta keeps on
 * the phone, so a mark made there shows here and both work without signal.
 */
export function HabitsToday({ userId, today }: { userId: string; today: LocalDate }) {
  const { diet } = useDiet(userId);
  const phaseId = diet ? phaseOn(diet.phases, today)?.id : undefined;
  const habits = diet?.habits.filter((habit) => habit.programId === phaseId) ?? [];

  if (!diet || habits.length === 0) {
    return null;
  }

  return (
    <View className="gap-3">
      <Label>{strings.today.habits}</Label>

      <View className="gap-1 rounded-lg bg-surface px-4 py-2">
        {habits.map((habit) => {
          const log = diet.habitLogs.find((row) => row.habitId === habit.id && row.date === today);

          return (
            <HabitRow
              key={habit.id}
              habit={{
                name: habit.name,
                min: habit.min ?? habit.times,
                max: habit.times,
                minutes: habit.minutes ?? null,
              }}
              count={log?.count ?? 0}
              onChange={(count) =>
                queueHabit({
                  userId,
                  habitId: habit.id,
                  date: today,
                  count,
                  shown: log?.version ?? null,
                })
              }
            />
          );
        })}
      </View>
    </View>
  );
}
