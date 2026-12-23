import { useQuery } from '@tanstack/react-query';
import { useCallback } from 'react';

import { type SkipDecision } from '@/features/phase/skip';
import { tallyOf } from '@/features/phase/tally';
import { decisionsOf, pendingFinished, type FinishedRow } from '@/features/today/use-today';
import { daysBetween, type LocalDate } from '@/lib/local-date';
import { supabase } from '@/lib/supabase';
import { writesSince, type SyncOperation } from '@/lib/sync-queue';
import { useLocalDate } from '@/lib/use-local-date';
import { useScheduleWrites } from '@/lib/use-writes';

import {
  barSessionsOf,
  buildWeeks,
  headroomOf,
  ladderOf,
  phaseDaysOf,
  recordsOf,
  standingOf,
  type BarSession,
  type Headroom,
  type Ladder,
  type PhaseDay,
  type Prescription,
  type Record_,
  type SetReading,
  type Standing,
  type WeekOverride,
} from './model';

/** What the schedule numbers are worked out from, kept so the phone's writes can be laid over. */
type Basis = {
  program: {
    id: string;
    starts_on: LocalDate;
    ends_on: LocalDate;
    weeks: number;
    queue_from: LocalDate | null;
    workouts_in_a_row: number | null;
    rest_days: number | null;
  };
  /** The workouts of the phase, in the order of the sequence. */
  workouts: { id: string; code: string; name: string; position: number }[];
  finished: FinishedRow[];
  skips: SkipDecision[];
  readAt: number;
};

export type Progress = {
  phase: { id: string; name: string; startsOn: LocalDate; endsOn: LocalDate } | null;
  /** Workouts asked for up to today against the ones done. */
  standing: Standing;
  /** The seven days of the phase week today falls in. */
  days: PhaseDay[];
  records: Record_[];
  /** What the scale said through the phase, oldest first. */
  weights: { date: LocalDate; value: number }[];
  /** The rungs the phase set for one movement, and where the best set stands. */
  ladder: Ladder | null;
  /** Bar reps workout by workout, against what each week asked. */
  bars: BarSession[];
  /** The last session of each workout, exercise by exercise. */
  headroom: Headroom[];
  /** The line of the plan each movement is done on, which its page opens by. */
  lineOf: Record<string, string>;
  /** The words the phase put on this week and the next, such as "leve". */
  weekLabel: string | null;
  nextWeekLabel: string | null;
  /** Days of the phase trained, and days it asks a workout of. */
  done: number;
  planned: number;
  basis?: Basis;
};

/**
 * The numbers that follow the plan: where the phase stands today, the week as a row of
 * days, and the phase total. Sessions this phone wrote and the read does not hold yet
 * count too, the way Hoje and the calendar count them.
 */
function scheduleOf(basis: Basis, today: LocalDate, writes: readonly SyncOperation[]) {
  const { program } = basis;
  const pending = pendingFinished(writes).filter((row) => row.programId === program.id);
  const ids = new Set(pending.map((row) => row.id));
  const finished = [...basis.finished.filter((row) => !ids.has(row.id)), ...pending];

  const tally = tallyOf({ program, workouts: basis.workouts, finished, today });
  // The same rule Hoje, the calendar and the closing read: a day the rhythm asks a workout
  // of, which is every day trained and every day ahead that is not a day off.
  const owes = (date: LocalDate) => tally.asks(date);
  const doneDates = new Set(finished.map((row) => row.localDate));
  const weeks = buildWeeks(
    { startsOn: program.starts_on, endsOn: program.ends_on, weeks: program.weeks },
    owes,
    doneDates,
    tally.outcome,
  );

  const codes = new Map(basis.workouts.map((workout) => [workout.id, workout.code]));
  const asked = new Map(tally.queue.ahead.map((day) => [day.date, day.workoutId]));
  const phase = {
    startsOn: program.starts_on,
    endsOn: program.ends_on,
    weeks: program.weeks,
  };

  return {
    standing: standingOf({ phase, today, asks: owes, doneDates }),
    days: phaseDaysOf({
      phase,
      today,
      doneDates,
      codeOn: (date) => {
        // The last session of the day names the letter: marking a second workout moves
        // the sequence on to it, so that is the one the day is remembered by.
        const row = [...finished].reverse().find((entry) => entry.localDate === date);
        return row?.workoutId ? (codes.get(row.workoutId) ?? null) : null;
      },
      askedOn: (date) => codes.get(asked.get(date) ?? '') ?? null,
    }),
    done: weeks.reduce((total, week) => total + week.done, 0),
    planned: weeks.reduce((total, week) => total + week.planned, 0),
  };
}

