import { useQuery } from '@tanstack/react-query';

import { ownImagePaths } from '@/features/exercises/media';
import { weekInForce } from '@/features/phase/model';
import { queueOf, type Queue } from '@/features/phase/queue';
import {
  pendingSkips,
  withPendingSkips,
  skipsInForce,
  type SkipDecision,
} from '@/features/phase/skip';
import { entryOn, phaseForToday } from '@/features/phase/schedule';
import { pendingSessions } from '@/features/calendar/pending';
import { calendarWeek, daysBetween, phaseWeek, type LocalDate } from '@/lib/local-date';
import { supabase } from '@/lib/supabase';
import { currentWrites, writesSince, type SyncOperation, type Writes } from '@/lib/sync-queue';
import { useLocalDate } from '@/lib/use-local-date';
import { useWrites } from '@/lib/use-writes';
import type { Enums, Tables } from '@/types/database';

type Program = Pick<
  Tables<'programs'>,
  'id' | 'name' | 'phase_number' | 'weeks' | 'starts_on' | 'ends_on' | 'status' | 'week_offset'
> & {
  /** Absent from plans saved before the queue: nothing is carried for them until a read. */
  queue_from?: LocalDate | null;
  /** The rhythm of the phase. Absent from plans saved before it: the rule stands in. */
  workouts_in_a_row?: number | null;
  rest_days?: number | null;
};

export type PlannedExercise = {
  id: string;
  name: string;
  /** The picture's path in the bucket; the screen signs it when it draws it. */
  imagePath?: string | null;
  /** What plans saved by an older build hold instead of a path. */
  imageUrl?: string | null;
  /** Already written the way the card shows it: "5 x 2" or "3 x 30 a 60 s". */
  prescription: string;
  /** The rest of that day's week. Absent from plans saved before it was kept. */
  restSeconds?: number | null;
};

type Workout = {
  id: string;
  code: string;
  name: string;
  focus: string[];
  estimatedMinutes: number | null;
  exercises: PlannedExercise[];
};

/** The numbers a prescription is written from, before and after a week changes them. */
type TargetRow = {
  sets: number | null;
  reps_min: number | null;
  reps_max: number | null;
  seconds_min: number | null;
  seconds_max: number | null;
  rir_target: number | null;
  /** Absent from plans saved before it was kept. */
  rest_seconds?: number | null;
};

type WeekOverrideRow = TargetRow & {
  program_workout_exercise_id: string;
  week_number: number;
};

/**
 * A movement as the plan keeps it: the base numbers, so each day's prescription can be
 * written with that day's week. A plan saved by an earlier build has only the written
 * prescription, and that is what it shows until the next read.
 */
type PlanExercise = PlannedExercise & { target?: TargetRow };

/** The day a workout is asked for, and the prescription week of that day. */
export type OccurrenceRef = {
  date: LocalDate;
  /** The prescription week of that day, which a carried workout keeps. */
  weekNumber: number | null;
};

export type TodayItem = {
  kind: Enums<'day_kind'>;
  title: string | null;
  notes: string | null;
  workout: (Workout & { occurrence: OccurrenceRef }) | null;
};

export type WeekDay = {
  date: LocalDate;
  kind: Enums<'day_kind'>;
  /** The letter of the workout that falls on this day, when one does. */
  code: string | null;
  /** A workout was finished on this day, whole or in part. */
  done: boolean;
  /** The day is one of the phase's: outside it nothing was owed. */
  inPhase: boolean;
};

/** A workout of the phase, with the days of the week it lands on. */
export type WeekWorkout = {
  id: string;
  code: string;
  name: string;
  focus: string[];
  estimatedMinutes: number | null;
  exerciseCount: number;
  exercises: PlannedExercise[];
  /** The next day, from today, this workout falls on, so its preview shows that week. */
  upcoming: LocalDate | null;
  /** The day it is asked for is today and nothing is done yet: it can be started here. */
  startsToday: boolean;
};

/** The next day that asks for a workout, for a day that asks for none. */
export type NextWorkout = {
  date: LocalDate;
  workout: WeekWorkout;
};

