import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Pressable, View } from 'react-native';

import { Card } from '@/components/ui/card';
import { Body, Caption, Label } from '@/components/ui/typography';
import { queueHabit } from '@/features/calendar/persist';
import { phaseOn } from '@/features/phase/schedule';
import type { LocalDate } from '@/lib/local-date';
import { useMinutes } from '@/lib/use-minutes';
import { strings } from '@/strings';

import { patchMeal } from './idea';
import { MealCard, NextMealCard, type DayMeal } from './meal-card';
import { nextMeal, walkMinutes, type Food, type Meal, type MealPlan } from './model';
import { takeDishPhoto } from './own-photo';
import { markMeal } from './persist';
import { dayLines, type RoutineLine, type Schedule } from './routine';
import { RoutineRow } from './routine-row';
import type { Training } from './training';
import type { Diet } from './use-diet';
import { fill, shortDate } from './words';

type Props = {
  userId: string;
  diet: Diet;
  plan: MealPlan;
  schedule: Schedule;
  training: Training | null;
  today: LocalDate;
  onFood: (foods: readonly Food[]) => void;
  onRecipe: (meal: Meal) => void;
  onWorkout: () => void;
  onHardDay: () => void;
};

type PhotoStatus = 'sending' | 'denied' | 'failed';

const PHOTO_NOTE: Record<PhotoStatus, string> = {
  sending: strings.diet.photoSending,
  denied: strings.diet.photoDenied,
  failed: strings.diet.photoFailed,
};

/** The habits the routine marks, by the word that names each in the phase. */
const HABIT_WORD: Partial<Record<RoutineLine, string>> = { walk: 'caminhada', sleep: 'sono' };

/** The day in the order of the clock. Only the meal coming up is large. */
export function DietToday({
  userId,
  diet,
  plan,
  schedule,
  training,
  today,
  onFood,
  onRecipe,
  onWorkout,
  onHardDay,
}: Props) {
  const minutes = useMinutes();
  const client = useQueryClient();
  const [photo, setPhoto] = useState<{ mealId: string; status: PhotoStatus } | null>(null);

  const photograph = async (meal: Meal) => {
    if (photo?.status === 'sending') {
      return;
    }

    setPhoto({ mealId: meal.id, status: 'sending' });
    const result = await takeDishPhoto(userId, meal.id, meal.imagePath);

    if (result.status === 'done') {
      patchMeal(client, userId, meal.id, { imagePath: result.path });
    }
    setPhoto(
      result.status === 'denied' || result.status === 'failed'
        ? { mealId: meal.id, status: result.status }
        : null,
    );
  };

  const lines = dayLines(plan, schedule, today, training?.kind === 'workout');

  const mealOf = (meal: Meal): DayMeal => ({
    ...meal,
    done: diet.mealLogs.some((log) => log.mealId === meal.id && log.date === today && log.done),
  });
  const next = nextMeal(
    lines.flatMap((line) => (line.kind === 'meal' ? [mealOf(line.meal)] : [])),
    minutes,
  );

  if (lines.length === 0) {
    return (
      <Card>
        <Body>{fill(strings.diet.beforeStart, shortDate(plan.startDate))}</Body>
        {plan.notes ? <Caption>{plan.notes}</Caption> : null}
      </Card>
    );
  }

  const phaseId = phaseOn(diet.phases, today)?.id;

  const routineRow = (slot: RoutineLine, time: string) => {
    if (slot === 'workout') {
      const trained = training?.kind === 'workout' ? training : null;

      return (
        <RoutineRow
          key={slot}
          time={time}
          title={
            trained?.code ? fill(strings.diet.workout, trained.code) : strings.diet.lines.workout
          }
          caption={trained?.done ? strings.diet.workoutDone : undefined}
          onOpen={onWorkout}
        />
      );
    }

    const word = HABIT_WORD[slot];
    const habit = word
      ? diet.habits.find(
          (row) => row.programId === phaseId && row.name.toLowerCase().includes(word),
        )
      : undefined;
    const log = habit
      ? diet.habitLogs.find((row) => row.habitId === habit.id && row.date === today)
      : undefined;
    const done = habit ? (log?.count ?? 0) >= habit.times : false;

    return (
      <RoutineRow
        key={slot}
        time={time}
        title={strings.diet.lines[slot]}
        caption={
          slot === 'walk'
            ? fill(strings.diet.walkToday, walkMinutes(plan, today))
            : slot === 'sleep'
              ? habit?.name
              : undefined
        }
        mark={
          habit
            ? {
                done,
                onPress: () =>
                  queueHabit({
                    userId,
                    habitId: habit.id,
                    date: today,
                    count: done ? 0 : habit.times,
                    shown: log?.version ?? null,
                  }),
              }
            : undefined
        }
      />
    );
  };

  return (
    <View className="gap-2">
      <View className="flex-row items-center justify-between">
        <Label>
          {lines.some((line) => line.kind === 'routine')
            ? strings.diet.routine
            : strings.diet.meals}
        </Label>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={strings.diet.hard.open}
          onPress={onHardDay}
          className="min-h-11 justify-center active:opacity-60"
        >
          <Caption className="font-medium">{strings.diet.hard.open}</Caption>
        </Pressable>
      </View>

      {lines.map((line) => {
        if (line.kind === 'routine') {
          return routineRow(line.slot, line.time);
        }

        const meal = mealOf(line.meal);
        const props = {
          meal,
          foods: diet.foods,
          onDone: () => markMeal({ userId, mealId: meal.id, date: today, done: !meal.done }),
          onRecipe: () => onRecipe(meal),
          onFood,
          onPhoto: () => void photograph(meal),
          photoNote: photo?.mealId === meal.id ? PHOTO_NOTE[photo.status] : null,
        };

        return meal.id === next?.id ? (
          <NextMealCard key={meal.id} {...props} />
        ) : (
          <MealCard key={meal.id} {...props} />
        );
      })}
    </View>
  );
}
