import { useNetInfo } from '@react-native-community/netinfo';
import type { BottomSheetModal } from '@gorhom/bottom-sheet';
import { useQueryClient } from '@tanstack/react-query';
import { forwardRef, useState } from 'react';
import { View } from 'react-native';

import { Button } from '@/components/ui/button';
import { Segments } from '@/components/ui/segments';
import { Body, Caption, Headline, Label } from '@/components/ui/typography';
import { strings } from '@/strings';

import { DietSheet } from './diet-sheet';
import { askIdea, patchMeal } from './idea';
import type { Meal } from './model';
import { fill } from './words';

function Steps({ steps }: { steps: readonly string[] }) {
  return (
    <View className="gap-3.5">
      {steps.map((step, index) => (
        <View key={`${index}:${step}`} className="flex-row">
          <Body className="w-8 font-bold text-text-muted" style={{ fontVariant: ['tabular-nums'] }}>
            {index + 1}
          </Body>
          <Body className="flex-1">{step}</Body>
        </View>
      ))}
    </View>
  );
}

const PARTS = [
  { value: 'saved', label: strings.diet.recipeSaved },
  { value: 'idea', label: strings.diet.recipeIdea },
] as const;

type RecipeProps = { userId: string; meal: Meal; cooked: readonly string[] };

export function Recipe({ userId, meal, cooked }: RecipeProps) {
  const client = useQueryClient();
  const net = useNetInfo();
  const offline = net.isConnected === false || net.isInternetReachable === false;
  const [part, setPart] = useState<'saved' | 'idea'>('saved');
  const [asking, setAsking] = useState(false);
  const [failed, setFailed] = useState(false);
  const { idea } = meal;
  const shown = part === 'idea' ? idea : null;

  const ask = async () => {
    setAsking(true);
    setFailed(false);

    try {
      patchMeal(client, userId, meal.id, { idea: await askIdea(meal.id) });
      setPart('idea');
    } catch {
      setPart('saved');
      setFailed(true);
    } finally {
      setAsking(false);
    }
  };

  return (
    <View className="gap-5 px-5 pt-3">
      <View className="gap-0.5">
        <Headline>{meal.title}</Headline>
        <Caption>{meal.items.map((item) => item.text).join(', ')}</Caption>
      </View>

      {idea ? <Segments options={PARTS} selected={part} onSelect={setPart} /> : null}

      {shown ? <Caption>{fill(strings.diet.ideaTime, shown.minutes)}</Caption> : null}
      <Steps steps={shown ? shown.steps : meal.recipe} />

      {cooked.length > 0 ? (
        <View className="gap-1">
          <Label>{strings.diet.cookedTitle}</Label>
          <Caption>{strings.diet.cookedHint}</Caption>
          {cooked.map((line) => (
            <Caption key={line}>{line}</Caption>
          ))}
        </View>
      ) : null}

      <View className="gap-2">
        {failed || offline ? (
          <Caption>{offline ? strings.diet.ideaOffline : strings.diet.ideaFailed}</Caption>
        ) : null}
        <Button
          label={asking ? strings.diet.ideaAsking : strings.diet.ideaAsk}
          icon="refresh"
          variant="secondary"
          disabled={asking || offline}
          onPress={() => void ask()}
        />
      </View>
    </View>
  );
}

type Props = {
  userId: string;
  meal: Meal | null;
  /** How much a raw portion weighs once cooked. A guide, never a target. */
  cooked: readonly string[];
};

/** How to make a meal, kept on the phone with the menu, so it opens without signal. */
export const RecipeSheet = forwardRef<BottomSheetModal, Props>(function RecipeSheet(
  { userId, meal, cooked },
  ref,
) {
  return (
    <DietSheet ref={ref}>
      {meal ? <Recipe key={meal.id} userId={userId} meal={meal} cooked={cooked} /> : null}
    </DietSheet>
  );
});
