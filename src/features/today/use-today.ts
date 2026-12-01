import { useQuery } from '@tanstack/react-query';

import { ownImagePaths } from '@/features/exercises/media';
import { weekInForce } from '@/features/phase/model';
import { occurrencesOf, queueOf, type Queue } from '@/features/phase/queue';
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

/** The occurrence a workout is offered for: the day the plan put it on, and its week. */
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
  weekdays: number[];
  exercises: PlannedExercise[];
  /** The next day, from today, this workout falls on, so its preview shows that week. */
  upcoming: LocalDate | null;
};

/** The next day that asks for a workout, for a day that asks for none. */
export type NextWorkout = {
  /** The day it is offered on. */
  date: LocalDate;
  /** The day the plan put it on, earlier when it was carried. */
  occurrenceDate: LocalDate;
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
  /** The workouts this week runs, in the order of the phase. */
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
  /** Workouts whose own day has passed and are still to do, oldest first. */
  behind: { date: LocalDate; code: string }[];
  /** Workouts the phase has no workout day left for. */
  left: number;
  /** The days ahead, today included, that offer a workout: when the reminders ring. */
  workoutDates: LocalDate[];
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

export type FinishedRow = {
  id: string;
  programId: string;
  localDate: LocalDate;
  workoutId: string | null;
  occurrenceDate: LocalDate | null;
};

/**
 * Everything Hoje needs, for every open phase, with no date in it. The day is worked out
 * on the phone from this, so the copy saved on Monday still answers on Tuesday in a gym
 * without signal, and the week after too.
 */
export type TodayPlan = {
  programs: Program[];
  schedule: ScheduleRow[];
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
    .select('id, name, phase_number, weeks, starts_on, ends_on, status, week_offset, queue_from')
    .in('status', ['scheduled', 'active'])
    .order('starts_on', { ascending: true });

  if (error) {
    throw error;
  }

  const ids = (programs ?? []).map((row) => row.id);

  if (ids.length === 0) {
    return {
      programs: [],
      schedule: [],
      overrides: [],
      workouts: [],
      doneDates: [],
      finished: [],
      skips: [],
      weekOverrides: [],
      readAt,
    };
  }

  const [schedule, overrides, workouts, sessions, skips, ownImages] = await Promise.all([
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
      .select('id, program_id, local_date, program_workout_id, occurrence_date')
      .in('program_id', ids)
      .in('status', ['completed', 'partial']),
    supabase
      .from('day_changes')
      .select('program_id, local_date, cancelled_at, decided_at')
      .in('program_id', ids)
      .eq('kind', 'skipped'),
    ownImagePaths(),
  ]);

  const failed =
    schedule.error ?? overrides.error ?? workouts.error ?? sessions.error ?? skips.error;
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
              occurrenceDate: row.occurrence_date,
            },
          ]
        : [],
    ),
    ...decisionsOf(skips.data ?? []),
    readAt,
  };
}

/**
 * The phase's queue as of a date. A plan saved before the queue knows neither what each
 * session was for nor where the queue starts, so it carries nothing until it is read again.
 */
