import {
  BottomSheetBackdrop,
  BottomSheetModal,
  BottomSheetTextInput,
  BottomSheetScrollView,
  type BottomSheetBackdropProps,
} from '@gorhom/bottom-sheet';
import { format } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { forwardRef, useCallback, useEffect, useRef, useState } from 'react';
import { Keyboard, Pressable, View } from 'react-native';

import { Sheet } from '@/components/ui/sheet';
import { Button } from '@/components/ui/button';
import { TextAction } from '@/components/ui/text-action';
import { Body, Caption, Headline, Muted } from '@/components/ui/typography';
import { WorkoutBadge } from '@/components/ui/workout-badge';
import { writeDecimal } from '@/lib/decimal';
import { formatMinutes } from '@/lib/duration';
import { fromLocalDate, localDateToday, type LocalDate } from '@/lib/local-date';
import { strings } from '@/strings';
import { useThemeColors } from '@/theme';
import { fontFamily, radius, typeScale } from '@/theme/tokens';

import { DaySkeleton } from './day-skeleton';
import { HabitRow } from './habit-row';
import { parseWeight } from './weight';
import type { QueueDay } from '@/features/today/queue-view';

import type { Day } from './use-day';

type Props = {
  date: LocalDate | null;
  day: Day | undefined;
  /** The day is still being read, and nothing of it is known yet. */
  waiting: boolean;
  /** The month already says the day was trained, before the day itself has loaded. */
  trained: boolean;
  onRetry: () => void;
  /** The day as the queue sees it; null until the plan is on the phone. */
  queue: QueueDay | null;
  onMarkDone: () => void;
  onUndoSkip: () => void;
  onHabit: (habitId: string, count: number, shown: number | null) => void;
  onWeight: (weightKg: number | null, shown: number | null) => void;
  onAssessment: (kind: 'initial' | 'final') => void;
  onDismiss: () => void;
};

function title(date: LocalDate): string {
  const written = format(fromLocalDate(date), "EEEE, d 'de' MMMM", { locale: ptBR });
  return written.charAt(0).toUpperCase() + written.slice(1);
}

/**
 * The habits of the phase on this day. The counts are held here and written as they
 * change, so a block fills under the thumb instead of waiting for the server to agree.
 */
function Habits({
  habits,
  onHabit,
}: {
  habits: Day['habits'];
  onHabit: (habitId: string, count: number, shown: number | null) => void;
}) {
  const [counts, setCounts] = useState<Record<string, number>>(() =>
    Object.fromEntries(habits.map((habit) => [habit.id, habit.count])),
  );
  // The version of each count held here, taken with it: a read that lands later changes
  // neither, so an edit never claims a version whose value it did not see.
  const [versions] = useState<Record<string, number | null>>(() =>
    Object.fromEntries(habits.map((habit) => [habit.id, habit.version])),
  );

  return (
    <View className="gap-4">
      {habits.map((habit) => (
        <HabitRow
          key={habit.id}
          habit={habit}
          count={counts[habit.id] ?? habit.count}
          onChange={(count) => {
            setCounts((current) => ({ ...current, [habit.id]: count }));
            onHabit(habit.id, count, habit.id in versions ? versions[habit.id] : habit.version);
          }}
        />
      ))}
    </View>
  );
}

/**
 * What the scale said, on the date it said it. It lives in the day and not in the
 * profile because a weight is a reading with a date on it, and the profile only ever
 * shows the last one.
 */