export type Today = {
  localDate: LocalDate;
  program: Program | null;
  /**
   * The seven dates of the phase's week in force with what the phase asks of each. The
   * week runs from the weekday the phase started on, so it matches "Semana N".
   */
  week: WeekDay[];
  /** The phase's workouts, in the order they come up next, the nearest one first. */
  weekWorkouts: WeekWorkout[];
  /** 1-based, already shifted by the phase's week_offset. */
  weekNumber: number | null;
  /** Workout days of this week with a workout finished on them, whole or in part. */
  weekDone: number;
  /** Days of this week, inside the phase, that ask for a workout. */
  weekPlanned: number;
  /** What comes next when today asks for no workout, or its workout is done. */
  next: NextWorkout | null;
  /** A workout was finished today. */
  doneToday: boolean;
  /** The days ahead, today included, that ask for a workout: when the reminders ring. */
  workoutDates: LocalDate[];
  daysLeft: number | null;
  started: boolean;
  /** False before the first day of the phase and after its last: nothing is owed then. */
  inPhase: boolean;
  item: TodayItem | null;
};

type OverrideRow = {
  program_id: string;
  on_date: LocalDate;
  kind: Enums<'day_kind'>;
  title: string | null;
  notes: string | null;
  program_workout_id: string | null;
};

export type FinishedRow = {
  id: string;
  programId: string;
  localDate: LocalDate;
  workoutId: string | null;
};

/**
 * Everything Hoje needs, for every open phase, with no date in it. The day is worked out
 * on the phone from this, so the copy saved on Monday still answers on Tuesday in a gym
 * without signal, and the week after too.
 */
export type TodayPlan = {
  programs: Program[];
  overrides: OverrideRow[];
  workouts: (Omit<Workout, 'exercises'> & { programId: string; exercises: PlanExercise[] })[];
  /** The days each phase has a workout finished on, whole or in part. */
  doneDates: { programId: string; localDate: LocalDate }[];
  /** The sessions finished, whole or in part, with what they were for. Absent from older plans. */
  finished?: FinishedRow[];
  /** Occurrences skipped on purpose. Absent from older plans. */
  skips?: { programId: string; date: LocalDate }[];
  /** Every skip and undo the read holds, with when it was decided. Absent from older plans. */
  decisions?: SkipDecision[];
  /** What each week of the phase changes, the same rows a session is built from. */
  weekOverrides?: WeekOverrideRow[];
  /** When the read began, in milliseconds. Writes that landed later are not in it. */
  readAt?: number;
};

function describe(row: TargetRow): string {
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
  const readAt = Date.now();
  const { data: programs, error } = await supabase
    .from('programs')
    .select(
      'id, name, phase_number, weeks, starts_on, ends_on, status, week_offset, queue_from, workouts_in_a_row, rest_days',
    )
    .in('status', ['scheduled', 'active'])
    .order('starts_on', { ascending: true });

  if (error) {
    throw error;
  }

  const ids = (programs ?? []).map((row) => row.id);

  if (ids.length === 0) {
    return {
      programs: [],
      overrides: [],
      workouts: [],
      doneDates: [],
      finished: [],
      skips: [],
      weekOverrides: [],
      readAt,
    };
  }

  const [overrides, workouts, sessions, skips, ownImages] = await Promise.all([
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
      .select('id, program_id, local_date, program_workout_id')
      .in('program_id', ids)
      .in('status', ['completed', 'partial']),
    supabase
      .from('day_changes')
      .select('program_id, local_date, cancelled_at, decided_at')
      .in('program_id', ids)
      .eq('kind', 'skipped'),
    ownImagePaths(),
  ]);

  const failed = overrides.error ?? workouts.error ?? sessions.error ?? skips.error;
  if (failed) {
    throw failed;
  }

  const workoutIds = (workouts.data ?? []).map((row) => row.id);

  const { data: exercises, error: exercisesError } = workoutIds.length
    ? await supabase
        .from('program_workout_exercises')
        .select(
          'id, program_workout_id, position, sets, reps_min, reps_max, seconds_min, seconds_max, rir_target, rest_seconds, exercises(id, name, image_path)',
        )
        .in('program_workout_id', workoutIds)
        .order('position', { ascending: true })
    : { data: [], error: null };

  if (exercisesError) {
    throw exercisesError;
  }

  const rows = exercises ?? [];

  const { data: weekOverrides, error: overridesReadError } = rows.length
    ? await supabase
        .from('program_week_overrides')
        .select(
          'program_workout_exercise_id, week_number, sets, reps_min, reps_max, seconds_min, seconds_max, rir_target, rest_seconds',
        )
        .in(
          'program_workout_exercise_id',
          rows.map((row) => row.id),
        )
    : { data: [], error: null };

  if (overridesReadError) {
    throw overridesReadError;
  }

  return {
    programs: programs ?? [],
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
          imagePath: row.exercises
            ? (ownImages[row.exercises.id] ?? row.exercises.image_path)
            : null,
          prescription: describe(row),
          target: {
            sets: row.sets,
            reps_min: row.reps_min,
            reps_max: row.reps_max,
            seconds_min: row.seconds_min,
            seconds_max: row.seconds_max,
            rir_target: row.rir_target,
            rest_seconds: row.rest_seconds,
          },
        })),
    })),
    weekOverrides: weekOverrides ?? [],
    doneDates: (sessions.data ?? []).flatMap((row) =>
      row.program_id ? [{ programId: row.program_id, localDate: row.local_date }] : [],
    ),
    finished: (sessions.data ?? []).flatMap((row) =>
      row.program_id
        ? [
            {
              id: row.id,
              programId: row.program_id,
              localDate: row.local_date,
              workoutId: row.program_workout_id,
            },
          ]
        : [],
    ),
    ...decisionsOf(skips.data ?? []),
    readAt,
  };
}

