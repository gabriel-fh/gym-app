import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { useEffect } from 'react';
import { Pressable, Text, useWindowDimensions, View } from 'react-native';
import Animated, {
  cancelAnimation,
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';

import { Body, Caption } from '@/components/ui/typography';
import { dayOfMonth, type LocalDate } from '@/lib/local-date';
import { useReduceMotion } from '@/lib/reduce-motion';
import { strings } from '@/strings';
import { useThemeColors } from '@/theme';
import { typeScale } from '@/theme/tokens';

import type { DayOutcome, MonthDay } from './use-month';

const WEEKDAY_INITIAL = ['D', 'S', 'T', 'Q', 'Q', 'S', 'S'] as const;

const CIRCLE = 40;
/** The letter under the circle, at the system's own text size. */
const MARK = 22;
const ROW_GAP = 16;

/** Two digits past this no longer fit the circle, whatever size the system asks for. */
const NUMBER_MAX_SCALE = 1.5;

/**
 * How full the circle is says what the day was, so the month is read by how much of it is
 * painted and none of it rests on colour. A workout that was owed and never came has no
 * circle and keeps its number strong; a rest day recedes.
 */
const CELL: Record<DayOutcome, string> = {
  done: 'bg-text',
  partial: 'bg-text',
  missed: '',
  planned: 'bg-surface-muted',
  rest: '',
  off: '',
};

const NUMBER: Record<DayOutcome, string> = {
  done: 'font-bold text-background',
  partial: 'font-bold text-background',
  missed: 'font-medium text-text',
  planned: 'font-medium text-text',
  rest: 'font-sans text-text-muted',
  off: 'font-sans text-text-muted',
};

const SPOKEN: Record<DayOutcome, string | null> = {
  done: strings.today.dayDone,
  partial: strings.calendar.cellPartial,
  missed: strings.today.dayMissed,
  planned: null,
  rest: strings.today.dayRest,
  off: null,
};

function trained(day: MonthDay): boolean {
  return day.outcome === 'done' || day.outcome === 'partial';
}

function spoken(day: MonthDay, isToday: boolean, waiting: boolean): string {
  const known = day.inMonth && !waiting;

  return [
    strings.today.dayLabel.replace('%s', String(dayOfMonth(day.date))),
    isToday ? strings.today.dayToday : null,
    known && day.code ? strings.today.dayWorkout.replace('%s', day.code) : null,
    known ? SPOKEN[day.outcome] : null,
  ]
    .filter(Boolean)
    .join(', ');
}

/** What goes under the circle: the letter the day asks for, or a dot for a day off. */
function Mark({ day, isToday }: { day: MonthDay; isToday: boolean }) {
  const colors = useThemeColors();

  // Today keeps its own fill, so the check is what says it is already trained.
  if (isToday && trained(day)) {
    return <MaterialCommunityIcons name="check-bold" size={16} color={colors.text} />;
  }

  if (day.code && day.outcome !== 'off') {
    return (
      <Body
        className={`font-semibold ${day.outcome === 'missed' ? 'text-text-muted' : 'text-text'}`}
      >
        {day.code}
      </Body>
    );
  }

  // A rest day inside the phase is a day with a plan, not a hole in the month.
  return day.outcome === 'rest' ? <View className="h-1 w-1 rounded-full bg-text-muted" /> : null;
}

function Cell({
  day,
  isToday,
  open,
  waiting,
  mark,
  onPick,
}: {
  day: MonthDay;
  isToday: boolean;
  open: boolean;
  waiting: boolean;
  mark: number;
  onPick: (day: MonthDay) => void;
}) {
  // The days either side of the month are only dates, and so is a day still loading.
  const known = day.inMonth && !waiting;
  const filled = isToday || (known && CELL[day.outcome] !== '');

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={spoken(day, isToday, waiting)}
      accessibilityState={{ selected: open, busy: day.inMonth && waiting }}
      onPress={() => onPick(day)}
      style={{ height: CIRCLE + mark + ROW_GAP }}
      className="flex-1 items-center active:opacity-60"
    >
      <View
        style={{ width: CIRCLE, height: CIRCLE }}
        className={`items-center justify-center rounded-full ${
          isToday ? 'bg-accent-fill' : known ? CELL[day.outcome] : ''
        }`}
      >
        <Text
          maxFontSizeMultiplier={NUMBER_MAX_SCALE}
          style={{ fontSize: typeScale.body.size, fontVariant: ['tabular-nums'] }}
          className={
            isToday
              ? 'font-bold text-on-accent'
              : !day.inMonth
                ? 'font-sans text-text-muted/50'
                : known
                  ? NUMBER[day.outcome]
                  : NUMBER.off
          }
        >
          {dayOfMonth(day.date)}
        </Text>

        {/* A bite out of the circle: the day was started and closed early. */}
        {known && day.outcome === 'partial' ? (
          <View className="absolute -right-0.5 -top-0.5 h-3.5 w-3.5 rounded-full bg-background" />
        ) : null}

        {/* Outside a painted circle, where a ring drawn on its edge would not be seen. */}
        {open ? (
          <View
            pointerEvents="none"
            className={`absolute rounded-full border-2 border-text ${filled ? '-inset-1' : 'inset-0'}`}
          />
        ) : null}
      </View>

      <View style={{ height: mark }} className="items-center justify-center">
        {known ? <Mark day={day} isToday={isToday} /> : null}
      </View>
    </Pressable>
  );
}

