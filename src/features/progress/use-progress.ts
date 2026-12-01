import { useQuery } from '@tanstack/react-query';

import { entryOn, type ScheduleEntry } from '@/features/phase/schedule';
import { pendingSkips } from '@/features/phase/skip';
import { tallyOf } from '@/features/phase/tally';
import { pendingFinished, type FinishedRow } from '@/features/today/use-today';
import { type LocalDate } from '@/lib/local-date';
import { supabase } from '@/lib/supabase';
import { writesSince, type SyncOperation } from '@/lib/sync-queue';
import { useLocalDate } from '@/lib/use-local-date';
import { useWrites } from '@/lib/use-writes';

import {
  buildWeeks,
  demandsOf,
  historiesOf,
  ladderOf,
  recordsOf,
  streakOf,
  type Demand,
  type History,
  type Ladder,
  type Record_,
  type SetReading,
  type Week,
} from './model';

/** What the schedule numbers are worked out from, kept so the phone's writes can be laid over. */
type Basis = {
  program: {
    id: string;
    starts_on: LocalDate;
    ends_on: LocalDate;
    weeks: number;
    queue_from: LocalDate | null;
  };
  weekly: (ScheduleEntry & { weekday: number })[];
  overrides: (ScheduleEntry & { on_date: LocalDate })[];
  finished: FinishedRow[];
  skips: LocalDate[];
  readAt: number;
};

export type Progress = {
  phase: { id: string; name: string; startsOn: LocalDate; endsOn: LocalDate } | null;
  weeks: Week[];
  streak: number;
  records: Record_[];
  /** One line per movement, for the exercise chart. */
  histories: History[];
  /** What the phase asks of each movement against the best set of it so far. */
  demands: Demand[];
  /** What the scale said through the phase, oldest first. */
  weights: { date: LocalDate; value: number }[];
  /** The rungs the phase set for one movement, and where the best set stands. */
  ladder: Ladder | null;
  /** Workouts done in the phase on their day, and workouts the phase asks for. */
  done: number;
  planned: number;
  /** Workouts done on a later day than the one they were planned for. */
  recovered: number;
  /** Workouts whose day has passed and are still in the queue. */
  behind: number;
  basis?: Basis;
};

/**
 * The numbers that follow the schedule: weeks, run, done on the day, done later and still
 * behind. Sessions and skips this phone wrote and the read does not hold yet count too,
 * the way Hoje and the calendar count them.
 */
function scheduleOf(basis: Basis, today: LocalDate, writes: readonly SyncOperation[]) {
  const { program } = basis;
  const pending = pendingFinished(writes).filter((row) => row.programId === program.id);
  const ids = new Set(pending.map((row) => row.id));
  const finished = [...basis.finished.filter((row) => !ids.has(row.id)), ...pending];
  const touched = pendingSkips(writes).filter((row) => row.programId === program.id);
  const skips = [
    ...basis.skips.filter((date) => !touched.some((row) => row.date === date)),
    ...touched.filter((row) => !row.cancelled).map((row) => row.date),
  ];

  // The same rule Hoje, the calendar and the closing read: an exception on a date wins.
  const owes = (date: LocalDate) =>
    entryOn(date, basis.weekly, basis.overrides)?.kind === 'workout';
  const tally = tallyOf({
    program,
    weekly: basis.weekly,
    overrides: basis.overrides,
    finished,
    skipped: skips,
    today,
  });
  const doneDates = new Set(finished.map((row) => row.localDate));
  const weeks = buildWeeks(
    { startsOn: program.starts_on, endsOn: program.ends_on, weeks: program.weeks },
    owes,
    doneDates,
    tally.outcome,
  );

  return {
    weeks,
    streak: streakOf(today, owes, doneDates),
    done: weeks.reduce((total, week) => total + week.done, 0),
    planned: weeks.reduce((total, week) => total + week.planned, 0),
    recovered: weeks.reduce((total, week) => total + week.recovered, 0),
    behind: tally.queue.behind.length,
  };
}

const EMPTY: Progress = {
  phase: null,
  weeks: [],
  streak: 0,
  records: [],
  histories: [],
  demands: [],
  weights: [],
  ladder: null,
  done: 0,
  planned: 0,
  recovered: 0,
  behind: 0,
};

