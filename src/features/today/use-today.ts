import { useQuery } from '@tanstack/react-query';

import { resolveImagePaths, signExerciseImages } from '@/features/exercises/media';
import { weekInForce } from '@/features/phase/model';
import { entryOn, phaseForToday } from '@/features/phase/schedule';
import { calendarWeek, daysBetween, localDateToday, type LocalDate } from '@/lib/local-date';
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

type ScheduleRow = {
  program_id: string;
  weekday: number;
  kind: Enums<'day_kind'>;
  title: string | null;
  notes: string | null;
  program_workout_id: string | null;
};

type OverrideRow = Omit<ScheduleRow, 'weekday'> & { on_date: LocalDate };

/**
 * Everything Hoje needs, for every open phase, with no date in it. The day is worked out
 * on the phone from this, so the copy saved on Monday still answers on Tuesday in a gym
 * without signal, and the week after too.
 */
export type TodayPlan = {
  programs: Program[];
  schedule: ScheduleRow[];
  overrides: OverrideRow[];
  workouts: (Workout & { programId: string })[];
  /** The days each phase has a workout finished on, whole or in part. */
  doneDates: { programId: string; localDate: LocalDate }[];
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

/** One read of the plan. Any part that fails fails the whole, so a gap never gets saved. */
async function fetchPlan(): Promise<TodayPlan> {
  const { data: programs, error } = await supabase
    .from('programs')
    .select('id, name, phase_number, weeks, starts_on, ends_on, status, week_offset')
    .in('status', ['scheduled', 'active'])
    .order('starts_on', { ascending: true });

  if (error) {
    throw error;
  }

  const ids = (programs ?? []).map((row) => row.id);

  if (ids.length === 0) {
    return { programs: [], schedule: [], overrides: [], workouts: [], doneDates: [] };
  }

  const [schedule, overrides, workouts, sessions] = await Promise.all([
    supabase
      .from('program_schedule')
      .select('program_id, weekday, kind, title, notes, program_workout_id')
      .in('program_id', ids)
      .order('weekday', { ascending: true }),
    supabase
      .from('program_schedule_overrides')
      .select('program_id, on_date, kind, title, notes, program_workout_id')
      .in('program_id', ids),
    supabase
      .from('program_workouts')
      .select('id, program_id, code, name, focus, estimated_minutes')
      .in('program_id', ids)
      .order('position', { ascending: true }),
    supabase
      .from('sessions')
      .select('program_id, local_date')
      .in('program_id', ids)
      .in('status', ['completed', 'partial']),
  ]);

  const failed = schedule.error ?? overrides.error ?? workouts.error ?? sessions.error;
  if (failed) {
    throw failed;
  }

  const workoutIds = (workouts.data ?? []).map((row) => row.id);

  const { data: exercises, error: exercisesError } = workoutIds.length
    ? await supabase
        .from('program_workout_exercises')
        .select(
          'id, program_workout_id, position, sets, reps_min, reps_max, seconds_min, seconds_max, rir_target, exercises(id, name, image_path)',
        )
        .in('program_workout_id', workoutIds)
        .order('position', { ascending: true })
    : { data: [], error: null };

  if (exercisesError) {
    throw exercisesError;
  }

  const rows = exercises ?? [];
  const paths = await resolveImagePaths(
    rows.flatMap((row) =>
      row.exercises ? [{ exerciseId: row.exercises.id, imagePath: row.exercises.image_path }] : [],
    ),
  );
  const signed = await signExerciseImages(
    rows.map((row) => (row.exercises ? (paths[row.exercises.id] ?? null) : null)),
  );

  return {
    programs: programs ?? [],
    schedule: schedule.data ?? [],
    overrides: overrides.data ?? [],
    workouts: (workouts.data ?? []).map((workout) => ({
      id: workout.id,
      programId: workout.program_id,
      code: workout.code,
      name: workout.name,
      focus: workout.focus,
      estimatedMinutes: workout.estimated_minutes,
      exercises: rows
        .filter((row) => row.program_workout_id === workout.id)
        .map((row) => ({
          id: row.id,
          name: row.exercises?.name ?? '',
          imageUrl:
            row.exercises && paths[row.exercises.id]
              ? (signed[paths[row.exercises.id] as string] ?? null)
              : null,
          prescription: describe(row),
        })),
    })),
    doneDates: (sessions.data ?? []).flatMap((row) =>
      row.program_id ? [{ programId: row.program_id, localDate: row.local_date }] : [],
    ),
  };
}

/** What the plan asks of one date. Pure, so any day can be read from the same saved plan. */
export function buildToday(plan: TodayPlan, localDate: LocalDate): Today {
  const program = phaseForToday(plan.programs, localDate);
  const dates = calendarWeek(localDate);

  if (!program) {
    return {
      localDate,
      program: null,
      week: dates.map((date) => ({ date, kind: 'rest', code: null })),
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
    ? weekInForce({ elapsedDays: elapsed, weeks: program.weeks, weekOffset: program.week_offset })
    : null;
  const inPhase = started && localDate <= program.ends_on;

  const weekly = plan.schedule.filter((row) => row.program_id === program.id);
  const overrides = plan.overrides.filter((row) => row.program_id === program.id);
  const workouts = plan.workouts.filter((row) => row.programId === program.id);
  const byId = new Map(workouts.map((row) => [row.id, row]));

  // Two workouts on one day are still one day trained.
  const weekDone = new Set(
    plan.doneDates
      .filter(
        (row) =>
          row.programId === program.id &&
          row.localDate >= dates[0] &&
          row.localDate <= dates[dates.length - 1],
      )
      .map((row) => row.localDate),
  ).size;

  const week: WeekDay[] = dates.map((date) => {
    const entry = entryOn(date, weekly, overrides);

    return {
      date,
      kind: entry?.kind ?? 'rest',
      code: entry?.program_workout_id ? (byId.get(entry.program_workout_id)?.code ?? null) : null,
    };
  });

  const weekWorkouts: WeekWorkout[] = workouts.map((row) => ({
    id: row.id,
    code: row.code,
    name: row.name,
    focus: row.focus,
    estimatedMinutes: row.estimatedMinutes,
    exerciseCount: row.exercises.length,
    weekdays: weekly
      .filter((entry) => entry.program_workout_id === row.id)
      .map((entry) => entry.weekday),
  }));

  // Outside the dates of the phase nothing is owed, even if the weekday has a workout.
  const entry = inPhase ? entryOn(localDate, weekly, overrides) : null;
  const workout = entry?.program_workout_id ? (byId.get(entry.program_workout_id) ?? null) : null;

  return {
    localDate,
    program,
    week,
    weekWorkouts,
    weekNumber,
    weekDone,
    daysLeft: daysBetween(localDate, program.ends_on),
    started,
    inPhase,
    item: entry
      ? {
          kind: entry.kind,
          title: entry.title,
          notes: entry.notes,
          workout: workout
            ? {
                id: workout.id,
                code: workout.code,
                name: workout.name,
                focus: workout.focus,
                estimatedMinutes: workout.estimatedMinutes,
                exercises: workout.exercises,
              }
            : null,
        }
      : null,
  };
}

/**
 * The phase in force and what today asks of me. The day comes from the device calendar,
 * so a session that starts at 23:40 still belongs to that day.
 */
export function useToday(userId: string | undefined) {
  const localDate = localDateToday();

  return useQuery<TodayPlan, Error, Today>({
    queryKey: ['today', userId],
    enabled: Boolean(userId),
    queryFn: fetchPlan,
    select: (plan) => buildToday(plan, localDate),
  });
}
