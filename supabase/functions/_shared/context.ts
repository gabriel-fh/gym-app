import type { SupabaseClient } from 'npm:@supabase/supabase-js@2.49.4';

import {
  dayFrom,
  entryOn,
  phaseOn,
  SETS,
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
 * today asks for as the app prescribes it, the last time of each movement against its
 * target, the best sets, the assessment, the last weeks of work and what hurt. A read
 * that fails is named in the context instead of dropped, so the coach does not answer
 * from a gap as if it were zero.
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
    db.from('profiles').select('height_cm, equipment').eq('id', userId).maybeSingle(),
    db
      .from('programs')
      .select(
        'id, phase_number, name, goal, goals, coach_notes, starts_on, ends_on, weeks, week_offset, status, queue_from, workouts_in_a_row, rest_days',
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
    const [exceptions, workouts, items, results, finished] = await Promise.all([
      db
        .from('program_schedule_overrides')
        .select('on_date, kind, title, program_workout_id')
        .eq('program_id', phase.id),
      db
        .from('program_workouts')
        .select('id, code, name, position')
        .eq('program_id', phase.id)
        .order('position', { ascending: true }),
      db
        .from('program_assessment_items')
        .select('key, label, unit, position')
        .eq('program_id', phase.id)
        .order('position', { ascending: true }),
      db.from('assessment_results').select('kind, item_key, value').eq('program_id', phase.id),
      // The days in a row are counted over the whole history, phases before this included.
      db
        .from('sessions')
        .select('id, local_date, program_workout_id')
        .in('status', ['completed', 'partial']),
    ]);

    // Without today's exceptions the day cannot be told.
    input.todayUnknown = Boolean(exceptions.error);
    input.exceptions = rows('exceções da agenda', exceptions);
    input.workouts = rows('treinos da fase', workouts);
    input.assessment = rows('avaliação', items);
    input.results = rows('avaliação', results).map((row) => ({
      ...row,
      value: row.value === null ? null : Number(row.value),
    }));

    // What the rhythm asks of today, from the sequence and what was done.
    const queueUnknown = Boolean(finished.error || workouts.error);
    if (!input.todayUnknown) {
      if (queueUnknown) {
        missing.push('histórico de treinos');
      }
      const done = finished.data ?? [];
      const queue = queueOf({
        program: phase,
        workouts: (workouts.data ?? []).map((row, position) => ({
          id: row.id,
          code: row.code,
          position,
        })),
        finished: done.map((row) => ({
          id: row.id,
          localDate: row.local_date,
          workoutId: row.program_workout_id,
        })),
        today,
      });
      const asked = queue.ahead.find((row) => row.date === today);
      input.queue = {
        asked: asked ? { workoutId: asked.workoutId, kind: asked.kind } : null,
        doneToday: done.some((row) => row.local_date === today),
        inARow: queue.inARow,
        workoutsInARow: queue.rhythm.workoutsInARow,
        restDays: queue.rhythm.restDays,
        unknown: queueUnknown,
      };
    }

    const override = input.todayUnknown ? null : entryOn(today, input.exceptions);
    const workoutId =
      override?.program_workout_id ??
      (input.queue && !input.queue.unknown && !input.queue.doneToday
        ? (input.queue.asked?.workoutId ?? null)
        : null);
    const entry = workoutId ? { program_workout_id: workoutId } : null;

    if (input.workouts.length > 0) {
      const plan = await db
        .from('program_workout_exercises')
        .select(
          'id, program_workout_id, position, sets, reps_min, reps_max, seconds_min, seconds_max, rest_seconds, rir_target, exercises(name)',
        )
        .in(
          'program_workout_id',
          input.workouts.map((row) => row.id),
        )
        .order('position', { ascending: true });

      input.plan = rows('exercícios da fase', plan).map(({ program_workout_id, ...row }) => ({
        ...row,
        workoutId: program_workout_id,
        name: (row as { exercises?: { name?: string } }).exercises?.name ?? '',
      }));
      input.prescribed = input.plan.filter((row) => row.workoutId === entry?.program_workout_id);

      if (input.plan.length > 0) {
        const changes = await db
          .from('program_week_overrides')
          .select(
            'program_workout_exercise_id, week_number, sets, reps_min, reps_max, seconds_min, seconds_max, rest_seconds, rir_target',
          )
          .in(
            'program_workout_exercise_id',
            input.plan.map((row) => row.id),
          );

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
        'id, set_number, side, reps, seconds, added_load_kg, created_at, session_exercises!inner(exercises(name), sessions!inner(id, status, local_date, program_workout_id))',
      )
      .is('deleted_at', null)
      .neq('session_exercises.sessions.status', 'discarded')
      .order('created_at', { ascending: false })
      .order('id', { ascending: true })
      .range(page * PAGE, page * PAGE + PAGE - 1);

    if (result.error) {
      missing.push(SETS);
      break;
    }

    const batch = (result.data ?? []).map((row): SetRow => {
      const parent = (
        row as {
          session_exercises?: {
            exercises?: { name?: string };
            sessions?: { id?: string; local_date?: string; program_workout_id?: string | null };
          };
        }
      ).session_exercises;

      return {
        name: parent?.exercises?.name ?? '',
        reps: row.reps,
        seconds: row.seconds,
        load: row.added_load_kg === null ? null : Number(row.added_load_kg),
        date: parent?.sessions?.local_date ?? '',
        session: parent?.sessions?.id,
        workoutId: parent?.sessions?.program_workout_id ?? null,
        setNumber: row.set_number,
        side: row.side,
      };
    });

    input.sets = [...input.sets, ...batch];

    if (batch.length < PAGE) {
      break;
    }
  }

  return writeContext(input);
}
