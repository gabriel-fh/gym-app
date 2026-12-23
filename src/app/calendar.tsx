import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import type { BottomSheetModal } from '@gorhom/bottom-sheet';
import { useQueryClient } from '@tanstack/react-query';
import { router } from 'expo-router';
import { format } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import { useReducer, useRef, useState } from 'react';
import { Pressable, View } from 'react-native';

import { Back } from '@/components/ui/back';
import { Screen } from '@/components/ui/screen';
import { TextAction } from '@/components/ui/text-action';
import { Caption, Muted } from '@/components/ui/typography';
import { useSession } from '@/features/auth/session-provider';
import { DaySheet } from '@/features/calendar/day-sheet';
import { MonthGrid } from '@/features/calendar/month-grid';
import { logPastWorkout, queueHabit, queueWeight } from '@/features/calendar/persist';
import { useDay } from '@/features/calendar/use-day';
import { emptyMonth, totals, useMonth } from '@/features/calendar/use-month';
import { unskipWorkout } from '@/features/phase/skip';
import { offeredCodes, queueDay } from '@/features/today/queue-view';
import { usePlan } from '@/features/today/use-today';
import { isWaiting } from '@/lib/is-waiting';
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

export default function CalendarScreen() {
  const { session } = useSession();
  const colors = useThemeColors();
  const [anchor, setAnchor] = useState(() => startOfMonth(localDateToday()));

  const month = useMonth(session?.user.id, anchor);
  const plan = usePlan(session?.user.id);
  // A skip taken back waits in the phone's queue, which the plan is read with.
  const [, refresh] = useReducer((count: number) => count + 1, 0);
  const today = useLocalDate();
  const live = plan.data ?? null;

  // From today on, the day shows what the rhythm asks of it; a day off asks for nothing.
  const offered = live ? offeredCodes(live, today) : null;
  const base = month.data ?? emptyMonth(anchor);
  const shown = offered
    ? (() => {
        const days = base.days.map((cell) => {
          if (cell.date < today || !offered.covers(cell.date) || cell.outcome === 'done') {
            return cell;
          }

          const code = offered.codes.get(cell.date) ?? null;
          return code
            ? { ...cell, code, kind: 'workout' as const, outcome: 'planned' as const }
            : cell;
        });

        return { ...base, days, ...totals(days) };
      })()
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
      // The workout the sequence was on when that day came.
      programWorkoutId: queued?.wouldAsk?.workoutId ?? day.data?.workout?.id ?? null,
      date: picked,
    });

    void queries.invalidateQueries({ queryKey: ['month'] });
    void queries.invalidateQueries({ queryKey: ['day'] });
    sheet.current?.dismiss();
  };
  const title = format(fromLocalDate(anchor), "MMMM 'de' yyyy", { locale: ptBR });

  // The dates are the phone's own; only what came of each one is waited for. From today on
  // that also takes the plan, which says what the rhythm asks for.
  const monthWaiting = isWaiting(month);
  const planWaiting = isWaiting(plan);
  const cellWaiting = (date: LocalDate) => monthWaiting || (planWaiting && date >= today);
  const counted = !monthWaiting && !planWaiting && shown.planned > 0;
  const outcome = shown.days.find((cell) => cell.date === picked)?.outcome;

  const step = (months: number) => setAnchor((current) => addMonths(current, months));

  return (
    <Screen
      title={title.charAt(0).toUpperCase() + title.slice(1)}
      // The line is there with nothing to say too, so the grid never moves between months.
      subtitle={
        counted
          ? strings.calendar.monthCount
              .replace('%s', String(shown.done))
              .replace('%s', String(shown.planned))
          : ' '
      }
      above={
        <View className="flex-row items-center gap-1">
          <Back />
          <Muted>{strings.calendar.title}</Muted>
        </View>
      }
      headerRight={
        <View className="-mx-3 -my-1.5 flex-row">
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={strings.calendar.previous}
            onPress={() => step(-1)}
            className="h-11 w-11 items-center justify-center rounded-md active:opacity-60"
          >
            <MaterialCommunityIcons name="chevron-left" size={26} color={colors.text} />
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={strings.calendar.next}
            onPress={() => step(1)}
            className="h-11 w-11 items-center justify-center rounded-md active:opacity-60"
          >
            <MaterialCommunityIcons name="chevron-right" size={26} color={colors.text} />
          </Pressable>
        </View>
      }
    >
      {/*
        A month with no phase still prints its month. The grid is the calendar, not a
        view of the phase: hiding it behind an empty state leaves the dates nowhere.
      */}
      <View className="-mt-2">
        <MonthGrid
          days={shown.days}
          today={today}
          open={picked}
          isWaiting={cellWaiting}
          onPick={(day) => {
            setPicked(day.date);
            sheet.current?.present();
          }}
        />
      </View>

      {!month.data && !monthWaiting ? (
        <View className="items-start">
          <Caption>{strings.calendar.monthFailed}</Caption>
          <TextAction label={strings.common.tryAgain} onPress={() => void month.refetch()} />
        </View>
      ) : null}

      <DaySheet
        ref={sheet}
        date={picked}
        day={day.data}
        waiting={picked !== null && (isWaiting(day) || planWaiting)}
        trained={outcome === 'done' || outcome === 'partial'}
        onRetry={() => void day.refetch()}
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
