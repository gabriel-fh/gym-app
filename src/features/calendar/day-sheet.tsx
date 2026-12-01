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
import { Body, Caption, Headline, Label } from '@/components/ui/typography';
import { WorkoutBadge } from '@/components/ui/workout-badge';
import { formatMinutes } from '@/lib/duration';
import { fromLocalDate, localDateToday, type LocalDate } from '@/lib/local-date';
import { strings } from '@/strings';
import { useThemeColors } from '@/theme';
import { radius, typeScale } from '@/theme/tokens';

import { HabitRow } from './habit-row';
import { parseWeight } from './weight';
import type { QueueDay } from '@/features/today/queue-view';

import type { Day } from './use-day';

type Props = {
  date: LocalDate | null;
  day: Day | undefined;
  /** The day as the queue sees it; null until the plan is on the phone. */
  queue: QueueDay | null;
  onMarkDone: () => void;
  onUndoSkip: () => void;
  onHabit: (habitId: string, count: number, shown: number | null) => void;
  onWeight: (weightKg: number | null, shown: number | null) => void;
  onAssessment: (kind: 'initial' | 'final') => void;
  onDismiss: () => void;
};

/** "terça, 01/12". */
function shortDay(date: LocalDate): string {
  return format(fromLocalDate(date), "EEEE', 'dd/MM", { locale: ptBR });
}

function title(date: LocalDate): string {
  const written = format(fromLocalDate(date), "EEEE, d 'de' MMMM", { locale: ptBR });
  return written.charAt(0).toUpperCase() + written.slice(1);
}

/**
 * The habits of the phase on this day. The counts are held here and written as they
 * change, so a pip fills under the thumb instead of waiting for the server to agree.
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
    <View className="gap-3">
      <Label>{strings.calendar.habits}</Label>

      <View className="gap-1 rounded-md bg-surface-muted px-4 py-1">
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
  const [text, setText] = useState(weightKg === null ? '' : String(weightKg));
  const [invalid, setInvalid] = useState(false);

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
    <View className="gap-3">
      <Label>{strings.calendar.body}</Label>

      <View className="flex-row items-center gap-3 rounded-md bg-surface-muted px-4 py-2">
        <Body className="flex-1">{strings.calendar.weight}</Body>

        <BottomSheetTextInput
          value={text}
          onChangeText={type}
          onEndEditing={() => commit()}
          keyboardType="decimal-pad"
          accessibilityLabel={strings.calendar.weight}
          style={{
            width: 76,
            height: 44,
            borderRadius: radius.sm,
            backgroundColor: colors.background,
            color: colors.text,
            textAlign: 'center',
            fontSize: typeScale.body.size,
          }}
        />

        <View style={{ width: 24 }}>
          <Caption>{strings.calendar.weightUnit}</Caption>
        </View>
      </View>

      {invalid ? <Caption className="text-danger">{strings.calendar.weightInvalid}</Caption> : null}
    </View>
  );
}

/**
 * One day of the month, opened from its cell: what the phase asked of it, what came of
 * it, and the one action a past day still accepts. A workout that happened and was
 * never logged is still a workout that happened.
 */
export const DaySheet = forwardRef<BottomSheetModal, Props>(function DaySheet(
  { date, day, queue, onMarkDone, onUndoSkip, onHabit, onWeight, onAssessment, onDismiss },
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
  const owed = day?.kind === 'workout' && day.workout !== null;
  const own = queue?.own ?? null;
  // Done later counts as done: marking the day too would log the same workout twice.
  const canMark = past && owed && !day?.session && own?.state !== 'doneLater';
  // Ahead, an untrained workout day shows what the queue offers it, which may be a carried
  // workout, or nothing when the queue has run out before it.
  const queued = !past && day?.kind === 'workout' && !day.session && queue?.programId != null;
  const offer = queued ? (queue?.offer ?? null) : null;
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
  const carriedFrom = offer && date && offer.occurrenceDate < date ? offer.occurrenceDate : null;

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
        <View className="gap-5 px-5 pb-10 pt-2">
          <Headline>{date ? title(date) : ''}</Headline>

          {shownWorkout ? (
            <View className="flex-row items-center gap-4">
              <WorkoutBadge code={shownWorkout.code} size={44} today={day?.session != null} />

              <View className="min-w-0 flex-1 gap-0.5">
                <Body numberOfLines={2} className="font-medium">
                  {shownWorkout.name}
                </Body>
                <Caption style={{ fontVariant: ['tabular-nums'] }}>
                  {strings.calendar.dayPlanned
                    .replace('%s', String(shownWorkout.exercises))
                    .replace('%s', formatMinutes(shownWorkout.estimatedMinutes ?? 0))}
                </Caption>
                {carriedFrom ? (
                  <Caption>{strings.calendar.carried.replace('%s', shortDay(carriedFrom))}</Caption>
                ) : null}
              </View>
            </View>
          ) : queued ? (
            <Caption>{strings.calendar.noneQueued}</Caption>
          ) : day?.kind ? (
            <Body>{day.title ?? strings.calendar.dayRest}</Body>
          ) : (
            <Caption>{strings.calendar.dayNothing}</Caption>
          )}

          {day?.session ? (
            <View className="gap-1.5 rounded-md bg-surface-muted p-4">
              <Label>
                {day.session.status === 'completed'
                  ? strings.calendar.dayDone
                  : strings.calendar.dayPartial}
              </Label>
              <Caption style={{ fontVariant: ['tabular-nums'] }}>
                {strings.calendar.dayResult
                  .replace('%s', String(day.session.setsDone))
                  .replace('%s', formatMinutes(day.session.minutes ?? 0))}
              </Caption>
              {day.session.notes ? <Body>{day.session.notes}</Body> : null}
            </View>
          ) : null}

          {!day?.session && own?.state === 'skipped' ? (
            <View className="gap-3 rounded-md bg-surface-muted p-4">
              <View className="gap-1">
                <Label>{strings.calendar.skipped}</Label>
                <Caption>{strings.calendar.skippedHint}</Caption>
              </View>
              <Button
                label={strings.calendar.undoSkip}
                icon="undo-variant"
                variant="secondary"
                size="md"
                onPress={onUndoSkip}
              />
            </View>
          ) : !day?.session && own?.state === 'waiting' ? (
            <Caption>
              {own.on
                ? strings.calendar.waiting.replace('%s', shortDay(own.on))
                : strings.calendar.waitingLate}
            </Caption>
          ) : !day?.session && own?.state === 'doneLater' ? (
            <Caption>{strings.calendar.doneLater.replace('%s', shortDay(own.on))}</Caption>
          ) : null}

          {day?.assessmentKind ? (
            <Pressable
              accessibilityRole="button"
              onPress={() => onAssessment(day.assessmentKind as 'initial' | 'final')}
              className="flex-row items-center gap-3 rounded-md bg-surface-muted px-4 py-3.5 active:opacity-70"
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

          {canMark ? (
            <View className="gap-2">
              <Button label={strings.calendar.markDone} icon="check" onPress={onMarkDone} />
              <Caption className="text-center">{strings.calendar.markHint}</Caption>
            </View>
          ) : null}
        </View>
      </BottomSheetScrollView>
    </Sheet>
  );
});
