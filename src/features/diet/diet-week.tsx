import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { useState } from 'react';
import { Pressable, View } from 'react-native';

import { Body, Caption, Muted } from '@/components/ui/typography';
import type { LocalDate } from '@/lib/local-date';
import { strings } from '@/strings';
import { useThemeColors } from '@/theme';

import { TIME_WIDTH } from './meal-card';
import { mealsOn, type Meal, type MealPlan } from './model';
import type { Training } from './training';
import { TrainingTile } from './training-tile';
import { dayTitle, fill, shortDate } from './words';

type Props = {
  dates: readonly LocalDate[];
  today: LocalDate;
  /** The menu each date eats from, which changes with the phase. */
  planFor: (date: LocalDate) => MealPlan | null;
  training: ReadonlyMap<LocalDate, Training>;
  /** Days that asked for three small things and count as done. */
  hard: readonly LocalDate[];
  onRecipe: (meal: Meal) => void;
};

/** The two meals that change from one day to the next, on one line. */
function summary(meals: readonly Meal[]): string {
  const main = meals.filter((meal) => meal.slot === 'lunch' || meal.slot === 'dinner');
  const [first, second] = main.map((meal) => meal.title);

  return second
    ? fill(strings.diet.and, first, second.charAt(0).toLowerCase() + second.slice(1))
    : (first ?? '');
}

function trainingWords(training: Training | null): string | null {
  if (!training) {
    return null;
  }
  return training.kind === 'rest'
    ? strings.diet.rest
    : training.code
      ? fill(strings.diet.workout, training.code)
      : strings.diet.trained;
}

/**
 * Sunday to Saturday. A day opens where it stands, so two can be read side by side. The
 * registry's accordions bring a pop and a spring this list does not need.
 */
export function DietWeek({ dates, today, planFor, training, hard, onRecipe }: Props) {
  const colors = useThemeColors();
  const [open, setOpen] = useState<LocalDate | null>(null);

  return (
    <View className="rounded-lg bg-surface px-4">
      {dates.map((date, index) => {
        const plan = planFor(date);
        const meals = plan ? mealsOn(plan, date) : [];
        const trained = training.get(date) ?? null;
        const words = hard.includes(date) ? strings.diet.hard.weekDay : trainingWords(trained);
        const expanded = open === date;
        const line = index > 0 ? 'border-t border-border' : '';

        if (meals.length === 0) {
          return (
            <View key={date} className={`min-h-14 flex-row items-center gap-3 py-2 ${line}`}>
              <TrainingTile training={trained} today={date === today} />
              <View className="flex-1 gap-0.5">
                <Body className="font-medium">{dayTitle(date)}</Body>
                {plan ? (
                  <Caption>{fill(strings.diet.beforeStart, shortDate(plan.startDate))}</Caption>
                ) : null}
              </View>
            </View>
          );
        }

        return (
          <View key={date} className={line}>
            <Pressable
              accessibilityRole="button"
              accessibilityState={{ expanded }}
              accessibilityLabel={[dayTitle(date), words, summary(meals)]
                .filter(Boolean)
                .join('. ')}
              onPress={() => setOpen(expanded ? null : date)}
              className="min-h-14 flex-row items-center gap-3 py-2 active:opacity-60"
            >
              <TrainingTile training={trained} today={date === today} />
              <View className="flex-1 gap-0.5">
                <Body className="font-medium">{dayTitle(date)}</Body>
                <Caption>
                  {words ? fill(strings.diet.weekDayMeals, words, summary(meals)) : summary(meals)}
                </Caption>
              </View>
              <MaterialCommunityIcons
                name={expanded ? 'chevron-up' : 'chevron-down'}
                size={22}
                color={colors.textMuted}
              />
            </Pressable>

            {expanded ? (
              <View className="gap-1 pb-2 pl-[46px]">
                {meals.map((meal) => (
                  <Pressable
                    key={meal.id}
                    accessibilityRole="button"
                    accessibilityLabel={`${meal.time}, ${meal.title}. ${strings.diet.seeRecipe}`}
                    onPress={() => onRecipe(meal)}
                    className="min-h-11 flex-row py-1 active:opacity-60"
                  >
                    <Muted style={{ width: TIME_WIDTH, fontVariant: ['tabular-nums'] }}>
                      {meal.time}
                    </Muted>
                    <View className="flex-1">
                      <Body className="font-medium">{meal.title}</Body>
                      <Caption>{meal.items.map((item) => item.text).join(', ')}</Caption>
                    </View>
                  </Pressable>
                ))}
              </View>
            ) : null}
          </View>
        );
      })}
    </View>
  );
}
