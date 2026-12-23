import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { useNetInfo } from '@react-native-community/netinfo';
import type { BottomSheetModal } from '@gorhom/bottom-sheet';
import { router } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Pressable, View } from 'react-native';

import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/empty-state';
import { Screen, type ScreenHandle } from '@/components/ui/screen';
import { Segments } from '@/components/ui/segments';
import { Body, Caption, Muted } from '@/components/ui/typography';
import { useSession } from '@/features/auth/session-provider';
import { DietShopping } from '@/features/diet/diet-shopping';
import { DietSkeleton } from '@/features/diet/diet-skeleton';
import { DietToday } from '@/features/diet/diet-today';
import { DietWeek } from '@/features/diet/diet-week';
import { FoodSheet } from '@/features/diet/food-sheet';
import { HardDay } from '@/features/diet/hard-day';
import { menuWeek, planOn, type Food, type Meal } from '@/features/diet/model';
import { MonthSpend } from '@/features/diet/month-spend';
import { markMeal, writeHardDay } from '@/features/diet/persist';
import { RecipeSheet } from '@/features/diet/recipe-sheet';
import { scheduleOf, withWorkoutHour } from '@/features/diet/routine';
import { ShoppingNotice } from '@/features/diet/shopping-notice';
import { queueDay, trainingOn, type Training } from '@/features/diet/training';
import { TrainingTile } from '@/features/diet/training-tile';
import { hardDates, useDiet } from '@/features/diet/use-diet';
import { dayTitle, weekTitle } from '@/features/diet/words';
import { useImagesReady } from '@/features/exercises/exercise-image';
import { prefetchExerciseImages } from '@/features/exercises/prefetch-images';
import { parseSettings } from '@/features/settings/settings';
import { usePlan } from '@/features/today/use-today';
import { isWaiting } from '@/lib/is-waiting';
import { addDays } from '@/lib/local-date';
import { useLocalDate } from '@/lib/use-local-date';
import { strings } from '@/strings';
import { useThemeColors } from '@/theme';

type Part = 'today' | 'week' | 'shopping';

const PARTS = [
  { value: 'today', label: strings.diet.today },
  { value: 'week', label: strings.diet.week },
  { value: 'shopping', label: strings.diet.shopping },
] as const;

function WeekStep({
  icon,
  label,
  onPress,
}: {
  icon: 'chevron-left' | 'chevron-right';
  label: string;
  onPress: () => void;
}) {
  const colors = useThemeColors();

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      className="h-11 w-11 items-center justify-center rounded-md active:opacity-60"
    >
      <MaterialCommunityIcons name={icon} size={26} color={colors.text} />
    </Pressable>
  );
}

/** A way into a screen of its own, at the end of the day. */
function LinkRow({ label, onPress }: { label: string; onPress: () => void }) {
  const colors = useThemeColors();

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      className="min-h-[56px] flex-row items-center gap-3 active:opacity-60"
    >
      <Body className="flex-1">{label}</Body>
      <MaterialCommunityIcons name="chevron-right" size={20} color={colors.textMuted} />
    </Pressable>
  );
}

