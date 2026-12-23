import { View } from 'react-native';

import { AnimatedProgressBar } from '@/components/ui/reacticx/organisms/progress';
import { Body, Muted } from '@/components/ui/typography';
import type { LocalDate } from '@/lib/local-date';
import { strings } from '@/strings';
import { useThemeColors } from '@/theme';

import { monthSpent, type MealPlan, type ShoppingLog } from './model';
import { fill, monthName, reais } from './words';

type Props = {
  plans: readonly MealPlan[];
  logs: readonly ShoppingLog[];
  /** Null in a menu that set no cap. */
  budget: number | null;
  today: LocalDate;
};

const TABULAR = { fontVariant: ['tabular-nums' as const] };

/** What the month spent beside its cap. Going over is a number, not a warning. */
export function MonthSpend({ plans, logs, budget, today }: Props) {
  const colors = useThemeColors();
  const month = today.slice(0, 7);
  const spent = monthSpent(plans, logs, month);

  return (
    <View className="gap-3 rounded-lg bg-surface p-4">
      <View className="flex-row flex-wrap items-baseline justify-between gap-x-3">
        <Body className="font-semibold">{monthName(month)}</Body>
        <Body style={TABULAR}>
          {reais(spent)}
          {budget ? (
            <Muted style={TABULAR}>{` ${fill(strings.diet.monthCap, reais(budget))}`}</Muted>
          ) : null}
        </Body>
      </View>
      {budget ? (
        <AnimatedProgressBar
          progress={Math.min(1, spent / budget)}
          height={8}
          borderRadius={4}
          progressColor={colors.text}
          trackColor={colors.surfaceMuted}
        />
      ) : null}
    </View>
  );
}
