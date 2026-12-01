import { useQuery } from '@tanstack/react-query';

import { phaseOn, sessionOfDay } from '@/features/phase/schedule';
import { daysBetween, isoWeekday, type LocalDate } from '@/lib/local-date';
import { supabase } from '@/lib/supabase';
import { versionOf } from '@/lib/sync-queue';
import type { Enums } from '@/types/database';

import { pendingSessions } from './pending';

export type DayWorkout = {
  id: string;
  code: string;
  name: string;
  estimatedMinutes: number | null;
  exercises: number;
};

export type DaySession = {
  id: string;
  status: Enums<'session_status'>;
  /** Breaks a tie between two sessions of the same standing. A day saved before it was kept has none. */
  startedAt?: string;
  setsDone: number;
  minutes: number | null;
  effort: number | null;
  notes: string | null;
};

export type DayHabit = {
  id: string;
  name: string;
  description: string | null;
  /** How many times the phase asks for it in a day. */
  min: number;
  max: number;
  minutes: number | null;
  /** How many are in, for this date. */
  count: number;
  /** The server version of that count; null when there is none or no versions yet. */
  version: number | null;
};

export type Day = {
  date: LocalDate;
  programId: string | null;
  kind: Enums<'day_kind'> | null;
  title: string | null;
  notes: string | null;
  workout: DayWorkout | null;
  session: DaySession | null;
  habits: DayHabit[];
  /** Set when the phase's initial or final assessment falls on this date. */
  assessmentKind: Enums<'assessment_kind'> | null;
  /** What the scale said on this date, when it was asked. */
  weightKg: number | null;
  /** The server version of that weighing; null when there is none or no versions yet. */
  weightVersion: number | null;
};

/**
 * One date, opened from the calendar: what the phase asked of it and what came of it.
 * The exception on the date wins over the weekly pattern, the same rule the month grid
 * and the Hoje screen read by.
 */
/**
 * Which assessment a date holds. The one due that day, or, when an exception moved an
 * assessment day off its due date, the one whose due date is nearest: the initial sits
 * at the start of the phase and the final at the end, so the nearer one is the one moved.
 */
export function assessmentOn(
  date: LocalDate,
  kind: Enums<'day_kind'> | null,
  /** The one an exception names for the date, which says it outright. */
  named: Enums<'assessment_kind'> | null,
  assessments: readonly { kind: Enums<'assessment_kind'>; due_on: LocalDate }[],
): Enums<'assessment_kind'> | null {
  if (kind === 'assessment' && named) {
    return named;
  }

  const due = assessments.find((row) => row.due_on === date);
  if (due) {
    return due.kind;
  }

  if (kind !== 'assessment' || assessments.length === 0) {
    return null;
  }

  const gap = (row: { due_on: LocalDate }) => Math.abs(daysBetween(row.due_on, date));
  return [...assessments].sort((a, b) => gap(a) - gap(b))[0].kind;
}