function Weight({
  weightKg,
  version,
  onWeight,
}: {
  weightKg: number | null;
  version: number | null;
  onWeight: (weightKg: number | null, shown: number | null) => void;
}) {
  const colors = useThemeColors();
  const [text, setText] = useState(weightKg === null ? '' : writeDecimal(weightKg));
  const [invalid, setInvalid] = useState(false);
  const [focused, setFocused] = useState(false);
  const input = useRef<{ focus: () => void } | null>(null);

  const type = (typed: string) => {
    setText(typed.replace(/[^0-9.,]/g, ''));
    setInvalid(false);
  };

  const saved = useRef(weightKg);
  // Taken with the value the field opened on, for the same reason as the habits.
  const shown = useRef(version);
  const latest = useRef({ text, onWeight });

  useEffect(() => {
    latest.current = { text, onWeight };
  });

  // Only a confirmed field is a weighing. Saving each keystroke queued "7" on the way to
  // "78", which the database refuses.
  const commit = useCallback((closing = false) => {
    const parsed = parseWeight(latest.current.text);

    if (parsed.kind === 'invalid') {
      if (!closing) {
        setInvalid(true);
      }
      return;
    }

    const kg = parsed.kind === 'valid' ? parsed.kg : null;

    if (kg !== saved.current) {
      saved.current = kg;
      latest.current.onWeight(kg, shown.current);
    }
  }, []);

  // On Android hiding the keyboard leaves the field focused, so the end of editing never
  // comes; and closing the sheet unmounts it. Both count as confirming what was typed.
  useEffect(() => {
    const hidden = Keyboard.addListener('keyboardDidHide', () => commit());

    return () => {
      hidden.remove();
      commit(true);
    };
  }, [commit]);

  return (
    <View className="gap-1">
      {/* The whole line opens the keyboard; a screen reader goes straight to the field. */}
      <Pressable
        accessible={false}
        onPress={() => input.current?.focus()}
        className="min-h-12 flex-row items-center gap-3"
      >
        <Body className="flex-1">{strings.calendar.weight}</Body>

        <View
          className={`h-12 w-28 flex-row items-center gap-1.5 rounded-md border-2 bg-surface-muted pr-3 ${
            invalid ? 'border-danger' : focused ? 'border-text' : 'border-transparent'
          }`}
        >
          <BottomSheetTextInput
            ref={(field) => {
              // Typed as the component's class, though what arrives is the native field.
              input.current = field as unknown as { focus: () => void } | null;
            }}
            value={text}
            onChangeText={type}
            onFocus={() => setFocused(true)}
            onBlur={() => setFocused(false)}
            onEndEditing={() => commit()}
            keyboardType="decimal-pad"
            accessibilityLabel={`${strings.calendar.weight}, ${strings.calendar.weightUnit}`}
            style={{
              flex: 1,
              minWidth: 0,
              height: '100%',
              paddingVertical: 0,
              paddingHorizontal: 0,
              color: colors.text,
              textAlign: 'right',
              fontFamily: fontFamily.semibold,
              fontSize: typeScale.body.size,
              fontVariant: ['tabular-nums'],
            }}
          />
          <Muted>{strings.calendar.weightUnit}</Muted>
        </View>
      </Pressable>

      {invalid ? (
        <Caption accessibilityLiveRegion="polite" className="text-right text-danger">
          {strings.calendar.weightInvalid}
        </Caption>
      ) : null}
    </View>
  );
}

/**
 * One day of the month, opened from its cell: what the phase asked of it, what came of
 * it, and the one action a past day still accepts. A workout that happened and was
 * never logged is still a workout that happened.
 */
