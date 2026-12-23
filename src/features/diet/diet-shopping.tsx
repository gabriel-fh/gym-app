import { memo, useCallback, useEffect, useRef, useState } from 'react';
import { Pressable, TextInput, View } from 'react-native';

import { Button } from '@/components/ui/button';
import { Tick } from '@/components/ui/tick';
import { Body, Caption, Headline, Label, Muted } from '@/components/ui/typography';
import { addDays, type LocalDate } from '@/lib/local-date';
import { strings } from '@/strings';
import { useThemeColors } from '@/theme';
import { fontFamily, radius, typeScale } from '@/theme/tokens';

import {
  canHalve,
  isFirstWeek,
  isShoppingDay,
  leftoversAsked,
  listWeekOn,
  shoppingRows,
  shoppingTotals,
  type MealPlan,
  type ShoppingLog,
  type ShoppingRow,
} from './model';
import { writeShopping } from './persist';
import { fill, parsePrice, reais, shortDate } from './words';

const TABULAR = { fontVariant: ['tabular-nums' as const] };

/** The row as the phone has it, or the one the week starts with. */
function logOf(logs: readonly ShoppingLog[], itemId: string, weekStart: LocalDate): ShoppingLog {
  return (
    logs.find((log) => log.itemId === itemId && log.weekStart === weekStart) ?? {
      itemId,
      weekStart,
      checked: false,
      leftover: null,
      paid: null,
    }
  );
}

function PriceField({
  label,
  value,
  onChange,
}: {
  label: string;
  value: number | null;
  onChange: (value: number | null) => void;
}) {
  const colors = useThemeColors();
  const [text, setText] = useState<string | null>(null);

  // Typing writes at every change that reads as a price, so leaving the screen with the
  // field still focused loses nothing.
  const change = (next: string) => {
    setText(next);
    const price = parsePrice(next);
    if (price !== null || next.trim() === '') {
      onChange(price);
    }
  };

  return (
    <TextInput
      accessibilityLabel={label}
      value={text ?? (value === null ? '' : value.toFixed(2).replace('.', ','))}
      onChangeText={change}
      onBlur={() => setText(null)}
      placeholder={strings.diet.paid}
      placeholderTextColor={colors.textMuted}
      keyboardType="decimal-pad"
      maxLength={9}
      style={{
        width: 96,
        height: 44,
        paddingHorizontal: 10,
        paddingVertical: 0,
        borderRadius: radius.sm,
        backgroundColor: colors.background,
        color: colors.text,
        fontFamily: fontFamily.regular,
        fontSize: typeScale.body.size,
        textAlign: 'right',
        fontVariant: ['tabular-nums'],
      }}
    />
  );
}

type RowProps = {
  row: ShoppingRow;
  first: boolean;
  onChange: (itemId: string, next: Partial<ShoppingLog>) => void;
};

/** The rows are built again at every mark; only the one that says something new is drawn. */
function sameRow(a: RowProps, b: RowProps): boolean {
  return (
    a.first === b.first &&
    a.onChange === b.onChange &&
    a.row.item === b.row.item &&
    a.row.checked === b.row.checked &&
    a.row.paid === b.row.paid &&
    a.row.quantity === b.row.quantity &&
    a.row.estimate === b.row.estimate
  );
}

const Row = memo(function Row({ row, first, onChange }: RowProps) {
  const id = row.item.id;

  return (
    <View
      className={`min-h-14 flex-row items-center gap-1 py-2 ${
        first ? '' : 'border-t border-border'
      }`}
    >
      <View className="-ml-2.5">
        <Tick
          checked={row.checked}
          label={fill(strings.diet.bought, row.item.name)}
          onPress={() => onChange(id, { checked: !row.checked })}
        />
      </View>
      <View className="flex-1">
        <Body>{row.item.name}</Body>
        <Caption style={TABULAR}>{`${row.quantity}, ${reais(row.estimate)}`}</Caption>
      </View>
      <PriceField
        label={fill(strings.diet.paidFor, row.item.name)}
        value={row.paid}
        onChange={(paid) => onChange(id, paid === null ? { paid } : { paid, checked: true })}
      />
    </View>
  );
}, sameRow);

const SHARES = [
  { share: 0, label: strings.diet.leftoverNone },
  { share: 0.5, label: strings.diet.leftoverHalf },
  { share: 1, label: strings.diet.leftoverAll },
] as const;

