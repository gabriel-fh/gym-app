import type { BottomSheetModal } from '@gorhom/bottom-sheet';
import { forwardRef } from 'react';
import { View } from 'react-native';

import { Body, Caption, Headline, Label } from '@/components/ui/typography';
import { strings } from '@/strings';

import { DietSheet } from './diet-sheet';
import type { Meal } from './model';

function Steps({ steps }: { steps: readonly string[] }) {
  return (
    <View className="gap-3.5">
      {steps.map((step, index) => (
        <View key={step} className="flex-row">
          <Body className="w-8 font-bold text-text-muted" style={{ fontVariant: ['tabular-nums'] }}>
            {index + 1}
          </Body>
          <Body className="flex-1">{step}</Body>
        </View>
      ))}
    </View>
  );
}

type Props = {
  meal: Meal | null;
  /** How much a raw portion weighs once cooked. A guide, never a target. */
  cooked: readonly string[];
};

/** How to make a meal, kept on the phone with the menu, so it opens without signal. */
export const RecipeSheet = forwardRef<BottomSheetModal, Props>(function RecipeSheet(
  { meal, cooked },
  ref,
) {
  return (
    <DietSheet ref={ref}>
      {meal ? (
        <View className="gap-5 px-5 pt-3">
          <View className="gap-0.5">
            <Headline>{meal.title}</Headline>
            <Caption>{meal.items.map((item) => item.text).join(', ')}</Caption>
          </View>

          <Steps steps={meal.recipe} />

          {cooked.length > 0 ? (
            <View className="gap-1">
              <Label>{strings.diet.cookedTitle}</Label>
              <Caption>{strings.diet.cookedHint}</Caption>
              {cooked.map((line) => (
                <Caption key={line}>{line}</Caption>
              ))}
            </View>
          ) : null}
        </View>
      ) : null}
    </DietSheet>
  );
});