/**
 * The circles still to be known, under the dates that already are. One layer breathes for
 * the whole month: a sheen in each of thirty cells would be thirty animations.
 */
function Bones({ weeks, isBone, mark }: { weeks: MonthDay[][]; isBone: IsBone; mark: number }) {
  const still = useReduceMotion();
  const breath = useSharedValue(1);

  useEffect(() => {
    breath.set(1);

    if (still) {
      return;
    }

    breath.set(
      withRepeat(withTiming(0.4, { duration: 700, easing: Easing.inOut(Easing.ease) }), -1, true),
    );
    return () => cancelAnimation(breath);
  }, [still, breath]);

  const breathing = useAnimatedStyle(() => ({ opacity: breath.get() }));

  return (
    <Animated.View pointerEvents="none" style={breathing} className="absolute inset-0">
      {weeks.map((week) => (
        <View key={week[0]?.date} style={{ height: CIRCLE + mark + ROW_GAP }} className="flex-row">
          {week.map((day) => (
            <View key={day.date} className="flex-1 items-center">
              {isBone(day) ? (
                <View
                  style={{ width: CIRCLE, height: CIRCLE }}
                  className="rounded-full bg-surface"
                />
              ) : null}
            </View>
          ))}
        </View>
      ))}
    </Animated.View>
  );
}

type IsBone = (day: MonthDay) => boolean;

type Props = {
  days: readonly MonthDay[];
  today: LocalDate;
  /** The day whose sheet is open. */
  open: LocalDate | null;
  /** What came of the date is still being read. */
  isWaiting: (date: LocalDate) => boolean;
  onPick: (day: MonthDay) => void;
};

/**
 * The month as it is read: six rows that never change height, the day of the month in
 * every cell and, under it, the letter of the workout that day owes. The dates need no
 * answer from the server, so they are there from the first frame and only the state of
 * each day waits. Ember is today and nothing else.
 */
export function MonthGrid({ days, today, open, isWaiting, onPick }: Props) {
  const { fontScale } = useWindowDimensions();
  const mark = Math.ceil(MARK * Math.max(1, fontScale));
  const weeks = Array.from({ length: 6 }, (_, index) => days.slice(index * 7, index * 7 + 7));

  const isBone: IsBone = (day) => day.inMonth && day.date !== today && isWaiting(day.date);
  const loading = days.some(isBone);

  return (
    <View className="-mx-1.5 gap-2">
      <View className="flex-row">
        {WEEKDAY_INITIAL.map((initial, index) => (
          <View key={`${initial}${index}`} className="flex-1 items-center">
            <Caption>{initial}</Caption>
          </View>
        ))}
      </View>

      <View>
        {loading ? <Bones weeks={weeks} isBone={isBone} mark={mark} /> : null}

        {weeks.map((week) => (
          <View key={week[0]?.date} className="flex-row">
            {week.map((day) => (
              <Cell
                key={day.date}
                day={day}
                isToday={day.date === today}
                open={day.date === open}
                waiting={isWaiting(day.date)}
                mark={mark}
                onPick={onPick}
              />
            ))}
          </View>
        ))}
      </View>
    </View>
  );
}
