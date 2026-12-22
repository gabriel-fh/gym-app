import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { Pressable, View } from 'react-native';

import { Button } from '@/components/ui/button';
import { Tick } from '@/components/ui/tick';
import { Body, Caption, Headline, Muted } from '@/components/ui/typography';
import { haptics } from '@/lib/haptics';
import { strings } from '@/strings';
import { useThemeColors } from '@/theme';

import type { Food, Meal } from './model';
import { foodsOf, MealPhoto } from './photos';
import { fill } from './words';

const TABULAR = { fontVariant: ['tabular-nums' as const] };

/** The hour column every line of the day hangs from. */
export const TIME_WIDTH = 48;

export type DayMeal = Meal & { done: boolean };

type Props = {
  meal: DayMeal;
  foods: readonly Food[];
  onDone: () => void;
  onRecipe: () => void;
  onFood: (foods: readonly Food[]) => void;
  onPhoto: () => void;
  /** How sending the photo is going, in words, when there is something to say. */
  photoNote: string | null;
};

function TextAction({
  label,
  accessibilityLabel = label,
  icon,
  onPress,
}: {
  label: string;
  accessibilityLabel?: string;
  icon?: keyof typeof MaterialCommunityIcons.glyphMap;
  onPress: () => void;
}) {
  const colors = useThemeColors();

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      onPress={onPress}
      className="min-h-11 flex-row items-center gap-2 active:opacity-60"
    >
      {icon ? <MaterialCommunityIcons name={icon} size={19} color={colors.textMuted} /> : null}
      <Body className="font-medium">{label}</Body>
    </Pressable>
  );
}

/** A meal of the day that is not the one coming up: small, whole, and one tap to mark. */
export function MealCard({ meal, foods, onDone, onRecipe, onFood, onPhoto, photoNote }: Props) {
  const colors = useThemeColors();
  const eaten = foodsOf(
    foods,
    meal.items.flatMap((item) => item.foods),
  );

  return (
    <View className="rounded-lg bg-surface pb-1.5 pl-4 pr-1 pt-2">
      <View className="flex-row items-center">
        <Muted style={[{ width: TIME_WIDTH }, TABULAR]}>{meal.time}</Muted>
        <Body className="flex-1 font-semibold">{meal.title}</Body>
        <Tick checked={meal.done} label={fill(strings.diet.done, meal.title)} onPress={onDone} />
      </View>

      <View style={{ marginLeft: TIME_WIDTH }} className="gap-2.5 pr-3 pt-1.5">
        <View style={{ opacity: meal.done ? 0.55 : 1 }}>
          <MealPhoto meal={meal} foods={eaten} height={60} rounded onFood={onFood} />
        </View>
        <Caption className="text-text">{meal.items.map((item) => item.text).join(', ')}</Caption>
        <Caption>{meal.why}</Caption>
        <View className="flex-row items-center justify-between">
          <TextAction label={strings.diet.seeRecipe} onPress={onRecipe} />
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={strings.diet.takeDishPhoto}
            onPress={onPhoto}
            className="-mr-3 h-11 w-11 items-center justify-center active:opacity-60"
          >
            <MaterialCommunityIcons name="camera-outline" size={21} color={colors.textMuted} />
          </Pressable>
        </View>
        {photoNote ? <Caption>{photoNote}</Caption> : null}
      </View>
    </View>
  );
}

/** The meal coming up: the only large card of the day, and the only one with the ember. */
export function NextMealCard({ meal, foods, onDone, onRecipe, onFood, onPhoto, photoNote }: Props) {
  const colors = useThemeColors();
  const eaten = foodsOf(
    foods,
    meal.items.flatMap((item) => item.foods),
  );

  return (
    <View className="overflow-hidden rounded-lg bg-surface">
      <MealPhoto meal={meal} foods={eaten} height={176} onFood={onFood} />

      <View className="gap-4 p-4">
        <View className="gap-0.5">
          <Headline>{meal.title}</Headline>
          <Caption style={TABULAR}>
            {fill(strings.diet.at, strings.diet.slots[meal.slot], meal.time)}
          </Caption>
        </View>

        <View>
          {meal.items.map((item, index) => {
            const details = foodsOf(foods, item.foods);

            return (
              <Pressable
                key={item.text}
                accessibilityRole="button"
                accessibilityLabel={fill(strings.diet.openFood, item.text)}
                disabled={details.length === 0}
                onPress={() => onFood(details)}
                className={`min-h-11 flex-row items-center gap-3 active:opacity-60 ${
                  index > 0 ? 'border-t border-border' : ''
                }`}
              >
                <Body className="flex-1">{item.text}</Body>
                {details.length > 0 ? (
                  <MaterialCommunityIcons name="chevron-right" size={20} color={colors.textMuted} />
                ) : null}
              </Pressable>
            );
          })}
        </View>

        <Muted>{meal.why}</Muted>

        <View className="gap-2">
          <Button
            label={strings.diet.markDone}
            icon="checkbox-blank-outline"
            onPress={() => {
              haptics.mark(true);
              onDone();
            }}
          />
          <View className="flex-row justify-between">
            <TextAction label={strings.diet.seeRecipe} onPress={onRecipe} />
            <TextAction label={strings.diet.cooked} icon="scale" onPress={onRecipe} />
            <TextAction
              label={strings.diet.photoShort}
              accessibilityLabel={strings.diet.takeDishPhoto}
              icon="camera-outline"
              onPress={onPhoto}
            />
          </View>
          {photoNote ? <Caption>{photoNote}</Caption> : null}
        </View>
      </View>
    </View>
  );
}