const EMPTY: Progress = {
  phase: null,
  standing: { asked: 0, done: 0, behind: 0 },
  days: [],
  records: [],
  weights: [],
  ladder: null,
  bars: [],
  headroom: [],
  lineOf: {},
  weekLabel: null,
  nextWeekLabel: null,
  done: 0,
  planned: 0,
};

/**
 * What the phase has amounted to so far. Everything is read from what was logged, not
 * from a running total kept somewhere: a count that is stored can drift from the sets
 * it claims to count, and the sets are the thing that happened.
 */
export function useProgress(userId: string | undefined) {
  const today = useLocalDate();
  const writes = useScheduleWrites();

  return useQuery<Progress>({
    queryKey: ['progress', userId, today],
    enabled: Boolean(userId),
    queryFn: async () => {
      const readAt = Date.now();
      const { data: program, error } = await supabase
        .from('programs')
        .select(
          'id, name, starts_on, ends_on, weeks, goals, queue_from, workouts_in_a_row, rest_days',
        )
        .in('status', ['scheduled', 'active'])
        .order('starts_on', { ascending: false })
        .limit(1)
        .maybeSingle();

      // A read that failed is not a phase that does not exist.
      if (error) {
        throw error;
      }

      if (!program) {
        return EMPTY;
      }

      const [skips, sessions, body, workouts, items, measured] = await Promise.all([
        supabase
          .from('day_changes')
          .select('program_id, local_date, cancelled_at, decided_at')
          .eq('program_id', program.id)
          .eq('kind', 'skipped'),
        supabase
          .from('sessions')
          .select('id, local_date, program_workout_id, week_number')
          .eq('program_id', program.id)
          .in('status', ['completed', 'partial']),
        supabase
          .from('body_metrics')
          .select('local_date, weight_kg')
          .gte('local_date', program.starts_on)
          .lte('local_date', program.ends_on)
          .order('local_date', { ascending: true }),
        supabase
          .from('program_workouts')
          .select('id, code, name, position')
          .eq('program_id', program.id)
          .order('position', { ascending: true }),
        supabase
          .from('program_assessment_items')
          .select('key, label, unit, exercise_id, exercises(slug)')
          .eq('program_id', program.id),
        supabase.from('assessment_results').select('item_key, value').eq('program_id', program.id),
      ]);

      const workoutRows = workouts.data ?? [];
      const workoutIds = workoutRows.map((row) => row.id);

      const prescribed = workoutIds.length
        ? await supabase
            .from('program_workout_exercises')
            .select(
              'id, program_workout_id, exercise_id, position, sets, reps_min, reps_max, seconds_min, seconds_max, exercises(name, slug)',
            )
            .in('program_workout_id', workoutIds)
        : { data: [] };

      const prescriptions: Prescription[] = (prescribed.data ?? []).flatMap((row) =>
        row.exercises
          ? [
              {
                id: row.id,
                programWorkoutId: row.program_workout_id,
                exerciseId: row.exercise_id,
                name: row.exercises.name,
                slug: row.exercises.slug,
                position: row.position,
                sets: row.sets,
                repsMin: row.reps_min,
                repsMax: row.reps_max,
                secondsMin: row.seconds_min,
                secondsMax: row.seconds_max,
              },
            ]
          : [],
      );

      const overrideRows = prescriptions.length
        ? await supabase
            .from('program_week_overrides')
            .select(
              'program_workout_exercise_id, week_number, sets, reps_min, reps_max, seconds_min, seconds_max, label',
            )
            .in(
              'program_workout_exercise_id',
              prescriptions.map((row) => row.id),
            )
        : { data: [] };

      const overrides: WeekOverride[] = (overrideRows.data ?? []).map((row) => ({
        programWorkoutExerciseId: row.program_workout_exercise_id,
        weekNumber: row.week_number,
        sets: row.sets,
        repsMin: row.reps_min,
        repsMax: row.reps_max,
        secondsMin: row.seconds_min,
        secondsMax: row.seconds_max,
      }));

      const basis: Basis = {
        program: {
          id: program.id,
          starts_on: program.starts_on,
          ends_on: program.ends_on,
          weeks: program.weeks,
          queue_from: program.queue_from,
          workouts_in_a_row: program.workouts_in_a_row,
          rest_days: program.rest_days,
        },
        workouts: workoutRows.map((row, position) => ({
          id: row.id,
          code: row.code,
          name: row.name,
          position,
        })),
        finished: (sessions.data ?? []).map((row) => ({
          id: row.id,
          programId: program.id,
          localDate: row.local_date,
          workoutId: row.program_workout_id,
        })),
        skips: decisionsOf(skips.data ?? []).decisions,
        readAt,
      };

      const sessionRows = (sessions.data ?? []).map((row) => ({
        id: row.id,
        date: row.local_date,
        code: workoutRows.find((workout) => workout.id === row.program_workout_id)?.code ?? null,
        programWorkoutId: row.program_workout_id,
        weekNumber: row.week_number,
      }));
      const sessionIds = sessionRows.map((row) => row.id);
      const dateOf = new Map(sessionRows.map((row) => [row.id, row.date]));

      /** A set as it was logged, with the session and the movement it belongs to. */
      type LoggedSet = SetReading & { sessionId: string; slug: string };

      let sets: LoggedSet[] = [];

      if (sessionIds.length > 0) {
        const { data: exercises } = await supabase
          .from('session_exercises')
          .select('id, session_id, exercise_id, exercises(name, slug)')
          .in('session_id', sessionIds);

        const rows = exercises ?? [];
        const ids = rows.map((row) => row.id);

        if (ids.length > 0) {
          const { data: logs } = await supabase
            .from('set_logs')
            .select('session_exercise_id, reps, seconds, added_load_kg')
            .in('session_exercise_id', ids)
            .is('deleted_at', null);

          const byId = new Map(rows.map((row) => [row.id, row]));

          sets = (logs ?? []).flatMap((log) => {
            const exercise = byId.get(log.session_exercise_id);

            if (!exercise) {
              return [];
            }

            return [
              {
                sessionId: exercise.session_id,
                exerciseId: exercise.exercise_id,
                name: exercise.exercises?.name ?? '',
                slug: exercise.exercises?.slug ?? '',
                reps: log.reps,
                seconds: log.seconds,
                addedLoadKg: log.added_load_kg === null ? null : Number(log.added_load_kg),
                at: dateOf.get(exercise.session_id) ?? today,
              },
            ];
          });
        }
      }

      const schedule_ = scheduleOf(basis, today, []);
      const records = recordsOf(sets);
      const week = Math.floor(daysBetween(program.starts_on, today) / 7) + 1;
      const labelOf = (number: number) =>
        (overrideRows.data ?? []).find((row) => row.week_number === number && row.label)?.label ??
        null;

      return {
        phase: {
          id: program.id,
          name: program.name,
          startsOn: program.starts_on,
          endsOn: program.ends_on,
        },
        ...schedule_,
        basis,
        records,
        lineOf: Object.fromEntries(prescriptions.map((row) => [row.exerciseId, row.id])),
        weekLabel: labelOf(week),
        nextWeekLabel: labelOf(week + 1),
        bars: barSessionsOf({
          sessions: sessionRows,
          prescriptions,
          overrides,
          sets: sets.map((set) => ({
            sessionId: set.sessionId,
            slug: set.slug,
            reps: set.reps,
          })),
        }),
        headroom: headroomOf({
          workouts: basis.workouts,
          sessions: sessionRows,
          prescriptions,
          overrides,
          sets: sets.map((set) => ({
            sessionId: set.sessionId,
            exerciseId: set.exerciseId,
            value: set.reps ?? set.seconds ?? set.addedLoadKg,
          })),
        }),
        weights: (body.data ?? []).flatMap((row) =>
          row.weight_kg === null ? [] : [{ date: row.local_date, value: Number(row.weight_kg) }],
        ),
        ladder: ladderOf(
          program.goals,
          (items.data ?? []).flatMap((row) =>
            row.exercises
              ? [
                  {
                    key: row.key,
                    label: row.label,
                    unit: row.unit,
                    exerciseId: row.exercise_id,
                    slug: row.exercises.slug,
                  },
                ]
              : [],
          ),
          records,
          (measured.data ?? []).map((row) => ({
            itemKey: row.item_key,
            value: row.value === null ? null : Number(row.value),
          })),
        ),
      };
    },
    select: useCallback(
      (progress: Progress) =>
        progress.basis
          ? {
              ...progress,
              ...scheduleOf(progress.basis, today, writesSince(progress.basis.readAt, writes)),
            }
          : progress,
      [today, writes],
    ),
  });
}
