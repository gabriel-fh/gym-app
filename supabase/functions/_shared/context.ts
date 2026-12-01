import type { SupabaseClient } from 'npm:@supabase/supabase-js@2.49.4';

import {
  dayFrom,
  entryOn,
  phaseOn,
  prescribedWeek,
  writeContext,
  type ContextInput,
  type Phase,
  type SetRow,
  todayInBrazil,
} from './context-model.ts';
import { queueOf } from './queue.ts';

export { dayFrom };

/** How many sets the best-of list reads at most, newest first, page by page. */
const SET_PAGES = 5;
const PAGE = 1000;

/**
 * What the coach is allowed to know, written small. The whole log would be tens of
 * thousands of tokens and would say less: the day, the phase and week in force, what
 * today asks for as the app prescribes it, the best set of each movement, the
 * assessment, the last weeks of work and what hurt. A read that fails is named in the
 * context instead of dropped, so the coach does not answer from a gap as if it were zero.
 */
export async function trainingContext(
  db: SupabaseClient,
  userId: string,
  today: string = todayInBrazil(),
): Promise<string> {
  const missing: string[] = [];
  const rows = <T>(label: string, result: { data: T[] | null; error: unknown }): T[] => {
    if (result.error) {
      missing.push(label);
      return [];
    }
    return result.data ?? [];
  };

  const [profile, programs, sessions, issues] = await Promise.all([
    db.from('profiles').select('display_name, height_cm, equipment').eq('id', userId).maybeSingle(),
    db
      .from('programs')
      .select(
        'id, phase_number, name, goal, goals, coach_notes, starts_on, ends_on, weeks, week_offset, status, queue_from',
      )
      .in('status', ['scheduled', 'active']),
    db
      .from('sessions')
      .select('local_date, status, effort, sleep')
      .neq('status', 'discarded')
      .order('local_date', { ascending: false })
      .limit(14),
    db
      .from('issues')
      .select('local_date, type, body_area, intensity, text')
      .order('local_date', { ascending: false })
      .limit(10),
  ]);

  const phase = phaseOn(rows<Phase>('fases', programs), today);

  const input: ContextInput = {
    today,
    profile: profile.error ? null : (profile.data ?? null),
    phase,
    weekly: [],
    exceptions: [],
    workouts: [],
    prescribed: [],
    changes: [],
    sets: [],
    assessment: [],
    results: [],
    sessions: rows('treinos recentes', sessions),
    issues: rows('problemas anotados', issues),
    missing,
  };

  if (profile.error) {
    missing.push('perfil');
  }

  if (phase) {
    const [weekly, exceptions, workouts, items, results, finished, skips] = await Promise.all([
      db
        .from('program_schedule')
        .select('weekday, kind, title, program_workout_id')
        .eq('program_id', phase.id),
      db
        .from('program_schedule_overrides')
        .select('on_date, kind, title, program_workout_id')
        .eq('program_id', phase.id),
      db.from('program_workouts').select('id, code, name').eq('program_id', phase.id),
      db
        .from('program_assessment_items')
        .select('key, label, unit, position')
        .eq('program_id', phase.id)
        .order('position', { ascending: true }),
      db.from('assessment_results').select('kind, item_key, value').eq('program_id', phase.id),
      db
        .from('sessions')
        .select('id, local_date, program_workout_id, occurrence_date')
        .eq('program_id', phase.id)
        .in('status', ['completed', 'partial']),
      db
        .from('day_changes')
        .select('local_date')
        .eq('program_id', phase.id)
        .eq('kind', 'skipped')
        .is('cancelled_at', null),
    ]);

    input.weekly = rows('grade da fase', weekly);
    // Without the grid or today's exceptions the day cannot be told, and a base workout
    // must not be offered as today's.
    input.todayUnknown = Boolean(weekly.error || exceptions.error);
    input.exceptions = rows('exceções da agenda', exceptions).map((row) => ({
      ...row,
      weekday: 0,
    }));
    input.workouts = rows('treinos da fase', workouts);
    input.assessment = rows('avaliação', items);
    input.results = rows('avaliação', results).map((row) => ({
      ...row,
      value: row.value === null ? null : Number(row.value),
    }));

    // The queue: which workout today offers, given what was done and skipped.
    const queueUnknown = Boolean(finished.error || skips.error);
    if (!input.todayUnknown) {
      if (queueUnknown) {
        missing.push('fila de treinos');
      }
      const done = finished.data ?? [];
      const queue = queueOf({
        program: phase,
        weekly: input.weekly,
        overrides: input.exceptions,
        finished: done.map((row) => ({
          id: row.id,
          localDate: row.local_date,
          workoutId: row.program_workout_id,
          occurrenceDate: row.occurrence_date,
        })),
        skipped: (skips.data ?? []).map((row) => row.local_date),
        today,
      });
      const offer = queue.offers.find((row) => row.on === today);
      input.queue = {
        offered: offer ? { workoutId: offer.workoutId, occurrenceDate: offer.date } : null,
        doneToday: done.some((row) => row.local_date === today),
        behind: queue.behind.length,
        unknown: queueUnknown,
      };
    }

    const planned = input.todayUnknown ? null : entryOn(today, input.weekly, input.exceptions);
    const workoutId =
      planned?.kind === 'workout' && input.queue && !input.queue.unknown
        ? input.queue.doneToday
          ? null
          : (input.queue.offered?.workoutId ?? null)
        : (planned?.program_workout_id ?? null);
    const entry = workoutId ? { program_workout_id: workoutId } : null;

    if (entry?.program_workout_id) {
      const prescribed = await db
        .from('program_workout_exercises')
        .select(
          'id, position, sets, reps_min, reps_max, seconds_min, seconds_max, rest_seconds, rir_target, exercises(name)',
        )
        .eq('program_workout_id', entry.program_workout_id);

      input.prescribed = rows('treino de hoje', prescribed).map((row) => ({
        ...row,
        name: (row as { exercises?: { name?: string } }).exercises?.name ?? '',
      }));

      if (input.prescribed.length > 0) {
        const changes = await db
          .from('program_week_overrides')
          .select(
            'program_workout_exercise_id, week_number, sets, reps_min, reps_max, seconds_min, seconds_max, rest_seconds, rir_target',
          )
          .in(
            'program_workout_exercise_id',
            input.prescribed.map((row) => row.id),
          )
          .eq('week_number', prescribedWeek(input) ?? 1);

        input.changes = rows('ajustes da semana', changes);
        input.changesUnknown = Boolean(changes.error);
      }
    }
  }

  // Undone sets and discarded workouts are not part of what was lifted.
  for (let page = 0; page < SET_PAGES; page += 1) {
    const result = await db
      .from('set_logs')
      .select(
        'id, reps, seconds, added_load_kg, created_at, session_exercises!inner(exercises(name), sessions!inner(status, local_date))',
      )
      .is('deleted_at', null)
      .neq('session_exercises.sessions.status', 'discarded')
      .order('created_at', { ascending: false })
      .order('id', { ascending: true })
      .range(page * PAGE, page * PAGE + PAGE - 1);

    if (result.error) {
      missing.push('séries');
      break;
    }

    const batch = (result.data ?? []).map((row): SetRow => {
      const parent = (
        row as {
          session_exercises?: {
            exercises?: { name?: string };
            sessions?: { local_date?: string };
          };
        }
      ).session_exercises;

      return {
        name: parent?.exercises?.name ?? '',
        reps: row.reps,
        seconds: row.seconds,
        load: row.added_load_kg === null ? null : Number(row.added_load_kg),
        date: parent?.sessions?.local_date ?? '',
      };
    });

    input.sets = [...input.sets, ...batch];

    if (batch.length < PAGE) {
      break;
    }
  }

  return writeContext(input);
}
