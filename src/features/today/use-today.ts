import { useQuery } from '@tanstack/react-query';

import { daysBetween, isoWeekday, localDateToday, type LocalDate } from '@/lib/local-date';
import { supabase } from '@/lib/supabase';
import type { Enums, Tables } from '@/types/database';

type Program = Pick<
  Tables<'programs'>,
  'id' | 'name' | 'phase_number' | 'weeks' | 'starts_on' | 'ends_on' | 'status' | 'week_offset'
>;

type Workout = {
  id: string;
  code: string;
  name: string;
  estimatedMinutes: number | null;
  exerciseCount: number;
};

export type TodayItem = {
  kind: Enums<'day_kind'>;
  title: string | null;
  notes: string | null;
  workout: Workout | null;
};

export type Today = {
  localDate: LocalDate;
  program: Program | null;
  /** The seven weekdays of the phase, Monday first, so rest days are real. */
  week: Enums<'day_kind'>[];
  /** 1-based, already shifted by the phase's week_offset. */
  weekNumber: number | null;
  daysLeft: number | null;
  started: boolean;
  item: TodayItem | null;
};

async function loadWorkout(workoutId: string | null): Promise<Workout | null> {
  if (!workoutId) {
    return null;
  }

  const [workout, exercises] = await Promise.all([
    supabase
      .from('program_workouts')
      .select('id, code, name, estimated_minutes')
      .eq('id', workoutId)
      .maybeSingle(),
    supabase
      .from('program_workout_exercises')
      .select('id', { count: 'exact', head: true })
      .eq('program_workout_id', workoutId),
  ]);

  if (!workout.data) {
    return null;
  }

  return {
    id: workout.data.id,
    code: workout.data.code,
    name: workout.data.name,
    estimatedMinutes: workout.data.estimated_minutes,
    exerciseCount: exercises.count ?? 0,
  };
}

/**
 * The phase in force and what today asks of me. The day comes from the device
 * calendar, so a session that starts at 23:40 still belongs to that day.
 */
export function useToday(userId: string | undefined) {
  const localDate = localDateToday();

  return useQuery<Today>({
    queryKey: ['today', userId, localDate],
    enabled: Boolean(userId),
    queryFn: async () => {
      const { data: program, error } = await supabase
        .from('programs')
        .select('id, name, phase_number, weeks, starts_on, ends_on, status, week_offset')
        .in('status', ['scheduled', 'active'])
        .order('starts_on', { ascending: true })
        .limit(1)
        .maybeSingle();

      if (error) {
        throw error;
      }

      if (!program) {
        return {
          localDate,
          program: null,
          week: [],
          weekNumber: null,
          daysLeft: null,
          started: false,
          item: null,
        };
      }

      const elapsed = daysBetween(program.starts_on, localDate);
      const started = elapsed >= 0;
      const weekNumber = started
        ? Math.min(program.weeks, Math.floor(elapsed / 7) + 1 + program.week_offset)
        : null;
      const daysLeft = daysBetween(localDate, program.ends_on);

      const { data: weekly } = await supabase
        .from('program_schedule')
        .select('weekday, kind, title, notes, program_workout_id')
        .eq('program_id', program.id)
        .order('weekday', { ascending: true });

      const week = Array.from(
        { length: 7 },
        (_, index) =>
          weekly?.find((entry) => entry.weekday === index + 1)?.kind ??
          ('rest' as Enums<'day_kind'>),
      );

      // A date can depart from the weekly pattern, so the exception wins.
      const override = await supabase
        .from('program_schedule_overrides')
        .select('kind, title, notes, program_workout_id')
        .eq('program_id', program.id)
        .eq('on_date', localDate)
        .maybeSingle();

      const entry =
        override.data ?? weekly?.find((row) => row.weekday === isoWeekday(localDate)) ?? null;

      const item: TodayItem | null = entry
        ? {
            kind: entry.kind,
            title: entry.title,
            notes: entry.notes,
            workout: await loadWorkout(entry.program_workout_id),
          }
        : null;

      return { localDate, program, week, weekNumber, daysLeft, started, item };
    },
  });
}
