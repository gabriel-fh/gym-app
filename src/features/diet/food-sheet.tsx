import type { BottomSheetModal } from '@gorhom/bottom-sheet';
import { forwardRef } from 'react';
import { Linking, Pressable, View } from 'react-native';

import { Body, Caption, Headline, Label, Muted } from '@/components/ui/typography';
import { strings } from '@/strings';

import { DietSheet } from './diet-sheet';
import type { Food } from './model';
import { DietImage } from './photos';
import { fill } from './words';

const PHOTO_HEIGHT = 230;

function FoodDetails({ food }: { food: Food }) {
  const { credit, sourceUrl } = food;

  return (
    <View>
      <View style={{ height: PHOTO_HEIGHT }}>
        <DietImage path={food.imagePath} label={food.name} />
      </View>

      <View className="gap-4 p-5">
        <View className="gap-0.5">
          <Headline>{food.name}</Headline>
          <Muted>{food.nutrients.join(', ')}</Muted>
        </View>

        <View className="gap-0.5">
          <Label>{strings.diet.foodWhy}</Label>
          <Body>{food.why}</Body>
        </View>

        {food.tip ? (
          <View className="gap-0.5">
            <Label>{strings.diet.foodTip}</Label>
            <Body>{food.tip}</Body>
          </View>
        ) : null}

        {credit && sourceUrl ? (
          <Pressable
            accessibilityRole="link"
            accessibilityLabel={strings.diet.photoSource}
            onPress={() => void Linking.openURL(sourceUrl)}
            className="min-h-11 justify-center active:opacity-60"
          >
            <Caption className="underline">{fill(strings.diet.photoCredit, credit)}</Caption>
          </Pressable>
        ) : null}
      </View>
    </View>
  );
}

/** What a food of the menu is there for. An item with two of them opens on both. */
export const FoodSheet = forwardRef<BottomSheetModal, { foods: readonly Food[] }>(
  function FoodSheet({ foods }, ref) {
    return (
      <DietSheet ref={ref}>
        <View className="pt-2">
          {foods.map((food) => (
            <FoodDetails key={food.slug} food={food} />
          ))}
        </View>
      </DietSheet>
    );
  },
);