/**
 * What each day of the phase asks for, as of a date. The days in a row are counted over
 * every session, this phase's and the ones before it, which is what the rhythm is about.
 */
export function queueFor(plan: TodayPlan, program: Program, localDate: LocalDate): Queue {
  const finished =
    plan.finished ??
    plan.doneDates.map((row) => ({
      id: `${row.programId}:${row.localDate}`,
      programId: row.programId,
      localDate: row.localDate,
      workoutId: null,
    }));

  return queueOf({
    program: {
      ...program,
      queue_from: program.queue_from === undefined ? localDate : program.queue_from,
    },
    // Their order in the plan is the order they were read in, which is the phase's own.
    workouts: plan.workouts
      .filter((row) => row.programId === program.id)
      .map((row, position) => ({ id: row.id, code: row.code, position })),
    finished,
    today: localDate,
  });
}

/**
 * The plan with the sessions finished on this phone and not yet sent laid over it, so a
 * workout done offline leaves the queue at once. A row on both is the phone's.
 */
export function withPendingFinished(plan: TodayPlan, pending: readonly FinishedRow[]): TodayPlan {
  if (pending.length === 0) {
    return plan;
  }

  const ids = new Set(pending.map((row) => row.id));
  const server =
    plan.finished ??
    plan.doneDates.map((row) => ({
      id: `${row.programId}:${row.localDate}`,
      programId: row.programId,
      localDate: row.localDate,
      workoutId: null,
    }));

  return {
    ...plan,
    finished: [...server.filter((row) => !ids.has(row.id)), ...pending],
    doneDates: [
      ...plan.doneDates,
      ...pending
        .filter(
          (row) =>
            !plan.doneDates.some(
              (done) => done.programId === row.programId && done.localDate === row.localDate,
            ),
        )
        .map((row) => ({ programId: row.programId, localDate: row.localDate })),
    ],
  };
}

/** The prescription week a date falls in, the same one a session started that day uses. */
function weekOn(program: Program, date: LocalDate): number {
  return weekInForce({
    elapsedDays: Math.max(0, daysBetween(program.starts_on, date)),
    weeks: program.weeks,
    weekOffset: program.week_offset,
  });
}

/**
 * Each movement written for one week: a week that changes a number changes what is
 * shown, field by field, the way the session applies it (null means unchanged).
 */
function writtenFor(
  exercises: readonly PlanExercise[],
  overrides: readonly WeekOverrideRow[],
  week: number | null,
): PlannedExercise[] {
  return exercises.map(({ target, ...exercise }) => {
    if (!target) {
      return exercise;
    }

    const change =
      week === null
        ? undefined
        : overrides.find(
            (row) => row.program_workout_exercise_id === exercise.id && row.week_number === week,
          );
    const pick = <K extends keyof TargetRow>(key: K) => change?.[key] ?? target[key];

    return {
      ...exercise,
      prescription: describe({
        sets: pick('sets'),
        reps_min: pick('reps_min'),
        reps_max: pick('reps_max'),
        seconds_min: pick('seconds_min'),
        seconds_max: pick('seconds_max'),
        rir_target: pick('rir_target'),
      }),
      // A plan saved before rests were kept says nothing about them, which is not the
      // same as a line with no rest: the screen then asks the catalog instead.
      restSeconds:
        target.rest_seconds === undefined
          ? undefined
          : (change?.rest_seconds ?? target.rest_seconds),
    };
  });
}

/**
 * One workout as it will be on a given day: its movements written with that day's
 * week. The preview opens on the day the workout next falls on.
 */
