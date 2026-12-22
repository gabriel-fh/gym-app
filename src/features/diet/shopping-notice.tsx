import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { Pressable, View } from 'react-native';

import { Body, Caption } from '@/components/ui/typography';
import type { LocalDate } from '@/lib/local-date';
import { strings } from '@/strings';
import { useThemeColors } from '@/theme';

import {
  isFirstWeek,
  isShoppingDay,
  leftoversAsked,
  listWeekOn,
  shoppingRows,
  shoppingTotals,
  type MealPlan,
  type ShoppingLog,
} from './model';
import { about, fill } from './words';

type Props = {
  plan: MealPlan;
  logs: readonly ShoppingLog[];
  today: LocalDate;
  onPress: () => void;
};

/** On a shopping day, until everything on the list is bought. */
export function ShoppingNotice({ plan, logs, today, onPress }: Props) {
  const colors = useThemeColors();
  const weekStart = listWeekOn(plan, today);
  const missing = shoppingRows(plan, logs, weekStart).filter((row) => !row.checked);

  if (!isShoppingDay(plan, today) || missing.length === 0) {
    return null;
  }

  const first = isFirstWeek(plan, weekStart);
  const title = first ? strings.diet.firstPurchase : strings.diet.shoppingDay;
  const body =
    first || leftoversAsked(logs, weekStart)
      ? fill(
          first ? strings.diet.firstPurchaseHint : strings.diet.shoppingDayHint,
          missing.length,
          about(shoppingTotals(missing).estimate),
        )
      : strings.diet.shoppingDayAsk;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${title}. ${body}`}
      onPress={onPress}
      className="flex-row items-center gap-3 rounded-lg bg-surface p-4 active:opacity-70"
    >
      <MaterialCommunityIcons name="cart-outline" size={22} color={colors.textMuted} />
      <View className="flex-1 gap-0.5">
        <Body className="font-medium">{title}</Body>
        <Caption>{body}</Caption>
      </View>
      <MaterialCommunityIcons name="chevron-right" size={22} color={colors.textMuted} />
    </Pressable>
  );
}
