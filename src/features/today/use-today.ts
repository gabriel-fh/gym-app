import { useQuery } from '@tanstack/react-query';

import { resolveImagePaths, signExerciseImages } from '@/features/exercises/media';
import { weekInForce } from '@/features/phase/model';
import { entryOn, phaseForToday } from '@/features/phase/schedule';
import {
  daysBetween,
  calendarWeek,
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
  /** Days of this calendar week with a workout finished, whole or in part. */
  weekDone: number;
  daysLeft: number | null;
  started: boolean;
  /** False before the first day of the phase and after its last: nothing is owed then. */
  inPhase: boolean;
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
      const { data: programs, error } = await supabase
        .from('programs')
        .select('id, name, phase_number, weeks, starts_on, ends_on, status, week_offset')
        .in('status', ['scheduled', 'active'])
        .order('starts_on', { ascending: true });

      if (error) {
        throw error;
      }

      const program = phaseForToday(programs ?? [], localDate);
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
          inPhase: false,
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
      const inPhase = started && localDate <= program.ends_on;

      // Two workouts on one day are still one day trained.
      const { data: doneRows, error: doneError } = await supabase
        .from('sessions')
        .select('local_date')
        .eq('program_id', program.id)
        .in('status', ['completed', 'partial'])
        .gte('local_date', dates[0])
        .lte('local_date', dates[dates.length - 1]);

      if (doneError) {
        throw doneError;
      }

      const weekDone = new Set((doneRows ?? []).map((row) => row.local_date)).size;

      const [{ data: weekly, error: weeklyError }, { data: overrides, error: overridesError }] =
        await Promise.all([
          supabase
            .from('program_schedule')
            .select('weekday, kind, title, notes, program_workout_id')
            .eq('program_id', program.id)
            .order('weekday', { ascending: true }),
          supabase
            .from('program_schedule_overrides')
            .select('on_date, kind, title, notes, program_workout_id')
            .eq('program_id', program.id)
            .gte('on_date', dates[0])
            .lte('on_date', dates[dates.length - 1]),
        ]);

      if (weeklyError || overridesError) {
        throw weeklyError ?? overridesError;
      }

      const { data: workouts } = await supabase
        .from('program_workouts')
        .select('id, code, name, focus, estimated_minutes, program_workout_exercises(count)')
        .eq('program_id', program.id)
        .order('position', { ascending: true });

      const byId = new Map((workouts ?? []).map((row) => [row.id, row]));

      const week: WeekDay[] = dates.map((date) => {
        const entry = entryOn(date, weekly ?? [], overrides ?? []);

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

      // Outside the dates of the phase nothing is owed, even if the weekday has a workout.
      const entry = inPhase ? entryOn(localDate, weekly ?? [], overrides ?? []) : null;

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
        weekDone,
        daysLeft,
        started,
        inPhase,
        item,
      };
    },
  });
}
