import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { Image } from 'expo-image';
import { Pressable, View } from 'react-native';

import { Body, Muted } from '@/components/ui/typography';
import { useExerciseImage } from '@/features/exercises/exercise-image';
import { strings } from '@/strings';
import { useThemeColors } from '@/theme';

import type { Food, Meal } from './model';
import { itemsText, portionOf, shareOf } from './portion';
import type { MealItem } from './schema';
import { fill } from './words';

/** A picture filling the frame it is put in. Without one, a drawn mark. */
export function DietImage({
  path,
  label,
  mark = 'food-outline',
  fit = 'cover',
  onRatio,
}: {
  path: string | null;
  label: string;
  mark?: 'food-outline' | 'image-outline';
  /** Whole, with whatever is behind the frame showing around it. */
  fit?: 'cover' | 'contain';
  /** The width of the picture over its height, once it is known. */
  onRatio?: (ratio: number) => void;
}) {
  const colors = useThemeColors();
  const image = useExerciseImage(path);

  return (
    <View
      className={`flex-1 items-center justify-center ${fit === 'cover' ? 'bg-surface-muted' : ''}`}
    >
      {image ? (
        <Image
          source={image.source}
          recyclingKey={image.source.cacheKey ?? image.source.uri}
          accessibilityLabel={label}
          style={{ width: '100%', height: '100%' }}
          contentFit={fit}
          cachePolicy="memory-disk"
          transition={120}
          onLoad={({ source }) => {
            image.onLoad();
            if (source.width > 0 && source.height > 0) {
              onRatio?.(source.width / source.height);
            }
          }}
          onError={image.onError}
        />
      ) : (
        <MaterialCommunityIcons name={mark} size={22} color={colors.textMuted} />
      )}
    </View>
  );
}

type StripProps = {
  meal: Meal;
  foods: readonly Food[];
  height: number;
  corners?: 'sm' | 'md';
  /** Absent where the whole strip is part of a larger touch. */
  onFood?: (foods: readonly Food[]) => void;
};

/** A row of more pictures than this has no room for a least width. */
const ROOMY = 4;
const LEAST_WIDTH = 68;

function column(meal: Meal, item: MealItem) {
  return {
    flexGrow: shareOf(item.text),
    flexBasis: 0,
    minWidth: meal.items.length <= ROOMY ? LEAST_WIDTH : 0,
  };
}

/**
 * The dish as I photographed it, or, until then, one picture per item side by side, wider
 * for the larger portion. An item of two foods stacks them, so the captions still line up.
 */
export function MealStrip({
  meal,
  foods,
  height,
  corners: step = height > 100 ? 'md' : 'sm',
  onFood,
}: StripProps) {
  const corners = step === 'md' ? 'rounded-md' : 'rounded-sm';

  if (meal.imagePath) {
    return (
      <View style={{ height }} className={`overflow-hidden ${corners}`}>
        <DietImage path={meal.imagePath} label={fill(strings.diet.dishPhoto, meal.title)} />
      </View>
    );
  }

  return (
    <View style={{ height }} className={`flex-row gap-0.5 overflow-hidden ${corners}`}>
      {meal.items.map((item) => {
        const eaten = foodsOf(foods, item.foods);
        const pictures = (
          <>
            {eaten.map((food) => (
              <DietImage key={food.slug} path={food.imagePath} label={food.name} />
            ))}
            {eaten.length === 0 ? <DietImage path={null} label={item.text} /> : null}
          </>
        );

        return onFood && eaten.length > 0 ? (
          <Pressable
            key={item.text}
            accessibilityRole="button"
            accessibilityLabel={fill(strings.diet.openFood, item.text)}
            onPress={() => onFood(eaten)}
            style={column(meal, item)}
            className="gap-0.5 active:opacity-80"
          >
            {pictures}
          </Pressable>
        ) : (
          <View key={item.text} style={column(meal, item)} className="gap-0.5">
            {pictures}
          </View>
        );
      })}
    </View>
  );
}

/** How much of each food, under its picture. */
export function MealCaptions({ meal }: { meal: Meal }) {
  return (
    <View accessible accessibilityLabel={itemsText(meal.items)} className="flex-row gap-0.5 pt-2">
      {meal.items.map((item) => {
        const { amount, name } = portionOf(item.text);

        return (
          <View key={item.text} style={column(meal, item)} className="pr-1">
            <Body className="font-semibold" style={{ fontVariant: ['tabular-nums'] }}>
              {amount}
            </Body>
            {name ? <Muted>{name}</Muted> : null}
          </View>
        );
      })}
    </View>
  );
}

/**
 * The meal with only what has a picture, for a strip whose items are written out under it
 * and need no drawn mark in the gaps. Null when nothing in it has one.
 */
export function withPictures(meal: Meal, foods: readonly Food[]): Meal | null {
  const seen = new Set(foods.flatMap((food) => (food.imagePath ? [food.slug] : [])));
  const items = meal.items
    .map((item) => ({ ...item, foods: item.foods.filter((slug) => seen.has(slug)) }))
    .filter((item) => item.foods.length > 0);

  return meal.imagePath || items.length > 0 ? { ...meal, items } : null;
}

/** The foods of a list of names, each once, in the order they come. */
export function foodsOf(all: readonly Food[], slugs: readonly string[]): Food[] {
  return Array.from(new Set(slugs)).flatMap((slug) => all.find((food) => food.slug === slug) ?? []);
}
