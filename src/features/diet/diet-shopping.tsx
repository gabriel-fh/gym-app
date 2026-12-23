import { memo, useCallback, useEffect, useRef, useState } from 'react';
import { Keyboard, PixelRatio, Pressable, TextInput, View } from 'react-native';
import Animated, { LayoutAnimationConfig } from 'react-native-reanimated';

import { Button } from '@/components/ui/button';
import { TextAction } from '@/components/ui/text-action';
import { Body, Caption, Headline, Muted } from '@/components/ui/typography';
import { haptics } from '@/lib/haptics';
import { addDays, type LocalDate } from '@/lib/local-date';
import { strings } from '@/strings';
import { useThemeColors } from '@/theme';
import { fontFamily, radius, typeScale } from '@/theme/tokens';

import { CheckBox } from './check-box';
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
import { APPEAR, MOVE } from './motion';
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

const PRICE_WIDTH = 88;

function plainPrice(value: number | null): string {
  return value === null ? '' : value.toFixed(2).replace('.', ',');
}

function PriceField({
  label,
  value,
  onCard,
  onChange,
  onTyping,
}: {
  label: string;
  value: number | null;
  onCard: boolean;
  onChange: (value: number | null) => void;
  onTyping: (typing: boolean) => void;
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
      value={text ?? (value === null ? '' : reais(value))}
      onChangeText={change}
      onFocus={() => {
        setText(plainPrice(value));
        onTyping(true);
      }}
      onBlur={() => {
        setText(null);
        onTyping(false);
      }}
      placeholder={strings.diet.paid}
      placeholderTextColor={colors.textMuted}
      keyboardType="decimal-pad"
      maxLength={12}
      style={{
        // A field does not grow with what is in it, so it grows with the system's letters.
        width: PRICE_WIDTH * Math.max(1, PixelRatio.getFontScale()),
        minHeight: 44,
        paddingHorizontal: 10,
        paddingVertical: 0,
        borderRadius: radius.sm,
        backgroundColor: onCard ? colors.background : colors.surface,
        color: colors.text,
        fontFamily: fontFamily.regular,
        fontSize: typeScale.body.size,
        letterSpacing: typeScale.body.tracking,
        textAlign: 'right',
        fontVariant: ['tabular-nums'],
      }}
    />
  );
}

type RowProps = {
  row: ShoppingRow;
  /** Under "Comprado", loose on the page. It follows the mark a moment later. */
  below: boolean;
  first: boolean;
  last: boolean;
  onToggle: (itemId: string, checked: boolean) => void;
  onPaid: (itemId: string, paid: number | null) => void;
  onTyping: (itemId: string, typing: boolean) => void;
};

/** The rows are built again at every mark; only the one that says something new is drawn. */
function sameRow(a: RowProps, b: RowProps): boolean {
  return (
    a.below === b.below &&
    a.first === b.first &&
    a.last === b.last &&
    a.onToggle === b.onToggle &&
    a.onPaid === b.onPaid &&
    a.onTyping === b.onTyping &&
    a.row.item === b.row.item &&
    a.row.checked === b.row.checked &&
    a.row.paid === b.row.paid &&
    a.row.quantity === b.row.quantity &&
    a.row.estimate === b.row.estimate
  );
}

const Row = memo(function Row({ row, below, first, last, onToggle, onPaid, onTyping }: RowProps) {
  const { id, name } = row.item;
  const toggle = () => onToggle(id, !row.checked);

  return (
    <Animated.View
      layout={MOVE}
      className={
        below ? '' : `bg-surface ${first ? 'rounded-t-lg' : ''} ${last ? 'rounded-b-lg' : ''}`
      }
    >
      {below || first ? null : <View className="mx-4 h-px bg-border" />}
      <Pressable
        accessible={false}
        focusable={false}
        onPress={toggle}
        className={`flex-row items-center pl-4 active:opacity-70 ${
          below ? 'min-h-[60px]' : 'min-h-16'
        }`}
      >
        <View accessible className="flex-1 py-2 pr-3">
          {below ? (
            <>
              <Muted>{name}</Muted>
              <Caption style={TABULAR}>
                {fill(strings.diet.boughtLine, row.quantity, reais(row.estimate))}
              </Caption>
            </>
          ) : (
            <>
              <Headline>{name}</Headline>
              <Muted style={TABULAR}>{`${row.quantity}, ${reais(row.estimate)}`}</Muted>
            </>
          )}
        </View>
        <PriceField
          label={fill(strings.diet.paidFor, name)}
          value={row.paid}
          onCard={!below}
          onChange={(paid) => onPaid(id, paid)}
          onTyping={(typing) => onTyping(id, typing)}
        />
        <CheckBox checked={row.checked} label={fill(strings.diet.bought, name)} onPress={toggle} />
      </Pressable>
    </Animated.View>
  );
}, sameRow);