export function useDay(userId: string | undefined, date: LocalDate | null) {
  return useQuery<Day>({
    queryKey: ['day', userId, date],
    enabled: Boolean(userId && date),
    queryFn: async () => {
      const on = date as LocalDate;

      const { data: programs, error } = await supabase
        .from('programs')
        .select('id, starts_on, ends_on, status')
        .lte('starts_on', on)
        .gte('ends_on', on);

      if (error) {
        throw error;
      }

      const program = phaseOn(programs ?? [], on);

      const [override, weekly, sessions, habits, logs, assessment, body] = await Promise.all([
        program
          ? supabase
              .from('program_schedule_overrides')
              .select('kind, title, notes, program_workout_id, assessment')
              .eq('program_id', program.id)
              .eq('on_date', on)
              .maybeSingle()
          : Promise.resolve({ data: null }),
        program
          ? supabase
              .from('program_schedule')
              .select('kind, title, notes, program_workout_id')
              .eq('program_id', program.id)
              .eq('weekday', isoWeekday(on))
              .maybeSingle()
          : Promise.resolve({ data: null }),
        supabase
          .from('sessions')
          .select('id, status, started_at, finished_at, effort, notes')
          .eq('local_date', on)
          .neq('status', 'discarded'),
        program
          ? supabase
              .from('habits')
              .select('id, name, description, times_per_day_min, times_per_day_max, minutes')
              .eq('program_id', program.id)
              .order('position', { ascending: true })
          : Promise.resolve({ data: [] }),
        // Every column, so the version comes along once the server has one and the read
        // still works on a server that does not.
        supabase.from('habit_logs').select('*').eq('local_date', on),
        program
          ? supabase.from('program_assessments').select('kind, due_on').eq('program_id', program.id)
          : Promise.resolve({ data: [] }),
        supabase.from('body_metrics').select('*').eq('local_date', on).maybeSingle(),
      ]);

      if (sessions.error) {
        throw sessions.error;
      }

      // The same rule the month grid reads by, so the sheet never contradicts the dot.
      const session = { data: sessionOfDay(sessions.data ?? []) };

      const counts = new Map((logs.data ?? []).map((row) => [row.habit_id, row.count]));
      // Each value with the version it was read at, so an edit says what it was made on.
      const versions = new Map((logs.data ?? []).map((row) => [row.habit_id, versionOf(row)]));

      const entry = override.data ?? weekly.data ?? null;

      const workout = entry?.program_workout_id
        ? await supabase
            .from('program_workouts')
            .select('id, code, name, estimated_minutes, program_workout_exercises(count)')
            .eq('id', entry.program_workout_id)
            .maybeSingle()
        : null;

      let setsDone = 0;

      if (session.data) {
        const { data: exercises } = await supabase
          .from('session_exercises')
          .select('id')
          .eq('session_id', session.data.id);

        const ids = (exercises ?? []).map((row) => row.id);

        if (ids.length > 0) {
          const { count } = await supabase
            .from('set_logs')
            .select('id', { count: 'exact', head: true })
            .in('session_exercise_id', ids)
            .is('deleted_at', null);

          setsDone = count ?? 0;
        }
      }

      const minutes = minutesOf(session.data?.started_at, session.data?.finished_at);

      return {
        date: on,
        programId: program?.id ?? null,
        kind: entry?.kind ?? null,
        title: entry?.title ?? null,
        notes: entry?.notes ?? null,
        workout: workout?.data
          ? {
              id: workout.data.id,
              code: workout.data.code,
              name: workout.data.name,
              estimatedMinutes: workout.data.estimated_minutes,
              exercises: workout.data.program_workout_exercises?.[0]?.count ?? 0,
            }
          : null,
        assessmentKind: assessmentOn(
          on,
          entry?.kind ?? null,
          override.data?.assessment ?? null,
          assessment.data ?? [],
        ),
        weightKg:
          body.data?.weight_kg === null || body.data?.weight_kg === undefined
            ? null
            : Number(body.data.weight_kg),
        weightVersion: body.data ? versionOf(body.data) : null,
        habits: (habits.data ?? []).map((row) => ({
          id: row.id,
          name: row.name,
          description: row.description,
          min: row.times_per_day_min,
          max: row.times_per_day_max,
          minutes: row.minutes,
          count: counts.get(row.id) ?? 0,
          version: versions.get(row.id) ?? null,
        })),
        session: session.data
          ? {
              id: session.data.id,
              status: session.data.status,
              startedAt: session.data.started_at,
              setsDone,
              minutes,
              effort: session.data.effort,
              notes: session.data.notes,
            }
          : null,
      };
    },
    // A day marked on the phone reads as trained before it reaches the server, offline
    // included, so the sheet never offers to mark it a second time.
    select: (day) => withPendingSession(day),
  });
}

/** The day with the session still on the phone in place of the server's, when there is one. */
export function withPendingSession(day: Day, queue?: Parameters<typeof pendingSessions>[2]): Day {
  const pending = sessionOfDay(pendingSessions(day.date, day.date, queue));

  if (!pending) {
    return day;
  }

  // The same choice the month makes: the phone's session speaks for the day when it is
  // the same row, or when it ranks above the server's (finished over cut over open).
  const same = day.session?.id === pending.id;

  if (day.session && !same) {
    const server = {
      id: day.session.id,
      status: day.session.status,
      started_at: day.session.startedAt ?? '',
    };
    if (sessionOfDay([server, pending])?.id !== pending.id) {
      return day;
    }
  }

  // The sets and the length are the server's only for the same session: another one's
  // would be passed off as this one's.
  return {
    ...day,
    session: {
      id: pending.id,
      status: pending.status,
      startedAt: pending.started_at,
      setsDone: same ? (day.session?.setsDone ?? 0) : 0,
      minutes:
        minutesOf(pending.started_at, pending.finished_at) ??
        (same ? (day.session?.minutes ?? null) : null),
      effort: pending.effort,
      notes: pending.notes,
    },
  };
}

function minutesOf(startedAt?: string | null, finishedAt?: string | null): number | null {
  return finishedAt && startedAt
    ? Math.max(
        0,
        Math.round((new Date(finishedAt).getTime() - new Date(startedAt).getTime()) / 60_000),
      )
    : null;
}
