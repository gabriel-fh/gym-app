import { useEffect, useRef, type ComponentRef, type RefObject } from 'react';
import { View } from 'react-native';
import Animated, {
  FadeIn,
  LayoutAnimationConfig,
  LinearTransition,
  ReduceMotion,
  useReducedMotion,
} from 'react-native-reanimated';

import { Card } from '@/components/ui/card';
import type { ScreenHandle } from '@/components/ui/screen';
import { Body, Caption } from '@/components/ui/typography';
import { phaseOn } from '@/features/phase/schedule';
import type { LocalDate } from '@/lib/local-date';
import { useMinutes } from '@/lib/use-minutes';
import { strings } from '@/strings';

import { EatenRow, MealCard, NextMealCard, type DayMeal } from './meal-card';
import { minutesOf, nextMeal, walkMinutes, type Food, type Meal, type MealPlan } from './model';
import { dayLines, type RoutineLine, type Schedule } from './routine';
import { RoutineRow } from './routine-row';
import type { Training } from './training';
import type { Diet } from './use-diet';
import { fill, shortDate } from './words';

type Props = {
  diet: Diet;
  plan: MealPlan;
  schedule: Schedule;
  training: Training | null;
  today: LocalDate;
  /** The meal marked last, while its line still offers the way back. */
  fresh: string | null;
  onMark: (meal: Meal, done: boolean) => void;
  onFood: (foods: readonly Food[]) => void;
  onMeal: (meal: Meal) => void;
  onWorkout: () => void;
  screen?: RefObject<ScreenHandle | null>;
};

/** The habits the routine reads, by the word that names each in the phase. */
const HABIT_WORD: Partial<Record<RoutineLine, string>> = { walk: 'caminhada', sleep: 'sono' };

/** A line that stays slides to its new place; one that changed shape comes up in it. */
const MOVE = LinearTransition.duration(200).reduceMotion(ReduceMotion.System);
const APPEAR = FadeIn.duration(180).reduceMotion(ReduceMotion.System);

/**
 * The day in the order of the clock. What is behind is a line, what is ahead is a card,
 * and only the meal coming up is large.
 */
export function DietToday({
  diet,
  plan,
  schedule,
  training,
  today,
  fresh,
  onMark,
  onFood,
  onMeal,
  onWorkout,
  screen,
}: Props) {
  const minutes = useMinutes();
  const still = useReducedMotion();

  const lines = dayLines(plan, schedule, today, training?.kind === 'workout');
  const mealOf = (meal: Meal): DayMeal => ({
    ...meal,
    done: diet.mealLogs.some((log) => log.mealId === meal.id && log.date === today && log.done),
  });
  const next = nextMeal(
    lines.flatMap((line) => (line.kind === 'meal' ? [mealOf(line.meal)] : [])),
    minutes,
  );

  // The next meal is brought into sight on opening and once the one before it is eaten.
  // The clock changes it too, and then the page stays where the hand left it.
  const card = useRef<ComponentRef<typeof View>>(null);
  const bring = useRef<'jump' | 'slide' | null>('jump');
  const nextId = next?.id;
  const shown = useRef(nextId);

  useEffect(() => {
    if (fresh && fresh === shown.current) {
      bring.current = still ? 'jump' : 'slide';
    }
  }, [fresh, still]);

  useEffect(() => {
    shown.current = nextId;
    const how = bring.current;

    if (!how) {
      return;
    }
    const frame = requestAnimationFrame(() => {
      bring.current = null;
      if (card.current) {
        screen?.current?.reveal(card.current, how === 'slide');
      }
    });
    return () => cancelAnimationFrame(frame);
  }, [nextId, screen]);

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
    const word = HABIT_WORD[slot];
    const habit = word
      ? diet.habits.find(
          (row) => row.programId === phaseId && row.name.toLowerCase().includes(word),
        )
      : undefined;
    const count = habit
      ? (diet.habitLogs.find((row) => row.habitId === habit.id && row.date === today)?.count ?? 0)
      : 0;
    const trained = slot === 'workout' && training?.kind === 'workout' ? training : null;

    return (
      <RoutineRow
        time={time}
        title={
          trained?.code
            ? fill(strings.diet.workout, trained.code)
            : slot === 'walk'
              ? fill(strings.diet.walkFor, walkMinutes(plan, today))
              : strings.diet.lines[slot]
        }
        // Bedtime can be past midnight, so the clock of today does not say it is behind.
        past={slot !== 'sleep' && minutesOf(time) < minutes}
        done={trained ? trained.done : habit ? count >= habit.times : false}
        onOpen={slot === 'workout' ? onWorkout : undefined}
      />
    );
  };

  return (
    <LayoutAnimationConfig skipEntering>
      <View>
        {lines.map((line, index) => {
          const meal = line.kind === 'meal' ? mealOf(line.meal) : null;
          const shape = !meal ? 'line' : meal.done ? 'eaten' : meal.id === nextId ? 'next' : 'card';
          const flat = shape === 'line' || shape === 'eaten';

          return (
            <Animated.View
              key={`${line.slot}:${shape}`}
              layout={MOVE}
              entering={APPEAR}
              className={flat ? '' : index === 0 ? 'pb-2' : 'py-1.5'}
            >
              {line.kind === 'routine' || !meal ? (
                routineRow(line.slot as RoutineLine, line.time)
              ) : shape === 'eaten' ? (
                <EatenRow
                  meal={meal}
                  fresh={fresh === meal.id}
                  onUndo={() => onMark(meal, false)}
                  onOpen={() => onMeal(meal)}
                />
              ) : shape === 'next' ? (
                <View ref={card} collapsable={false}>
                  <NextMealCard
                    meal={meal}
                    foods={diet.foods}
                    onDone={() => onMark(meal, true)}
                    onOpen={() => onMeal(meal)}
                    onFood={onFood}
                  />
                </View>
              ) : (
                <MealCard meal={meal} foods={diet.foods} onOpen={() => onMeal(meal)} />
              )}
            </Animated.View>
          );
        })}
      </View>
    </LayoutAnimationConfig>
  );
}