/**
 * What the phase has amounted to so far. Everything is read from what was logged, not
 * from a running total kept somewhere: a count that is stored can drift from the sets
 * it claims to count, and the sets are the thing that happened.
 */
export function useProgress(userId: string | undefined) {
  const today = useLocalDate();
  const writes = useWrites();

  return useQuery<Progress>({
    queryKey: ['progress', userId, today],
    enabled: Boolean(userId),
    queryFn: async () => {
      const readAt = Date.now();
      const { data: program } = await supabase
        .from('programs')
        .select('id, name, starts_on, ends_on, weeks, goals, queue_from')
        .in('status', ['scheduled', 'active'])
        .order('starts_on', { ascending: false })
        .limit(1)
        .maybeSingle();

      if (!program) {
        return EMPTY;
      }

      const [schedule, overrides, skips, sessions, body, workouts, items, measured] =
        await Promise.all([
          supabase
            .from('program_schedule')
            .select('weekday, kind, title, notes, program_workout_id')
            .eq('program_id', program.id),
          supabase
            .from('program_schedule_overrides')
            .select('on_date, kind, title, notes, program_workout_id')
            .eq('program_id', program.id),
          supabase
            .from('day_changes')
            .select('local_date')
            .eq('program_id', program.id)
            .eq('kind', 'skipped')
            .is('cancelled_at', null),
          supabase
            .from('sessions')
            .select('id, local_date, program_workout_id, occurrence_date')
            .eq('program_id', program.id)
            .in('status', ['completed', 'partial']),
          supabase
            .from('body_metrics')
            .select('local_date, weight_kg')
            .gte('local_date', program.starts_on)
            .lte('local_date', program.ends_on)
            .order('local_date', { ascending: true }),
          supabase.from('program_workouts').select('id').eq('program_id', program.id),
          supabase
            .from('program_assessment_items')
            .select('key, label, unit, exercise_id, exercises(slug)')
            .eq('program_id', program.id),
          supabase
            .from('assessment_results')
            .select('item_key, value')
            .eq('program_id', program.id),
        ]);

      const workoutIds = (workouts.data ?? []).map((row) => row.id);

      const prescribed = workoutIds.length
        ? await supabase
            .from('program_workout_exercises')
            .select('exercise_id, reps_min, reps_max, seconds_min, seconds_max, exercises(name)')
            .in('program_workout_id', workoutIds)
        : { data: [] };

      const basis: Basis = {
        program: {
          id: program.id,
          starts_on: program.starts_on,
          ends_on: program.ends_on,
          weeks: program.weeks,
          queue_from: program.queue_from,
        },
        weekly: schedule.data ?? [],
        overrides: overrides.data ?? [],
        finished: (sessions.data ?? []).map((row) => ({
          id: row.id,
          programId: program.id,
          localDate: row.local_date,
          workoutId: row.program_workout_id,
          occurrenceDate: row.occurrence_date,
        })),
        skips: (skips.data ?? []).map((row) => row.local_date),
        readAt,
      };
      const sessionIds = (sessions.data ?? []).map((row) => row.id);
      const dateOf = new Map((sessions.data ?? []).map((row) => [row.id, row.local_date]));

      let sets: SetReading[] = [];

      if (sessionIds.length > 0) {
        const { data: exercises } = await supabase
          .from('session_exercises')
          .select('id, session_id, exercise_id, exercises(name)')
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
                exerciseId: exercise.exercise_id,
                name: exercise.exercises?.name ?? '',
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
        histories: historiesOf(sets),
        demands: demandsOf(
          (prescribed.data ?? []).flatMap((row) => {
            const target =
              row.reps_max ?? row.reps_min ?? row.seconds_max ?? row.seconds_min ?? null;

            return target === null || !row.exercises
              ? []
              : [{ exerciseId: row.exercise_id, name: row.exercises.name, target }];
          }),
          historiesOf(sets),
        ),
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
    select: (progress) =>
      progress.basis
        ? {
            ...progress,
            ...scheduleOf(progress.basis, today, writesSince(progress.basis.readAt, writes)),
          }
        : progress,
  });
}