export function queueFor(plan: TodayPlan, program: Program, localDate: LocalDate): Queue {
  const finished =
    plan.finished ??
    plan.doneDates.map((row) => ({
      id: `${row.programId}:${row.localDate}`,
      programId: row.programId,
      localDate: row.localDate,
      workoutId: null,
      occurrenceDate: null,
    }));

  return queueOf({
    program: {
      ...program,
      queue_from: program.queue_from === undefined ? localDate : program.queue_from,
    },
    weekly: plan.schedule.filter((row) => row.program_id === program.id),
    overrides: plan.overrides.filter((row) => row.program_id === program.id),
    finished: finished.filter((row) => row.programId === program.id),
    skipped: (plan.skips ?? [])
      .filter((row) => row.programId === program.id)
      .map((row) => row.date),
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
      occurrenceDate: null,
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
    weekdays: plan.schedule
      .filter((row) => row.program_id === program.id && row.program_workout_id === workout.id)
      .map((row) => row.weekday),
    exercises: writtenFor(workout.exercises, plan.weekOverrides ?? [], weekOn(program, date)),
    upcoming: date,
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
      behind: [],
      left: 0,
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

  const weekly = plan.schedule.filter((row) => row.program_id === program.id);
  const overrides = plan.overrides.filter((row) => row.program_id === program.id);
  const workouts = plan.workouts.filter((row) => row.programId === program.id);
  const byId = new Map(workouts.map((row) => [row.id, row]));
  const doneOn = new Set(
    plan.doneDates.filter((row) => row.programId === program.id).map((row) => row.localDate),
  );

  const queue = queueFor(plan, program, localDate);
  const offerOn = new Map(queue.offers.map((offer) => [offer.on, offer]));
  const finished = (plan.finished ?? []).filter((row) => row.programId === program.id);
  const doneToday = doneOn.has(localDate);
  const codeOf = (id: string | null | undefined) => (id ? (byId.get(id)?.code ?? null) : null);

  const week: WeekDay[] = dates.map((date) => {
    const entry = within(date) ? entryOn(date, weekly, overrides) : null;
    // Ahead, a workout day shows what the queue offers it; behind, what was done or owed.
    const offer = date >= localDate ? offerOn.get(date) : undefined;
    const trained = finished.find((row) => row.localDate === date && row.workoutId);

    return {
      date,
      kind: entry?.kind ?? 'rest',
      code: offer
        ? codeOf(offer.workoutId)
        : (codeOf(trained?.workoutId) ?? codeOf(entry?.program_workout_id)),
      done: doneOn.has(date),
      inPhase: within(date),
    };
  });

  // The week's workouts are the occurrences the plan put in it, each counted once it is
  // done, on its day or later. Before the queue started, a day counts only if trained on it.
  const queueFrom = program.queue_from === undefined ? localDate : program.queue_from;
  const weekDates = new Set(week.filter((day) => day.inPhase).map((day) => day.date));
  const owed = occurrencesOf(program, weekly, overrides).filter((occurrence) =>
    weekDates.has(occurrence.date),
  );
  const weekDone = owed.filter((occurrence) =>
    queueFrom !== null && occurrence.date < queueFrom
      ? doneOn.has(occurrence.date)
      : queue.done.has(occurrence.date),
  ).length;

  const weekWorkouts: WeekWorkout[] = workouts.flatMap((row) => {
    const offer = queue.offers.find((entry) => entry.workoutId === row.id);
    const shown = workoutOn(plan, row.id, offer?.date ?? localDate);
    return shown ? [{ ...shown, upcoming: offer?.date ?? null }] : [];
  });

  // Outside the dates of the phase nothing is owed, even if the weekday has a workout.
  const entry = inPhase ? entryOn(localDate, weekly, overrides) : null;
  const offer = inPhase ? offerOn.get(localDate) : undefined;
  const workout = offer ? (byId.get(offer.workoutId) ?? null) : null;
  const occurrence = offer ? { date: offer.date, weekNumber: weekOn(program, offer.date) } : null;

  const following = workout
    ? undefined
    : queue.offers.find((candidate) => !started || candidate.on > localDate);
  const nextWorkout = following ? workoutOn(plan, following.workoutId, following.date) : null;
  const next: NextWorkout | null =
    following && nextWorkout
      ? { date: following.on, occurrenceDate: following.date, workout: nextWorkout }
      : null;

  return {
    localDate,
    program,
    week,
    weekWorkouts,
    weekNumber,
    weekDone,
    weekPlanned: owed.length,
    next,
    doneToday,
    behind: queue.behind.flatMap((row) => {
      const code = codeOf(row.workoutId);
      return code ? [{ date: row.date, code }] : [];
    }),
    left: queue.left.length,
    workoutDates: queue.offers
      .filter((candidate) => candidate.on > localDate || !doneToday)
      .map((candidate) => candidate.on),
    daysLeft: daysBetween(localDate, program.ends_on),
    started,
    inPhase,
    item: entry
      ? {
          kind: entry.kind,
          title: entry.title,
          notes: entry.notes,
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
            occurrenceDate: row.occurrence_date,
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