/** Asked before the list of a shopping day: what is still at home comes off it. */
function Leftovers({
  plan,
  logs,
  weekStart,
  onSave,
}: {
  plan: MealPlan;
  logs: readonly ShoppingLog[];
  weekStart: LocalDate;
  onSave: (logs: ShoppingLog[]) => void;
}) {
  const [shares, setShares] = useState<Record<string, number>>(() =>
    Object.fromEntries(
      plan.shopping.map((item) => [item.id, logOf(logs, item.id, weekStart).leftover ?? 0]),
    ),
  );

  return (
    <View className="gap-5">
      <View className="gap-0.5">
        <Headline>{strings.diet.leftoverTitle}</Headline>
        <Muted>
          {fill(
            strings.diet.leftoverHint,
            shortDate(addDays(weekStart, 1)),
            shortDate(addDays(weekStart, 7)),
          )}
        </Muted>
      </View>

      <View className="rounded-lg bg-surface px-4">
        {plan.shopping.map((item, index) => (
          <View
            key={item.id}
            className={`min-h-14 flex-row items-center gap-3 py-2 ${
              index > 0 ? 'border-t border-border' : ''
            }`}
          >
            <View className="flex-1">
              <Body>{item.name}</Body>
              <Caption style={TABULAR}>{item.quantity}</Caption>
            </View>

            <View
              accessibilityRole="radiogroup"
              accessibilityLabel={item.name}
              className="flex-row gap-0.5 rounded-sm bg-background"
            >
              {SHARES.filter(({ share }) => share !== 0.5 || canHalve(item.quantity)).map(
                ({ share, label }) => {
                  const on = shares[item.id] === share;

                  return (
                    <Pressable
                      key={share}
                      accessibilityRole="radio"
                      accessibilityState={{ checked: on }}
                      accessibilityLabel={`${item.name}, ${label}`}
                      onPress={() => setShares((now) => ({ ...now, [item.id]: share }))}
                      className={`h-11 justify-center rounded-sm px-2.5 active:opacity-70 ${
                        on ? 'bg-text' : ''
                      }`}
                    >
                      <Caption className={on ? 'font-bold text-background' : 'font-medium'}>
                        {label}
                      </Caption>
                    </Pressable>
                  );
                },
              )}
            </View>
          </View>
        ))}
      </View>

      <Button
        label={strings.diet.leftoverSave}
        onPress={() =>
          onSave(
            plan.shopping.map((item) => ({
              ...logOf(logs, item.id, weekStart),
              leftover: shares[item.id],
            })),
          )
        }
      />
    </View>
  );
}

type Props = {
  userId: string;
  plan: MealPlan;
  logs: readonly ShoppingLog[];
  today: LocalDate;
};

export function DietShopping({ userId, plan, logs, today }: Props) {
  const weekStart = listWeekOn(plan, today);
  const first = isFirstWeek(plan, weekStart) ? plan.firstPurchase : null;
  const rows = shoppingRows(plan, logs, weekStart);
  const totals = shoppingTotals(rows);
  const [asking, setAsking] = useState(false);

  // The same function for as long as the screen lives, so a mark draws its own row only.
  const latest = useRef({ userId, logs, weekStart });
  useEffect(() => {
    latest.current = { userId, logs, weekStart };
  }, [userId, logs, weekStart]);
  const change = useCallback((itemId: string, next: Partial<ShoppingLog>) => {
    const now = latest.current;
    writeShopping(now.userId, [{ ...logOf(now.logs, itemId, now.weekStart), ...next }]);
  }, []);

  const ask =
    !first &&
    (asking ||
      (isShoppingDay(plan, today) &&
        !leftoversAsked(logs, weekStart) &&
        !rows.some((row) => row.checked)));

  if (ask) {
    return (
      <Leftovers
        key={weekStart}
        plan={plan}
        logs={logs}
        weekStart={weekStart}
        onSave={(next) => {
          writeShopping(userId, next);
          setAsking(false);
        }}
      />
    );
  }

  return (
    <View className="gap-5">
      <View className="gap-0.5">
        <Headline>{first ? strings.diet.firstPurchase : strings.diet.weekList}</Headline>
        <Caption>
          {first
            ? first.covers.charAt(0).toUpperCase() + first.covers.slice(1)
            : fill(
                strings.diet.weekCovers,
                shortDate(addDays(weekStart, 1)),
                shortDate(addDays(weekStart, 7)),
              )}
        </Caption>
      </View>

      {rows.length > 0 ? (
        <View className="rounded-lg bg-surface px-4">
          {rows.map((row, index) => (
            <Row
              key={`${weekStart}:${row.item.id}`}
              row={row}
              first={index === 0}
              onChange={change}
            />
          ))}
        </View>
      ) : (
        <Muted>{strings.diet.nothingToBuy}</Muted>
      )}

      <View className="gap-3 rounded-lg bg-surface p-4">
        {[
          { label: strings.diet.estimated, value: totals.estimate },
          { label: strings.diet.paidSoFar, value: totals.paid },
        ].map((total) => (
          <View key={total.label} className="flex-row justify-between">
            <Body>{total.label}</Body>
            <Body className="font-semibold" style={TABULAR}>
              {reais(total.value)}
            </Body>
          </View>
        ))}
      </View>

      {first ? null : (
        <Pressable
          accessibilityRole="button"
          onPress={() => setAsking(true)}
          className="min-h-11 justify-center self-start active:opacity-60"
        >
          <Label>{strings.diet.leftoverChange}</Label>
        </Pressable>
      )}
    </View>
  );
}