export function workoutOn(plan: TodayPlan, workoutId: string, date: LocalDate): WeekWorkout | null {
  const workout = plan.workouts.find((row) => row.id === workoutId);
  const program = workout ? plan.programs.find((row) => row.id === workout.programId) : undefined;

  if (!workout || !program) {
    return null;
  }

  return {
    id: workout.id,
    code: workout.code,
    name: workout.name,
    focus: workout.focus,
    estimatedMinutes: workout.estimatedMinutes,
    exerciseCount: workout.exercises.length,
    exercises: writtenFor(workout.exercises, plan.weekOverrides ?? [], weekOn(program, date)),
    upcoming: date,
    startsToday: false,
  };
}

/** What the plan asks of one date. Pure, so any day can be read from the same saved plan. */
export function buildToday(plan: TodayPlan, localDate: LocalDate): Today {
  const program = phaseForToday(plan.programs, localDate);

  if (!program) {
    return {
      localDate,
      program: null,
      week: calendarWeek(localDate).map((date) => ({
        date,
        kind: 'rest',
        code: null,
        done: false,
        inPhase: false,
      })),
      weekWorkouts: [],
      weekNumber: null,
      weekDone: 0,
      weekPlanned: 0,
      next: null,
      doneToday: false,
      workoutDates: [],
      daysLeft: null,
      started: false,
      inPhase: false,
      item: null,
    };
  }

  const elapsed = daysBetween(program.starts_on, localDate);
  const started = elapsed >= 0;
  const weekNumber = started ? weekOn(program, localDate) : null;
  const inPhase = started && localDate <= program.ends_on;
  const within = (date: LocalDate) => date >= program.starts_on && date <= program.ends_on;

  // After the last day the phase has no week of its own left; the calendar's is shown.
  const dates =
    localDate > program.ends_on ? calendarWeek(localDate) : phaseWeek(program.starts_on, localDate);

  const overrides = plan.overrides.filter((row) => row.program_id === program.id);
  const workouts = plan.workouts.filter((row) => row.programId === program.id);
  const byId = new Map(workouts.map((row) => [row.id, row]));
  const doneOn = new Set(
    plan.doneDates.filter((row) => row.programId === program.id).map((row) => row.localDate),
  );

  const queue = queueFor(plan, program, localDate);
  const askedOn = new Map(queue.ahead.map((day) => [day.date, day]));
  const doneToday = doneOn.has(localDate);
  const codeOf = (id: string | null | undefined) => (id ? (byId.get(id)?.code ?? null) : null);

  const week: WeekDay[] = dates.map((date) => {
    const override = within(date) ? entryOn(date, overrides) : null;
    const asked = askedOn.get(date);
    const spent = queue.past.get(date);

    if (override) {
      return {
        date,
        kind: override.kind,
        code: codeOf(override.program_workout_id),
        done: doneOn.has(date),
        inPhase: within(date),
      };
    }

    return {
      date,
      // Ahead, what the rhythm asks of the day; behind, what the day came to.
      kind: asked?.kind ?? (spent?.state === 'done' ? 'workout' : 'rest'),
      code: codeOf(asked?.workoutId ?? (spent?.state === 'done' ? spent.workoutId : null)),
      done: doneOn.has(date),
      inPhase: within(date),
    };
  });

  // Nothing is ever missed now: a day that passed with nothing marked was the day off. So
  // the week counts the days it asks a workout of, and how many of them were trained.
  const weekDays = week.filter((day) => day.inPhase);
  const weekPlanned = weekDays.filter((day) => day.kind === 'workout' || day.done).length;
  const weekDone = weekDays.filter((day) => day.done).length;

  // The sequence moved on the moment a workout was marked, so the strip moves with it:
  // the one that just went in goes to the back and the next one leads.
  const weekWorkouts: WeekWorkout[] = workouts
    .flatMap((row) => {
      const asked = queue.ahead.find((day) => day.workoutId === row.id);
      const shown = workoutOn(plan, row.id, asked?.date ?? localDate);
      return shown
        ? [
            {
              ...shown,
              upcoming: asked?.date ?? null,
              startsToday: asked?.date === localDate && !doneToday,
            },
          ]
        : [];
    })
    // A workout the phase no longer comes back to goes after the ones it does.
    .sort((a, b) => (a.upcoming ?? '9999-12-31').localeCompare(b.upcoming ?? '9999-12-31'));

  // Outside the dates of the phase nothing is asked, and an exception on the date wins.
  const override = inPhase ? entryOn(localDate, overrides) : null;
  const asked = inPhase && !override ? askedOn.get(localDate) : undefined;
  const workout = override
    ? (byId.get(override.program_workout_id ?? '') ?? null)
    : asked?.kind === 'workout'
      ? (byId.get(asked.workoutId ?? '') ?? null)
      : null;
  const occurrence = workout ? { date: localDate, weekNumber } : null;
  // What today is: the exception written for it, or what the rhythm asks of it.
  const day = override
    ? { kind: override.kind, title: override.title, notes: override.notes }
    : asked
      ? { kind: asked.kind as Enums<'day_kind'>, title: null, notes: null }
      : null;

  const following = workout
    ? undefined
    : queue.ahead.find(
        (candidate) => candidate.kind === 'workout' && (!started || candidate.date > localDate),
      );
  const nextWorkout = following ? workoutOn(plan, following.workoutId ?? '', following.date) : null;
  const next: NextWorkout | null =
    following && nextWorkout ? { date: following.date, workout: nextWorkout } : null;

  return {
    localDate,
    program,
    week,
    weekWorkouts,
    weekNumber,
    weekDone,
    weekPlanned,
    next,
    doneToday,
    workoutDates: queue.ahead
      .filter(
        (candidate) => candidate.kind === 'workout' && (candidate.date > localDate || !doneToday),
      )
      .map((candidate) => candidate.date),
    daysLeft: daysBetween(localDate, program.ends_on),
    started,
    inPhase,
    item: day
      ? {
          kind: day.kind,
          title: day.title,
          notes: day.notes,
          workout:
            workout && occurrence
              ? {
                  id: workout.id,
                  code: workout.code,
                  name: workout.name,
                  focus: workout.focus,
                  estimatedMinutes: workout.estimatedMinutes,
                  exercises: writtenFor(
                    workout.exercises,
                    plan.weekOverrides ?? [],
                    occurrence.weekNumber,
                  ),
                  occurrence,
                }
              : null,
        }
      : null,
  };
}

