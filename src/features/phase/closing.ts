import { buildWeeks, recordsOf, type SetReading } from '@/features/progress/model';
import { localDateToday } from '@/lib/local-date';
import { supabase } from '@/lib/supabase';

import { buildReport, type PhaseReport, type ReportItem } from './report';

type Phase = {
  id: string;
  number: number;
  name: string;
  startsOn: string;
  endsOn: string;
  weeks: number;
};

/**
 * Everything the phase amounted to, written as the report and stored with the phase,
 * which is then closed. This one goes straight to the server instead of the queue: a
 * phase closes once, by hand, and a half-sent closing is worse than one that waited.
 */
export async function closePhase(phase: Phase, comments: string): Promise<PhaseReport> {
  const [schedule, sessions, body, issues, items, results] = await Promise.all([
    supabase
      .from('program_schedule')
      .select('weekday')
      .eq('program_id', phase.id)
      .eq('kind', 'workout'),
    supabase
      .from('sessions')
      .select('id, local_date')
      .eq('program_id', phase.id)
      .in('status', ['completed', 'partial']),
    supabase
      .from('body_metrics')
      .select('weight_kg')
      .gte('local_date', phase.startsOn)
      .lte('local_date', phase.endsOn)
      .order('local_date', { ascending: true }),
    supabase
      .from('issues')
      .select('type, local_date')
      .gte('local_date', phase.startsOn)
      .lte('local_date', phase.endsOn),
    supabase
      .from('program_assessment_items')
      .select('key, label, unit, position')
      .eq('program_id', phase.id)
      .order('position', { ascending: true }),
    supabase.from('assessment_results').select('kind, item_key, value').eq('program_id', phase.id),
  ]);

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

        return exercise
          ? [
              {
                exerciseId: exercise.exercise_id,
                name: exercise.exercises?.name ?? '',
                reps: log.reps,
                seconds: log.seconds,
                addedLoadKg: log.added_load_kg === null ? null : Number(log.added_load_kg),
                at: dateOf.get(exercise.session_id) ?? phase.endsOn,
              },
            ]
          : [];
      });
    }
  }

  const measured = new Map(
    (results.data ?? []).map((row) => [
      `${row.kind}:${row.item_key}`,
      row.value === null ? null : Number(row.value),
    ]),
  );

  const assessment: ReportItem[] = (items.data ?? []).map((item) => ({
    key: item.key,
    label: item.label,
    unit: item.unit,
    initial: measured.get(`initial:${item.key}`) ?? null,
    final: measured.get(`final:${item.key}`) ?? null,
  }));

  const weeks = buildWeeks(
    { startsOn: phase.startsOn, endsOn: phase.endsOn, weeks: phase.weeks },
    (schedule.data ?? []).map((row) => row.weekday),
    new Set((sessions.data ?? []).map((row) => row.local_date)),
  );

  const report = buildReport({
    phase: {
      number: phase.number,
      name: phase.name,
      startsOn: phase.startsOn,
      endsOn: phase.endsOn,
      weeks: phase.weeks,
    },
    weekly: weeks.map((week) => ({
      number: week.number,
      done: week.done,
      planned: week.planned,
    })),
    sets,
    records: recordsOf(sets).map((record) => ({
      name: record.name,
      unit: record.unit,
      best: record.best,
    })),
    assessment,
    weights: (body.data ?? []).flatMap((row) =>
      row.weight_kg === null ? [] : [Number(row.weight_kg)],
    ),
    issues: (issues.data ?? []).map((row) => ({ type: row.type })),
    comments,
    closedOn: localDateToday(),
  });

  const { error } = await supabase.rpc('close_phase', {
    program_id: phase.id,
    report,
    comments: report.comments ?? '',
  });

  if (error) {
    throw new Error(error.message);
  }

  return report;
}
