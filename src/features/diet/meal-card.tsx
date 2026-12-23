import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { Pressable, View } from 'react-native';

import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Body, Headline, Muted } from '@/components/ui/typography';
import { haptics } from '@/lib/haptics';
import { strings } from '@/strings';
import { useThemeColors } from '@/theme';

import type { Food, Meal } from './model';
import { MealCaptions, MealStrip } from './photos';
import { itemsText } from './portion';
import { fill } from './words';

const TABULAR = { fontVariant: ['tabular-nums' as const] };

/** The hour column every line of the day hangs from. */
export const TIME_WIDTH = 54;

export type DayMeal = Meal & { done: boolean };

const spoken = (meal: Meal) =>
  `${meal.time}, ${strings.diet.slots[meal.slot]}. ${meal.title}. ${itemsText(meal.items)}`;

/** A meal still ahead: what is in it and the way to its sheet, where it can be marked. */
export function MealCard({
  meal,
  foods,
  onOpen,
}: {
  meal: DayMeal;
  foods: readonly Food[];
  onOpen: () => void;
}) {
  const colors = useThemeColors();

  return (
    <Card onPress={onOpen} accessibilityLabel={spoken(meal)}>
      <View className="flex-row">
        <Muted style={[{ width: TIME_WIDTH }, TABULAR]}>{meal.time}</Muted>
        <View className="flex-1">
          <Body className="font-medium">{strings.diet.slots[meal.slot]}</Body>
          <Body>{meal.title}</Body>
        </View>
        <MaterialCommunityIcons name="chevron-right" size={20} color={colors.textMuted} />
      </View>
      <MealStrip meal={meal} foods={foods} height={72} />
    </Card>
  );
}

type NextProps = {
  meal: DayMeal;
  foods: readonly Food[];
  onDone: () => void;
  onOpen: () => void;
  onFood: (foods: readonly Food[]) => void;
};

/** The meal coming up: the only card of the day with the ember, and one tap to mark. */
export function NextMealCard({ meal, foods, onDone, onOpen, onFood }: NextProps) {
  return (
    <View className="rounded-lg bg-surface p-4">
      <View className="flex-row pb-3.5">
        <Body
          className="font-semibold"
          style={[{ width: TIME_WIDTH }, TABULAR, { lineHeight: 24 }]}
        >
          {meal.time}
        </Body>
        <View className="flex-1">
          <Headline>{strings.diet.slots[meal.slot]}</Headline>
          <Body>{meal.title}</Body>
        </View>
      </View>

      <MealStrip meal={meal} foods={foods} height={128} onFood={onFood} />
      <MealCaptions meal={meal} />

      <View className="flex-row items-center justify-between pt-3.5">
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={strings.diet.seeRecipe}
          onPress={onOpen}
          className="min-h-[48px] justify-center active:opacity-60"
        >
          <Body className="font-medium">{strings.diet.seeRecipe}</Body>
        </Pressable>
        <Button
          label={strings.diet.markDone}
          size="md"
          fullWidth={false}
          onPress={() => {
            haptics.mark(true);
            onDone();
          }}
        />
      </View>
    </View>
  );
}

type EatenProps = {
  meal: DayMeal;
  /** Just marked: the way back is right here instead of inside the sheet. */
  fresh: boolean;
  onUndo: () => void;
  onOpen: () => void;
};

/** A meal already eaten: one line, out of the way of what is still ahead. */
export function EatenRow({ meal, fresh, onUndo, onOpen }: EatenProps) {
  const colors = useThemeColors();
  const slot = strings.diet.slots[meal.slot];

  return (
    <View className="flex-row items-center px-4">
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={fill(strings.diet.eaten, slot, meal.title)}
        onPress={onOpen}
        className="min-h-[44px] flex-1 flex-row items-center active:opacity-60"
      >
        <Muted style={[{ width: TIME_WIDTH }, TABULAR]}>{meal.time}</Muted>
        <View className="flex-1 flex-row items-center gap-1.5">
          <Muted className="shrink" numberOfLines={1}>
            {fresh ? slot : `${slot}, ${meal.title.charAt(0).toLowerCase()}${meal.title.slice(1)}`}
          </Muted>
          <MaterialCommunityIcons name="check" size={16} color={colors.textMuted} />
        </View>
      </Pressable>
      {fresh ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={fill(strings.diet.undoMeal, slot)}
          onPress={onUndo}
          className="-mr-2 min-h-[44px] justify-center px-2 active:opacity-60"
        >
          <Body className="font-semibold">{strings.diet.undo}</Body>
        </Pressable>
      ) : null}
    </View>
  );
}
