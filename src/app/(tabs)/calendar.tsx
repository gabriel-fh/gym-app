import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import type { BottomSheetModal } from '@gorhom/bottom-sheet';
import { useQueryClient } from '@tanstack/react-query';
import { router } from 'expo-router';
import { format } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import { useReducer, useRef, useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import { Screen } from '@/components/ui/screen';
import { Headline } from '@/components/ui/typography';
import { useSession } from '@/features/auth/session-provider';
import { DaySheet } from '@/features/calendar/day-sheet';
import { MonthGrid } from '@/features/calendar/month-grid';
import { logPastWorkout, queueHabit, queueWeight } from '@/features/calendar/persist';
import { useDay } from '@/features/calendar/use-day';
import { emptyMonth, useMonth } from '@/features/calendar/use-month';
import { unskipWorkout } from '@/features/phase/skip';
import { offeredCodes, queueDay } from '@/features/today/queue-view';
import { livePlan, usePlan } from '@/features/today/use-today';
import { useLocalDate } from '@/lib/use-local-date';
import {
  addMonths,
  fromLocalDate,
  localDateToday,
  startOfMonth,
  type LocalDate,
} from '@/lib/local-date';
import { strings } from '@/strings';
import { useThemeColors } from '@/theme';
import { typeScale } from '@/theme/tokens';

export default function CalendarScreen() {
  const { session } = useSession();
  const colors = useThemeColors();
  const [anchor, setAnchor] = useState(() => startOfMonth(localDateToday()));

  const month = useMonth(session?.user.id, anchor);
  const plan = usePlan(session?.user.id);
  // A skip taken back waits in the phone's queue, which the plan is read with.
  const [, refresh] = useReducer((count: number) => count + 1, 0);
  const today = useLocalDate();
  const live = plan.data ? livePlan(plan.data) : null;

  // Ahead, a workout day shows what the queue offers it, which a missed workout moves.
  const offered = live ? offeredCodes(live, today) : null;
  const base = month.data ?? emptyMonth(anchor);
  const shown = offered
    ? {
        ...base,
        days: base.days.map((cell) =>
          cell.date >= today && cell.outcome === 'planned' && offered.covers(cell.date)
            ? { ...cell, code: offered.codes.get(cell.date) ?? null }
            : cell,
        ),
      }
    : base;

  const [picked, setPicked] = useState<LocalDate | null>(null);
  const day = useDay(session?.user.id, picked);
  const queued = live && picked ? queueDay(live, picked, today) : null;
  const sheet = useRef<BottomSheetModal | null>(null);
  const queries = useQueryClient();

  const markDone = () => {
    if (!session || !picked) {
      return;
    }

    logPastWorkout({
      userId: session.user.id,
      programId: day.data?.programId ?? null,
      programWorkoutId: day.data?.workout?.id ?? null,
      date: picked,
      // The workout the plan put on that day is the one it stands for in the queue.
      occurrenceDate: day.data?.kind === 'workout' && day.data.workout ? picked : null,
    });

    void queries.invalidateQueries({ queryKey: ['month'] });
    void queries.invalidateQueries({ queryKey: ['day'] });
    sheet.current?.dismiss();
  };
  const title = format(fromLocalDate(anchor), "MMMM 'de' yyyy", { locale: ptBR });

  const step = (months: number) => setAnchor((current) => addMonths(current, months));

  return (
    <Screen title={strings.tabs.calendar}>
      <View className="gap-4">
        <View className="flex-row items-center justify-between gap-3">
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={strings.calendar.previous}
            onPress={() => step(-1)}
            className="-ml-2 h-11 w-11 items-center justify-center rounded-md active:opacity-60"
          >
            <MaterialCommunityIcons name="chevron-left" size={26} color={colors.text} />
          </Pressable>

          <View className="flex-1 items-center gap-0.5">
            <Headline numberOfLines={1}>{title.charAt(0).toUpperCase() + title.slice(1)}</Headline>
            {shown.planned > 0 ? (
              <Text
                style={{ fontSize: typeScale.caption.size, fontVariant: ['tabular-nums'] }}
                className="font-sans text-text-muted"
              >
                {strings.calendar.monthCount
                  .replace('%s', String(shown.done))
                  .replace('%s', String(shown.planned))}
              </Text>
            ) : null}
          </View>

          <Pressable
            accessibilityRole="button"
            accessibilityLabel={strings.calendar.next}
            onPress={() => step(1)}
            className="-mr-2 h-11 w-11 items-center justify-center rounded-md active:opacity-60"
          >
            <MaterialCommunityIcons name="chevron-right" size={26} color={colors.text} />
          </Pressable>
        </View>

        {/*
          A month with no phase still prints its month. The grid is the calendar, not a
          view of the phase: hiding it behind an empty state leaves the dates nowhere.
        */}
        <MonthGrid
          days={shown.days}
          onPick={(day) => {
            setPicked(day.date);
            sheet.current?.present();
          }}
        />
      </View>

      <DaySheet
        ref={sheet}
        date={picked}
        day={day.data}
        queue={queued}
        onMarkDone={markDone}
        onUndoSkip={() => {
          if (session && picked && queued?.programId) {
            unskipWorkout({ userId: session.user.id, programId: queued.programId, date: picked });
            refresh();
          }
        }}
        onAssessment={(kind) => {
          // Push first: dismissing the modal in the same tick swallows the navigation.
          router.push({
            pathname: '/assessment/[kind]',
            params: { kind, program: day.data?.programId ?? '' },
          });
          sheet.current?.dismiss();
        }}
        onWeight={(weightKg, shown) => {
          if (session && picked) {
            queueWeight({ userId: session.user.id, date: picked, weightKg, shown });
          }
        }}
        onHabit={(habitId, count, shown) => {
          if (session && picked) {
            queueHabit({ userId: session.user.id, habitId, date: picked, count, shown });
          }
        }}
        onDismiss={() => setPicked(null)}
      />
    </Screen>
  );
}