/** Workouts finished on this phone that the plan does not hold yet, the last write of each. */
export function pendingFinished(queue: readonly SyncOperation[]): FinishedRow[] {
  const last = new Map(
    pendingSessions('0000-01-01', '9999-12-31', queue).map((row) => [row.id, row]),
  );

  return [...last.values()].flatMap((row) =>
    row.program_id && (row.status === 'completed' || row.status === 'partial')
      ? [
          {
            id: row.id,
            programId: row.program_id,
            localDate: row.local_date,
            workoutId: row.program_workout_id,
          },
        ]
      : [],
  );
}

/** The skip rows as read: the ones in force, and every decision for laying the phone's over. */
export function decisionsOf(
  rows: readonly {
    program_id: string | null;
    local_date: LocalDate;
    cancelled_at: string | null;
    decided_at: string | null;
  }[],
): { skips: { programId: string; date: LocalDate }[]; decisions: SkipDecision[] } {
  const decisions = rows.flatMap((row) =>
    row.program_id
      ? [
          {
            programId: row.program_id,
            date: row.local_date,
            cancelled: row.cancelled_at !== null,
            decidedAt: row.decided_at,
          },
        ]
      : [],
  );

  return { skips: skipsInForce(decisions, []), decisions };
}

/** The plan with what this phone did and has not sent yet: finished workouts and skips. */
export function livePlan(plan: TodayPlan, from: Writes = currentWrites()): TodayPlan {
  // What landed after the read began, then what still waits: the later write wins.
  const writes = writesSince(plan.readAt ?? 0, from);
  return withPendingSkips(withPendingFinished(plan, pendingFinished(writes)), pendingSkips(writes));
}

/** The plan itself, for a screen that reads a day other than today from it. */
export function usePlan(userId: string | undefined) {
  const writes = useWrites();

  return useQuery<TodayPlan>({
    queryKey: ['today', userId],
    enabled: Boolean(userId),
    queryFn: fetchPlan,
    select: (plan) => livePlan(plan, writes),
  });
}

/**
 * The phase in force and what today asks of me. The day comes from the device calendar,
 * so a session that starts at 23:40 still belongs to that day.
 */
export function useToday(userId: string | undefined) {
  const localDate = useLocalDate();
  const writes = useWrites();

  return useQuery<TodayPlan, Error, Today>({
    queryKey: ['today', userId],
    enabled: Boolean(userId),
    queryFn: fetchPlan,
    select: (plan) => buildToday(livePlan(plan, writes), localDate),
  });
}