export const DaySheet = forwardRef<BottomSheetModal, Props>(function DaySheet(
  {
    date,
    day,
    waiting,
    trained,
    onRetry,
    queue,
    onMarkDone,
    onUndoSkip,
    onHabit,
    onWeight,
    onAssessment,
    onDismiss,
  },
  ref,
) {
  const colors = useThemeColors();

  const backdrop = useCallback(
    (props: BottomSheetBackdropProps) => (
      <BottomSheetBackdrop
        {...props}
        appearsOnIndex={0}
        disappearsOnIndex={-1}
        opacity={0.4}
        pressBehavior="close"
      />
    ),
    [],
  );

  const past = date !== null && date < localDateToday();
  // This morning's weighing belongs to today, so the field opens on today as well.
  const weighable = date !== null && date <= localDateToday();
  const own = queue?.own ?? null;
  const canMark = past && (day ? !day.session : !trained);
  const failed = !day && !waiting;
  // Ahead, a day with no workout marked shows what the rhythm asks of it, and nothing when
  // the day is a day off.
  const queued = !past && day?.kind === 'workout' && !day.session && queue?.programId != null;
  // An ordinary day has nothing written for it, and the letter on the grid is the rhythm's.
  const ordinary = !past && day?.kind === null && !day.session && own === null;
  const offer = queued || ordinary ? (queue?.offer ?? null) : null;
  const shownWorkout = offer
    ? {
        code: offer.code,
        name: offer.name,
        exercises: offer.exercises,
        estimatedMinutes: offer.estimatedMinutes,
      }
    : queued
      ? null
      : (day?.workout ?? null);

  // One line saying what the day was, when no block under it already does.
  const status = queued
    ? strings.calendar.noneQueued
    : day?.kind
      ? (day.title ?? strings.calendar.dayRest)
      : day?.session || own?.state === 'skipped'
        ? null
        : own?.state === 'rested'
          ? strings.calendar.rested
          : strings.calendar.dayNothing;
  const line = failed ? strings.calendar.dayFailed : waiting || shownWorkout ? null : status;

  return (
    <Sheet
      ref={ref}
      onDismiss={onDismiss}
      enablePanDownToClose
      backdropComponent={backdrop}
      backgroundStyle={{ backgroundColor: colors.surface, borderRadius: radius.lg }}
      handleIndicatorStyle={{ backgroundColor: colors.border }}
    >
      <BottomSheetScrollView keyboardShouldPersistTaps="handled">
        <View className="gap-4 px-5 pb-10 pt-1">
          <View>
            <Headline accessibilityRole="header">{date ? title(date) : ''}</Headline>
            {line ? <Muted>{line}</Muted> : null}
          </View>

          {/* Its first bone stands for the line under the date, so it starts right there. */}
          {waiting ? (
            <View className="-mt-4">
              <DaySkeleton weighable={weighable} markable={past && !trained} />
            </View>
          ) : failed ? (
            <View className="items-start">
              <TextAction label={strings.common.tryAgain} onPress={onRetry} />
            </View>
          ) : shownWorkout ? (
            <View className="flex-row items-center gap-3.5">
              <WorkoutBadge code={shownWorkout.code} size={48} today={day?.session != null} />

              <View className="min-w-0 flex-1 gap-0.5">
                <Body className="font-semibold">{shownWorkout.name}</Body>
                <Caption style={{ fontVariant: ['tabular-nums'] }}>
                  {strings.calendar.dayPlanned
                    .replace('%s', String(shownWorkout.exercises))
                    .replace('%s', formatMinutes(shownWorkout.estimatedMinutes ?? 0))}
                </Caption>
              </View>
            </View>
          ) : null}

          {day?.session ? (
            <View className="gap-0.5">
              <Body className="font-semibold">
                {day.session.status === 'completed'
                  ? strings.calendar.dayDone
                  : strings.calendar.dayPartial}
              </Body>
              <Caption style={{ fontVariant: ['tabular-nums'] }}>
                {strings.calendar.dayResult
                  .replace('%s', String(day.session.setsDone))
                  .replace('%s', formatMinutes(day.session.minutes ?? 0))}
              </Caption>
              {day.session.notes ? <Body className="pt-1.5">{day.session.notes}</Body> : null}
            </View>
          ) : null}

          {!waiting && !day?.session && own?.state === 'skipped' ? (
            <View className="flex-row items-center gap-4">
              <View className="min-w-0 flex-1 gap-0.5">
                <Body className="font-semibold">{strings.calendar.skipped}</Body>
                <Caption>{strings.calendar.skippedHint}</Caption>
              </View>
              <Button
                label={strings.calendar.undoSkip}
                variant="secondary"
                size="md"
                fullWidth={false}
                onPress={onUndoSkip}
              />
            </View>
          ) : null}

          {day?.assessmentKind ? (
            <Pressable
              accessibilityRole="button"
              onPress={() => onAssessment(day.assessmentKind as 'initial' | 'final')}
              className="min-h-12 flex-row items-center gap-3 active:opacity-70"
            >
              <MaterialCommunityIcons
                name="clipboard-text-outline"
                size={20}
                color={colors.textMuted}
              />
              <Body className="flex-1 font-medium">
                {day.assessmentKind === 'final'
                  ? strings.assessment.final
                  : strings.assessment.initial}
              </Body>
              <MaterialCommunityIcons name="chevron-right" size={22} color={colors.textMuted} />
            </Pressable>
          ) : null}

          {day && weighable ? (
            <Weight
              key={`weight-${date ?? 'none'}`}
              weightKg={day.weightKg}
              version={day.weightVersion}
              onWeight={onWeight}
            />
          ) : null}

          {day && day.habits.length > 0 ? (
            <Habits key={`habits-${date ?? 'none'}`} habits={day.habits} onHabit={onHabit} />
          ) : null}

          {canMark && !waiting ? (
            <View className="mt-1.5 flex-row items-center gap-4">
              <Caption className="min-w-0 flex-1">{strings.calendar.markHint}</Caption>
              <Button
                label={strings.calendar.markDone}
                size="md"
                fullWidth={false}
                onPress={onMarkDone}
              />
            </View>
          ) : null}
        </View>
      </BottomSheetScrollView>
    </Sheet>
  );
});
