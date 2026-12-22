import { View } from 'react-native';

import { Card } from '@/components/ui/card';
import { Body, Caption, Label } from '@/components/ui/typography';
import { useMinutes } from '@/lib/use-minutes';
import type { LocalDate } from '@/lib/local-date';
import { strings } from '@/strings';

import { MealCard, NextMealCard, type DayMeal } from './meal-card';
import { mealsOn, nextMeal, type Food, type Meal, type MealPlan } from './model';
import { markMeal } from './persist';
import type { Diet } from './use-diet';
import { fill, shortDate } from './words';

type Props = {
  userId: string;
  diet: Diet;
  plan: MealPlan;
  today: LocalDate;
  onFood: (foods: readonly Food[]) => void;
  onRecipe: (meal: Meal) => void;
};

/** The day in the order of the clock. Only the meal coming up is large. */
export function DietToday({ userId, diet, plan, today, onFood, onRecipe }: Props) {
  const minutes = useMinutes();

  const meals: DayMeal[] = mealsOn(plan, today).map((meal) => ({
    ...meal,
    done: diet.mealLogs.some((log) => log.mealId === meal.id && log.date === today && log.done),
  }));
  const next = nextMeal(meals, minutes);

  if (meals.length === 0) {
    return (
      <Card>
        <Body>{fill(strings.diet.beforeStart, shortDate(plan.startDate))}</Body>
        {plan.notes ? <Caption>{plan.notes}</Caption> : null}
      </Card>
    );
  }

  return (
    <View className="gap-2">
      <Label className="pb-1">{strings.diet.meals}</Label>

      {meals.map((meal) => {
        const props = {
          meal,
          foods: diet.foods,
          onDone: () => markMeal({ userId, mealId: meal.id, date: today, done: !meal.done }),
          onRecipe: () => onRecipe(meal),
          onFood,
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
