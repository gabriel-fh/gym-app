import { useQuery } from '@tanstack/react-query';

import { entryOn, phaseOn, sessionOfDay } from '@/features/phase/schedule';
import {
  calendarMonth,
  localDateToday,
  monthKey,
  startOfMonth,
  type LocalDate,
} from '@/lib/local-date';
import { supabase } from '@/lib/supabase';
import type { Enums } from '@/types/database';

import { pendingSessions } from './pending';

/**
 * What a day of the month turned out to be. The plan says what was owed and the
 * sessions say what happened, so a day is never read from one of them alone.
 */
export type DayOutcome =
  /** The phase asked for a workout and it was finished. */
  | 'done'
  /** It was started and closed early. */
  | 'partial'
  /** It was owed, the day has passed, and nothing was logged. */
  | 'missed'
  /** Still ahead. */
  | 'planned'
  /** The phase asks for nothing: a rest day, or active recovery. */
  | 'rest'
  /** Outside every phase. */
  | 'off';

export type MonthDay = {
  date: LocalDate;
  /** False for the days either side that only fill the first and last rows. */
  inMonth: boolean;
  outcome: DayOutcome;
  isToday: boolean;
  kind: Enums<'day_kind'> | null;
  /** The letter of the workout the day asks for. */
  code: string | null;
  title: string | null;
};

export type Month = {
  anchor: LocalDate;
  days: MonthDay[];
  done: number;
  /** Workouts the phase asks for in this month, done or not. */
  planned: number;
};

function outcomeOf(
  entry: { kind: Enums<'day_kind'> } | null,
  status: Enums<'session_status'> | null,
  date: LocalDate,
  today: LocalDate,
): DayOutcome {
  if (status === 'completed') {
    return 'done';
  }

  if (status === 'partial') {
    return 'partial';
  }

  if (!entry) {
    return 'off';
  }

  if (entry.kind !== 'workout') {
    return 'rest';
  }

  return date < today ? 'missed' : 'planned';
}

/**
 * The month with its dates and nothing else, which is what a month outside every phase
 * really is. It is also what the screen draws while the query is in flight, so the
 * grid never blinks out and back.
 */
/**
 * What the month counts, read from its days. It runs on the saved copy as well as on a
 * fresh read, so a month saved by an earlier build is counted the current way.
 */
function totals(days: readonly MonthDay[]): Pick<Month, 'done' | 'planned'> {
  const inMonth = days.filter((day) => day.inMonth);

  return {
    // A workout on a rest day is extra: the count is of the days the phase asked for.
    done: inMonth.filter(
      (day) => day.kind === 'workout' && (day.outcome === 'done' || day.outcome === 'partial'),
    ).length,
    planned: inMonth.filter((day) => day.kind === 'workout').length,
  };
}

/**
 * The days with the sessions still on the phone laid over them. A finished one makes the
 * day done whatever the server last said; an open one says nothing yet.
 */
export function withPendingDays(
  days: readonly MonthDay[],
  today: LocalDate,
  queue?: Parameters<typeof pendingSessions>[2],
): MonthDay[] {
  if (days.length === 0) {
    return [...days];
  }

  const pending = pendingSessions(days[0].date, days[days.length - 1].date, queue);
  if (pending.length === 0) {
    return [...days];
  }

  return days.map((day) => {
    const session = sessionOfDay(pending.filter((row) => row.local_date === day.date));
    if (!session || day.outcome === 'done') {
      return day;
    }

    const outcome = outcomeOf(
      day.kind ? { kind: day.kind } : null,
      session.status,
      day.date,
      today,
    );
    return outcome === 'done' || outcome === 'partial' ? { ...day, outcome } : day;
  });
}

export function emptyMonth(anchor: LocalDate): Month {
  const today = localDateToday();
  const first = startOfMonth(anchor);

  return {
    anchor,
    days: calendarMonth(anchor).map((date) => ({
      date,
      inMonth: date.slice(0, 7) === first.slice(0, 7),
      outcome: 'off' as const,
      isToday: date === today,
      kind: null,
      code: null,
      title: null,
    })),
    done: 0,
    planned: 0,
  };
}

/**
 * One month of the calendar: what each day asked for and what came of it. A day can
 * depart from the weekly pattern, so an exception on the date wins over the weekday.
 */
export function useMonth(userId: string | undefined, anchor: LocalDate) {
  const today = localDateToday();
  const first = startOfMonth(anchor);

  return useQuery<Month>({
    queryKey: ['month', userId, monthKey(anchor)],
    enabled: Boolean(userId),
    queryFn: async () => {
      const dates = calendarMonth(anchor);
      const from = dates[0];
      const to = dates[dates.length - 1];

      const { data: programs, error } = await supabase
        .from('programs')
        .select('id, starts_on, ends_on, status')
        .lte('starts_on', to)
        .gte('ends_on', from)
        .order('starts_on', { ascending: true });

      if (error) {
        throw error;
      }

      const ids = (programs ?? []).map((row) => row.id);

      const [schedule, overrides, workouts, sessions] = await Promise.all([
        ids.length
          ? supabase
              .from('program_schedule')
              .select('program_id, weekday, kind, title, notes, program_workout_id')
              .in('program_id', ids)
          : Promise.resolve({ data: [] }),
        ids.length
          ? supabase
              .from('program_schedule_overrides')
              .select('program_id, on_date, kind, title, notes, program_workout_id')
              .in('program_id', ids)
              .gte('on_date', from)
              .lte('on_date', to)
          : Promise.resolve({ data: [] }),
        ids.length
          ? supabase.from('program_workouts').select('id, code').in('program_id', ids)
          : Promise.resolve({ data: [] }),
        supabase
          .from('sessions')
          .select('id, local_date, status, started_at')
          .gte('local_date', from)
          .lte('local_date', to)
          .neq('status', 'discarded'),
      ]);

      const codes = new Map((workouts.data ?? []).map((row) => [row.id, row.code]));
      // A month read with a gap would be saved as if it were whole.
      for (const part of [schedule, overrides, workouts, sessions]) {
        if ('error' in part && part.error) {
          throw part.error;
        }
      }

      const sessionsByDate = new Map<LocalDate, NonNullable<typeof sessions.data>>();
      for (const row of sessions.data ?? []) {
        sessionsByDate.set(row.local_date, [...(sessionsByDate.get(row.local_date) ?? []), row]);
      }

      const days: MonthDay[] = dates.map((date) => {
        const program = phaseOn(programs ?? [], date);

        const entry = program
          ? entryOn(
              date,
              (schedule.data ?? []).filter((row) => row.program_id === program.id),
              (overrides.data ?? []).filter((row) => row.program_id === program.id),
            )
          : null;

        const session = sessionOfDay(sessionsByDate.get(date) ?? []);

        return {
          date,
          inMonth: date.slice(0, 7) === first.slice(0, 7),
          outcome: outcomeOf(entry, session?.status ?? null, date, today),
          isToday: date === today,
          kind: entry?.kind ?? null,
          code: entry?.program_workout_id ? (codes.get(entry.program_workout_id) ?? null) : null,
          title: entry?.title ?? null,
        };
      });

      return {
        anchor,
        days,
        ...totals(days),
      };
    },
    // The saved copy is read again too: the days marked on the phone and not yet sent are
    // laid over it, offline included, and the totals follow the days it holds.
    select: (month) => {
      const days = withPendingDays(month.days, today);
      return { ...month, days, ...totals(days) };
    },
  });
}