/** How long a marked row stays under the finger before it leaves for the other group. */
const HOLD_MS = 600;
/** A tap this soon after the rows moved was aimed at where they were. */
const STRAY_MS = 300;

/**
 * Which rows stand under "Comprado". It follows the marks once the hand has been still for
 * a moment, so a second quick tap finds the same row, and never while a price is being
 * typed: moving the field would close the keyboard on it.
 */
function useSettled(rows: readonly ShoppingRow[]) {
  const marks = rows
    .filter((row) => row.checked)
    .map((row) => row.item.id)
    .join('\n');
  const [settled, setSettled] = useState(marks);
  const [typing, setTyping] = useState<string | null>(null);
  const busy = typing !== null;
  const movedAt = useRef(0);

  useEffect(() => {
    if (marks === settled || busy) {
      return;
    }
    const timer = setTimeout(() => {
      movedAt.current = Date.now();
      setSettled(marks);
    }, HOLD_MS);
    return () => clearTimeout(timer);
  }, [marks, settled, busy]);

  // Android's back closes the keyboard and leaves the field focused. Letting it go is what
  // says the price is done.
  useEffect(() => {
    if (!busy) {
      return;
    }
    const hidden = Keyboard.addListener('keyboardDidHide', () => Keyboard.dismiss());
    return () => hidden.remove();
  }, [busy]);

  // The next field can take the focus before the last one says it lost it.
  const onTyping = useCallback((itemId: string, on: boolean) => {
    setTyping((now) => (on ? itemId : now === itemId ? null : now));
  }, []);
  const isStray = useCallback(() => Date.now() - movedAt.current < STRAY_MS, []);

  return { below: new Set(settled.split('\n')), onTyping, isStray };
}

function GroupTitle({ children }: { children: string }) {
  return (
    <Animated.View layout={MOVE} entering={APPEAR} className="pb-2 pt-[22px]">
      <Body accessibilityRole="header" className="font-semibold">
        {children}
      </Body>
    </Animated.View>
  );
}

type RowsProps = {
  rows: readonly ShoppingRow[];
  onChange: (itemId: string, next: Partial<ShoppingLog>) => void;
};

/** What is missing in a card, what is in the bag loose under it. */
function Rows({ rows, onChange }: RowsProps) {
  const { below, onTyping, isStray } = useSettled(rows);

  const onToggle = useCallback(
    (itemId: string, checked: boolean) => {
      if (isStray()) {
        return;
      }
      Keyboard.dismiss();
      haptics.mark(checked);
      onChange(itemId, { checked });
    },
    [isStray, onChange],
  );
  const onPaid = useCallback(
    (itemId: string, paid: number | null) =>
      onChange(itemId, paid === null ? { paid } : { paid, checked: true }),
    [onChange],
  );

  const group = (title: string, own: readonly ShoppingRow[], under: boolean) =>
    own.length === 0
      ? []
      : [
          <GroupTitle key={title}>{title}</GroupTitle>,
          ...own.map((row, index) => (
            <Row
              key={row.item.id}
              row={row}
              below={under}
              first={index === 0}
              last={index === own.length - 1}
              onToggle={onToggle}
              onPaid={onPaid}
              onTyping={onTyping}
            />
          )),
        ];

  return (
    <LayoutAnimationConfig skipEntering>
      <View>
        {/* One list, so a row that changes group slides there instead of being made again. */}
        {[
          ...group(
            strings.diet.toBuy,
            rows.filter((row) => !below.has(row.item.id)),
            false,
          ),
          ...group(
            strings.diet.inTheBag,
            rows.filter((row) => below.has(row.item.id)),
            true,
          ),
        ]}
      </View>
    </LayoutAnimationConfig>
  );
}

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
                      className={`min-h-11 justify-center rounded-sm px-2.5 active:opacity-70 ${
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

      <View className="flex-row justify-end">
        <Button
          label={strings.diet.leftoverSave}
          size="md"
          fullWidth={false}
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
    <View>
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

      <View className="flex-row gap-4 pt-3.5">
        {[
          { label: strings.diet.paidSoFar, value: totals.paid },
          { label: strings.diet.estimated, value: totals.estimate },
        ].map((total) => (
          <View key={total.label} accessible className="flex-1 gap-0.5">
            <Caption>{total.label}</Caption>
            <Headline style={TABULAR}>{reais(total.value)}</Headline>
          </View>
        ))}
      </View>

      {rows.length > 0 ? (
        <Rows key={weekStart} rows={rows} onChange={change} />
      ) : (
        <Muted className="pt-6">{strings.diet.nothingToBuy}</Muted>
      )}

      {first ? null : (
        <View className="flex-row pt-3">
          <TextAction label={strings.diet.leftoverChange} onPress={() => setAsking(true)} />
        </View>
      )}
    </View>
  );
}
