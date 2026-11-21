import { useQuery } from '@tanstack/react-query';

import { resolveImagePaths, signExerciseImages } from '@/features/exercises/media';
import { weekInForce } from '@/features/phase/model';
import {
  daysBetween,
  calendarWeek,
  isoWeekday,
  localDateToday,
  type LocalDate,
} from '@/lib/local-date';
import { supabase } from '@/lib/supabase';
import type { Enums, Tables } from '@/types/database';

type Program = Pick<
  Tables<'programs'>,
  'id' | 'name' | 'phase_number' | 'weeks' | 'starts_on' | 'ends_on' | 'status' | 'week_offset'
>;

export type PlannedExercise = {
  id: string;
  name: string;
  imageUrl: string | null;
  /** Already written the way the card shows it: "5 x 2" or "3 x 30 a 60 s". */
  prescription: string;
};

type Workout = {
  id: string;
  code: string;
  name: string;
  focus: string[];
  estimatedMinutes: number | null;
  exercises: PlannedExercise[];
};

export type TodayItem = {
  kind: Enums<'day_kind'>;
  title: string | null;
  notes: string | null;
  workout: Workout | null;
};

export type WeekDay = {
  date: LocalDate;
  kind: Enums<'day_kind'>;
  /** The letter of the workout that falls on this day, when one does. */
  code: string | null;
};

/** A workout of the phase, with the days of the week it lands on. */
export type WeekWorkout = {
  id: string;
  code: string;
  name: string;
  focus: string[];
  estimatedMinutes: number | null;
  exerciseCount: number;
  weekdays: number[];
};

export type Today = {
  localDate: LocalDate;
  program: Program | null;
  /** The seven dates of this week with what the phase asks of each. */
  week: WeekDay[];
  /** The workouts this week runs, in the order of the phase. */
  weekWorkouts: WeekWorkout[];
  /** 1-based, already shifted by the phase's week_offset. */
  weekNumber: number | null;
  /** Workouts finished in this calendar week, whole or in part. */
  weekDone: number;
  daysLeft: number | null;
  started: boolean;
  item: TodayItem | null;
};

function describe(row: {
  sets: number | null;
  reps_min: number | null;
  reps_max: number | null;
  seconds_min: number | null;
  seconds_max: number | null;
  rir_target: number | null;
}): string {
  const range = (low: number | null, high: number | null, unit: string) => {
    if (low === null && high === null) {
      return null;
    }
    if (low !== null && high !== null && low !== high) {
      return `${low} a ${high} ${unit}`;
    }
    return `${low ?? high} ${unit}`;
  };

  const target =
    range(row.reps_min, row.reps_max, 'reps') ??
    range(row.seconds_min, row.seconds_max, 's') ??
    (row.rir_target !== null ? `RIR ${row.rir_target}` : 'máximo');

  if (!row.sets) {
    return target;
  }

  const sets = row.sets === 1 ? '1 série' : `${row.sets} séries`;

  return `${sets} · ${target}`;
}

async function loadWorkout(workoutId: string | null): Promise<Workout | null> {
  if (!workoutId) {
    return null;
  }

  const [workout, exercises] = await Promise.all([
    supabase
      .from('program_workouts')
      .select('id, code, name, focus, estimated_minutes')
      .eq('id', workoutId)
      .maybeSingle(),
    supabase
      .from('program_workout_exercises')
      .select(
        'id, position, sets, reps_min, reps_max, seconds_min, seconds_max, rir_target, exercises(id, name, image_path)',
      )
      .eq('program_workout_id', workoutId)
      .order('position', { ascending: true }),
  ]);

  if (!workout.data) {
    return null;
  }

  const rows = exercises.data ?? [];
  const paths = await resolveImagePaths(
    rows.flatMap((row) =>
      row.exercises ? [{ exerciseId: row.exercises.id, imagePath: row.exercises.image_path }] : [],
    ),
  );

  const signed = await signExerciseImages(
    rows.map((row) => (row.exercises ? (paths[row.exercises.id] ?? null) : null)),
  );

  return {
    id: workout.data.id,
    code: workout.data.code,
    name: workout.data.name,
    focus: workout.data.focus,
    estimatedMinutes: workout.data.estimated_minutes,
    exercises: rows.map((row) => ({
      id: row.id,
      name: row.exercises?.name ?? '',
      imageUrl:
        row.exercises && paths[row.exercises.id]
          ? (signed[paths[row.exercises.id] as string] ?? null)
          : null,
      prescription: describe(row),
    })),
  };
}

/**
 * The phase in force and what today asks of me. The day comes from the device calendar,
 * so a session that starts at 23:40 still belongs to that day.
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

      const dates = calendarWeek(localDate);

      if (!program) {
        return {
          localDate,
          program: null,
          week: dates.map((date) => ({ date, kind: 'rest' as Enums<'day_kind'>, code: null })),
          weekWorkouts: [],
          weekNumber: null,
          weekDone: 0,
          daysLeft: null,
          started: false,
          item: null,
        };
      }

      const elapsed = daysBetween(program.starts_on, localDate);
      const started = elapsed >= 0;
      const weekNumber = started
        ? weekInForce({
            elapsedDays: elapsed,
            weeks: program.weeks,
            weekOffset: program.week_offset,
          })
        : null;
      const daysLeft = daysBetween(localDate, program.ends_on);

      const { count: weekDone } = await supabase
        .from('sessions')
        .select('id', { count: 'exact', head: true })
        .eq('program_id', program.id)
        .in('status', ['completed', 'partial'])
        .gte('local_date', dates[0])
        .lte('local_date', dates[dates.length - 1]);

      const { data: weekly } = await supabase
        .from('program_schedule')
        .select('weekday, kind, title, notes, program_workout_id')
        .eq('program_id', program.id)
        .order('weekday', { ascending: true });

      const { data: workouts } = await supabase
        .from('program_workouts')
        .select('id, code, name, focus, estimated_minutes, program_workout_exercises(count)')
        .eq('program_id', program.id)
        .order('position', { ascending: true });

      const byId = new Map((workouts ?? []).map((row) => [row.id, row]));

      const week: WeekDay[] = dates.map((date) => {
        const entry = weekly?.find((row) => row.weekday === isoWeekday(date));

        return {
          date,
          kind: entry?.kind ?? ('rest' as Enums<'day_kind'>),
          code: entry?.program_workout_id
            ? (byId.get(entry.program_workout_id)?.code ?? null)
            : null,
        };
      });

      const weekWorkouts: WeekWorkout[] = (workouts ?? []).map((row) => ({
        id: row.id,
        code: row.code,
        name: row.name,
        focus: row.focus,
        estimatedMinutes: row.estimated_minutes,
        exerciseCount: row.program_workout_exercises?.[0]?.count ?? 0,
        weekdays:
          weekly
            ?.filter((entry) => entry.program_workout_id === row.id)
            .map((entry) => entry.weekday) ?? [],
      }));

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

      return {
        localDate,
        program,
        week,
        weekWorkouts,
        weekNumber,
        weekDone: weekDone ?? 0,
        daysLeft,
        started,
        item,
      };
    },
  });
}