export default function DietScreen() {
  const { session, profile } = useSession();
  const userId = session?.user.id;
  const today = useLocalDate();
  const { diet, isLoading, refetch } = useDiet(userId);
  const training = usePlan(userId);
  const [part, setPart] = useState<Part>('today');
  const [weeksAhead, setWeeksAhead] = useState(0);

  const foodSheet = useRef<BottomSheetModal | null>(null);
  const recipeSheet = useRef<BottomSheetModal | null>(null);
  const [foods, setFoods] = useState<readonly Food[]>([]);
  const [recipeId, setRecipeId] = useState<string | null>(null);
  // A meal of the week belongs to another day, so only one opened from Hoje can be marked.
  const [ofToday, setOfToday] = useState(false);
  const [fresh, setFresh] = useState<string | null>(null);
  const screen = useRef<ScreenHandle | null>(null);

  const plan = diet ? planOn(diet.phases, diet.plans, today) : null;
  const week = menuWeek(addDays(today, weeksAhead * 7));
  const hard = diet ? hardDates(diet) : [];
  const hardDay = diet?.hardDays.find((day) => day.date === today && !day.cancelledAt) ?? null;
  const from = training.data ? queueDay(training.data, today, hardDay !== null) : today;
  const trainings = training.data
    ? trainingOn(training.data, [today, addDays(today, 1), ...week], from)
    : new Map<string, Training>();
  const trained = trainings.get(today) ?? null;
  const tomorrow = trainings.get(addDays(today, 1));

  // The pictures go to disk while there is signal, so the kitchen without it still has them.
  const net = useNetInfo();
  const online = net.isConnected === true && net.isInternetReachable !== false;
  const imagesReady = useImagesReady();
  const pictures = [
    ...(diet?.foods.map((food) => food.imagePath) ?? []),
    ...(plan?.meals.map((meal) => meal.imagePath) ?? []),
  ]
    .filter(Boolean)
    .join(',');

  useEffect(() => {
    if (pictures && online && imagesReady) {
      prefetchExerciseImages(pictures.split(','));
    }
  }, [pictures, online, imagesReady]);

  const openFood = (next: readonly Food[]) => {
    setFoods(next);
    foodSheet.current?.present();
  };
  const openRecipe = (meal: Meal, fromToday: boolean) => {
    setRecipeId(meal.id);
    setOfToday(fromToday);
    recipeSheet.current?.present();
  };

  const title =
    part === 'today'
      ? dayTitle(today)
      : part === 'week'
        ? weekTitle(week[0], week[6])
        : strings.diet.shopping;

  const steps = (
    <View className="-my-1.5 -mr-3 flex-row">
      <WeekStep
        icon="chevron-left"
        label={strings.diet.previousWeek}
        onPress={() => setWeeksAhead((now) => now - 1)}
      />
      <WeekStep
        icon="chevron-right"
        label={strings.diet.nextWeek}
        onPress={() => setWeeksAhead((now) => now + 1)}
      />
    </View>
  );

  // The lines of today depend on whether there is a workout in it, so they come together.
  if (isLoading || (diet && part === 'today' && isWaiting(training))) {
    return (
      <Screen title={title} headerRight={part === 'week' ? steps : null}>
        <Segments options={PARTS} selected={part} onSelect={setPart} />
        <DietSkeleton part={part} />
      </Screen>
    );
  }

  if (!diet || !plan || !userId) {
    return (
      <Screen title={strings.tabs.diet}>
        {diet ? (
          <EmptyState title={strings.diet.empty} body={strings.diet.emptyBody} />
        ) : (
          <View className="gap-4">
            <Muted>{strings.diet.loadFailed}</Muted>
            <Button
              label={strings.common.tryAgain}
              variant="secondary"
              size="md"
              fullWidth={false}
              onPress={() => void refetch()}
            />
          </View>
        )}
      </Screen>
    );
  }

  if (hardDay && part === 'today') {
    return (
      <Screen title={dayTitle(today)}>
        <HardDay
          userId={userId}
          day={hardDay}
          today={today}
          moved={from !== today && tomorrow?.kind === 'workout' ? tomorrow.code : null}
        />
      </Screen>
    );
  }

  const mark = (meal: Meal, done: boolean) => {
    setFresh(done ? meal.id : null);
    markMeal({ userId, mealId: meal.id, date: today, done });
  };

  const recipe =
    diet.plans.flatMap((row) => row.meals).find((meal) => meal.id === recipeId) ?? null;

  const badge = trained ? (
    <View className="flex-row items-center gap-3">
      {trained.kind === 'rest' ? (
        <Caption>{strings.diet.rest}</Caption>
      ) : trained.done ? (
        <Caption>{strings.diet.trained}</Caption>
      ) : null}
      <TrainingTile training={trained} today={trained.kind === 'workout'} />
    </View>
  ) : null;

  return (
    <>
      <Screen
        handle={screen}
        title={title}
        headerRight={part === 'today' ? badge : part === 'week' ? steps : null}
      >
        <Segments options={PARTS} selected={part} onSelect={setPart} />

        {part === 'today' ? (
          <>
            <ShoppingNotice
              plan={plan}
              logs={diet.shoppingLogs}
              today={today}
              onPress={() => setPart('shopping')}
            />
            <DietToday
              screen={screen}
              diet={diet}
              plan={plan}
              today={today}
              schedule={withWorkoutHour(
                scheduleOf(plan, diet.reminders),
                parseSettings(profile?.settings),
              )}
              training={trained}
              onFood={openFood}
              fresh={fresh}
              onMark={mark}
              onMeal={(meal) => openRecipe(meal, true)}
              onWorkout={() => router.navigate('/')}
            />
            <View className="rounded-lg bg-surface px-4">
              {today >= plan.startDate ? (
                <>
                  <LinkRow
                    label={strings.diet.hard.open}
                    onPress={() =>
                      writeHardDay(userId, {
                        date: today,
                        // Coming back to it keeps what was already ticked.
                        done: diet.hardDays.find((day) => day.date === today)?.done ?? [],
                        cancelledAt: null,
                      })
                    }
                  />
                  <View className="border-t border-border" />
                </>
              ) : null}
              <LinkRow label={strings.diet.rules} onPress={() => router.push('/diet/rules')} />
              <View className="border-t border-border" />
              <LinkRow
                label={strings.diet.reminders}
                onPress={() => router.push('/diet/reminders')}
              />
            </View>
          </>
        ) : part === 'week' ? (
          <DietWeek
            key={week[0]}
            dates={week}
            today={today}
            foods={diet.foods}
            planFor={(date) => planOn(diet.phases, diet.plans, date)}
            training={trainings}
            hard={hard}
            onRecipe={(meal) => openRecipe(meal, false)}
          />
        ) : (
          <>
            <DietShopping userId={userId} plan={plan} logs={diet.shoppingLogs} today={today} />
            <MonthSpend
              plans={diet.plans}
              logs={diet.shoppingLogs}
              budget={plan.budget}
              today={today}
            />
          </>
        )}
      </Screen>

      <FoodSheet ref={foodSheet} foods={foods} />
      <RecipeSheet
        ref={recipeSheet}
        userId={userId}
        meal={recipe}
        foods={diet.foods}
        cooked={plan.cooked}
        day={
          recipe && ofToday
            ? {
                done: diet.mealLogs.some(
                  (log) => log.mealId === recipe.id && log.date === today && log.done,
                ),
                onMark: (done) => {
                  recipeSheet.current?.dismiss();
                  mark(recipe, done);
                },
              }
            : null
        }
        onClose={() => recipeSheet.current?.dismiss()}
      />
    </>
  );
}
