import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { Image } from 'expo-image';
import { Pressable, View } from 'react-native';

import { useExerciseImage } from '@/features/exercises/exercise-image';
import { strings } from '@/strings';
import { useThemeColors } from '@/theme';

import type { Food, Meal } from './model';
import { fill } from './words';

/** A picture of the menu, filling the frame it is put in. Without one, a drawn mark. */
export function DietImage({ path, label }: { path: string | null; label: string }) {
  const colors = useThemeColors();
  const image = useExerciseImage(path);

  return (
    <View className="flex-1 items-center justify-center bg-surface-muted">
      {image ? (
        <Image
          source={image.source}
          recyclingKey={image.source.cacheKey ?? image.source.uri}
          accessibilityLabel={label}
          style={{ width: '100%', height: '100%' }}
          contentFit="cover"
          cachePolicy="memory-disk"
          transition={120}
          onLoad={image.onLoad}
          onError={image.onError}
        />
      ) : (
        <MaterialCommunityIcons name="food-outline" size={22} color={colors.textMuted} />
      )}
    </View>
  );
}

type Props = {
  meal: Meal;
  foods: readonly Food[];
  height: number;
  /** The strip inside a card has its own corners; the one that opens a card has the card's. */
  rounded?: boolean;
  onFood: (foods: readonly Food[]) => void;
};

/** The dish as I photographed it, or, until then, what goes in it side by side. */
export function MealPhoto({ meal, foods, height, rounded = false, onFood }: Props) {
  if (meal.imagePath) {
    return (
      <View style={{ height }} className={`overflow-hidden ${rounded ? 'rounded-sm' : ''}`}>
        <DietImage path={meal.imagePath} label={fill(strings.diet.dishPhoto, meal.title)} />
      </View>
    );
  }

  return (
    <View
      style={{ height }}
      className={`flex-row gap-0.5 overflow-hidden ${rounded ? 'rounded-sm' : ''}`}
    >
      {foods.map((food) => (
        <Pressable
          key={food.slug}
          accessibilityRole="button"
          accessibilityLabel={fill(strings.diet.openFood, food.name)}
          onPress={() => onFood([food])}
          className="flex-1 active:opacity-80"
        >
          <DietImage path={food.imagePath} label={food.name} />
        </Pressable>
      ))}
    </View>
  );
}

/** The foods of a list of names, each once, in the order they come. */
export function foodsOf(all: readonly Food[], slugs: readonly string[]): Food[] {
  return Array.from(new Set(slugs)).flatMap((slug) => all.find((food) => food.slug === slug) ?? []);
}
