import { useQuery } from '@tanstack/react-query';

import { isoWeekday, type LocalDate } from '@/lib/local-date';
import { supabase } from '@/lib/supabase';
import type { Enums } from '@/types/database';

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
  setsDone: number;
  minutes: number | null;
  effort: number | null;
  notes: string | null;
};

export type Day = {
  date: LocalDate;
  programId: string | null;
  kind: Enums<'day_kind'> | null;
  title: string | null;
  notes: string | null;
  workout: DayWorkout | null;
  session: DaySession | null;
};

/**
 * One date, opened from the calendar: what the phase asked of it and what came of it.
 * The exception on the date wins over the weekly pattern, the same rule the month grid
 * and the Hoje screen read by.
 */
export function useDay(userId: string | undefined, date: LocalDate | null) {
  return useQuery<Day>({
    queryKey: ['day', userId, date],
    enabled: Boolean(userId && date),
    queryFn: async () => {
      const on = date as LocalDate;

      const { data: program } = await supabase
        .from('programs')
        .select('id')
        .lte('starts_on', on)
        .gte('ends_on', on)
        .limit(1)
        .maybeSingle();

      const [override, weekly, session] = await Promise.all([
        program
          ? supabase
              .from('program_schedule_overrides')
              .select('kind, title, notes, program_workout_id')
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
          .neq('status', 'discarded')
          .order('started_at', { ascending: false })
          .limit(1)
          .maybeSingle(),
      ]);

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
            .in('session_exercise_id', ids);

          setsDone = count ?? 0;
        }
      }

      const minutes =
        session.data?.finished_at && session.data.started_at
          ? Math.max(
              0,
              Math.round(
                (new Date(session.data.finished_at).getTime() -
                  new Date(session.data.started_at).getTime()) /
                  60_000,
              ),
            )
          : null;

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
        session: session.data
          ? {
              id: session.data.id,
              status: session.data.status,
              setsDone,
              minutes,
              effort: session.data.effort,
              notes: session.data.notes,
            }
          : null,
      };
    },
  });
}
