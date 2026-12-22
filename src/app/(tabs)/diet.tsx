import { useNetInfo } from '@react-native-community/netinfo';
import type { BottomSheetModal } from '@gorhom/bottom-sheet';
import { useEffect, useRef, useState } from 'react';
import { View } from 'react-native';

import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/empty-state';
import { Screen } from '@/components/ui/screen';
import { Skeleton, SkeletonScreen } from '@/components/ui/skeleton';
import { Caption, Muted } from '@/components/ui/typography';
import { useSession } from '@/features/auth/session-provider';
import { DietToday } from '@/features/diet/diet-today';
import { FoodSheet } from '@/features/diet/food-sheet';
import { planOn, type Food, type Meal } from '@/features/diet/model';
import { RecipeSheet } from '@/features/diet/recipe-sheet';
import { trainingOn } from '@/features/diet/training';
import { TrainingTile } from '@/features/diet/training-tile';
import { useDiet } from '@/features/diet/use-diet';
import { dayTitle } from '@/features/diet/words';
import { useImagesReady } from '@/features/exercises/exercise-image';
import { prefetchExerciseImages } from '@/features/exercises/prefetch-images';
import { usePlan } from '@/features/today/use-today';
import { useLocalDate } from '@/lib/use-local-date';
import { strings } from '@/strings';

export default function DietScreen() {
  const { session } = useSession();
  const userId = session?.user.id;
  const today = useLocalDate();
  const { diet, isLoading, refetch } = useDiet(userId);
  const training = usePlan(userId);

  const foodSheet = useRef<BottomSheetModal | null>(null);
  const recipeSheet = useRef<BottomSheetModal | null>(null);
  const [foods, setFoods] = useState<readonly Food[]>([]);
  const [recipe, setRecipe] = useState<Meal | null>(null);

  const plan = diet ? planOn(diet.phases, diet.plans, today) : null;
  const trained = training.data
    ? (trainingOn(training.data, [today], today).get(today) ?? null)
    : null;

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
  const openRecipe = (meal: Meal) => {
    setRecipe(meal);
    recipeSheet.current?.present();
  };

  if (!diet || !plan || !userId) {
    return (
      <Screen title={strings.tabs.diet}>
        {isLoading ? (
          <SkeletonScreen>
            <Skeleton height={48} radius={14} />
            <Skeleton height={380} radius={20} />
          </SkeletonScreen>
        ) : diet ? (
          <EmptyState title={strings.diet.empty} body={strings.diet.emptyBody} />
        ) : (
          <View className="gap-4">
            <Muted>{strings.diet.loadFailed}</Muted>
            <Button
              label={strings.common.tryAgain}
              variant="secondary"
              size="md"
              onPress={() => void refetch()}
            />
          </View>
        )}
      </Screen>
    );
  }

  return (
    <>
      <Screen
        title={dayTitle(today)}
        headerRight={
          trained ? (
            <View className="flex-row items-center gap-3">
              {trained.kind === 'rest' ? (
                <Caption>{strings.diet.rest}</Caption>
              ) : trained.done ? (
                <Caption>{strings.diet.trained}</Caption>
              ) : null}
              <TrainingTile training={trained} today />
            </View>
          ) : null
        }
      >
        <DietToday
          userId={userId}
          diet={diet}
          plan={plan}
          today={today}
          onFood={openFood}
          onRecipe={openRecipe}
        />
      </Screen>

      <FoodSheet ref={foodSheet} foods={foods} />
      <RecipeSheet ref={recipeSheet} meal={recipe} cooked={plan.cooked} />
    </>
  );
}
