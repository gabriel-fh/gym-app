import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { useNetInfo } from '@react-native-community/netinfo';
import type { BottomSheetModal } from '@gorhom/bottom-sheet';
import { useQueryClient } from '@tanstack/react-query';
import { forwardRef, useState } from 'react';
import { Pressable, View } from 'react-native';

import { Button } from '@/components/ui/button';
import { Segments } from '@/components/ui/segments';
import { Body, Caption, Headline, Label } from '@/components/ui/typography';
import { haptics } from '@/lib/haptics';
import { strings } from '@/strings';
import { useThemeColors } from '@/theme';

import { DietSheet } from './diet-sheet';
import { askIdea, patchMeal } from './idea';
import type { Food, Meal } from './model';
import { takeDishPhoto } from './own-photo';
import { MealCaptions, MealStrip } from './photos';
import { itemsText } from './portion';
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

function TextButton({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      className="min-h-[48px] justify-center active:opacity-60"
    >
      <Body className="font-medium">{label}</Body>
    </Pressable>
  );
}

const PARTS = [
  { value: 'saved', label: strings.diet.recipeSaved },
  { value: 'idea', label: strings.diet.recipeIdea },
] as const;

type PhotoStatus = 'sending' | 'denied' | 'failed';

const PHOTO_NOTE: Record<PhotoStatus, string> = {
  sending: strings.diet.photoSending,
  denied: strings.diet.photoDenied,
  failed: strings.diet.photoFailed,
};

/** The picture of this dish, taken by who cooked it. */
function DishPhoto({ userId, meal }: { userId: string; meal: Meal }) {
  const colors = useThemeColors();
  const client = useQueryClient();
  const [status, setStatus] = useState<PhotoStatus | null>(null);

  const take = async () => {
    setStatus('sending');
    const result = await takeDishPhoto(userId, meal.id, meal.imagePath);

    if (result.status === 'done') {
      patchMeal(client, userId, meal.id, { imagePath: result.path });
    }
    setStatus(result.status === 'denied' || result.status === 'failed' ? result.status : null);
  };

  return (
    <View className="border-y border-border">
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={strings.diet.takeDishPhoto}
        disabled={status === 'sending'}
        onPress={() => void take()}
        className="min-h-[56px] flex-row items-center gap-3 active:opacity-60"
      >
        <MaterialCommunityIcons name="camera-outline" size={20} color={colors.textMuted} />
        <Body className="flex-1 font-medium">{strings.diet.takeDishPhoto}</Body>
      </Pressable>
      {status ? <Caption className="pb-3">{PHOTO_NOTE[status]}</Caption> : null}
    </View>
  );
}

/** What only a meal of today has: whether it was eaten, and the way to say so. */
type Day = { done: boolean; onMark: (done: boolean) => void };

type RecipeProps = {
  userId: string;
  meal: Meal;
  foods: readonly Food[];
  /** How much a raw portion weighs once cooked, a line per food. A guide, never a target. */
  cooked: readonly string[];
  day: Day | null;
  onClose: () => void;
};

export function Recipe({ userId, meal, foods, cooked, day, onClose }: RecipeProps) {
  const client = useQueryClient();
  const net = useNetInfo();
  const offline = net.isConnected === false || net.isInternetReachable === false;
  const [part, setPart] = useState<'saved' | 'idea'>('saved');
  const [asking, setAsking] = useState(false);
  const [failed, setFailed] = useState(false);
  const items = itemsText(meal.items).toLowerCase();
  const weights = cooked.filter((line) => {
    const food = line.toLowerCase().match(/ de (\S+) cru/)?.[1];
    return !food || items.includes(food);
  });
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
      <View className="gap-4">
        <Headline>{meal.title}</Headline>
        <View>
          <MealStrip meal={meal} foods={foods} height={128} />
          <MealCaptions meal={meal} />
        </View>
      </View>

      {idea ? <Segments options={PARTS} selected={part} onSelect={setPart} /> : null}

      {shown ? <Caption>{fill(strings.diet.ideaTime, shown.minutes)}</Caption> : null}
      <Steps steps={shown ? shown.steps : meal.recipe} />

      <View className="gap-2">
        {failed || offline ? (
          <Caption>{offline ? strings.diet.ideaOffline : strings.diet.ideaFailed}</Caption>
        ) : null}
        <Button
          label={asking ? strings.diet.ideaAsking : strings.diet.ideaAsk}
          icon="refresh"
          variant="secondary"
          size="md"
          disabled={asking || offline}
          onPress={() => void ask()}
        />
      </View>

      {weights.length > 0 ? (
        <View className="gap-1">
          <Label>{strings.diet.cookedTitle}</Label>
          <Caption>{strings.diet.cookedHint}</Caption>
          {weights.map((line) => (
            <Body key={line}>{line}</Body>
          ))}
        </View>
      ) : null}

      <View className="gap-1">
        <Label>{strings.diet.foodWhy}</Label>
        <Body>{meal.why}</Body>
      </View>

      {day ? (
        <>
          <DishPhoto userId={userId} meal={meal} />
          <View className="flex-row items-center justify-between">
            <TextButton label={strings.common.close} onPress={onClose} />
            {day.done ? (
              <TextButton label={strings.diet.undo} onPress={() => day.onMark(false)} />
            ) : (
              <Button
                label={strings.diet.markDone}
                size="md"
                fullWidth={false}
                onPress={() => {
                  haptics.mark(true);
                  day.onMark(true);
                }}
              />
            )}
          </View>
        </>
      ) : null}
    </View>
  );
}

type Props = Omit<RecipeProps, 'meal'> & { meal: Meal | null };

/** How to make a meal, kept on the phone with the menu, so it opens without signal. */
export const RecipeSheet = forwardRef<BottomSheetModal, Props>(function RecipeSheet(
  { meal, ...rest },
  ref,
) {
  return (
    <DietSheet ref={ref}>{meal ? <Recipe key={meal.id} meal={meal} {...rest} /> : null}</DietSheet>
  );
});
