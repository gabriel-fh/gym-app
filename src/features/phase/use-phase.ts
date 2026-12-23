import { useQuery } from '@tanstack/react-query';

import { daysBetween, localDateToday, type LocalDate } from '@/lib/local-date';
import { supabase } from '@/lib/supabase';
import type { Enums } from '@/types/database';

import { planWeeks, weekInForce, type PlanWeek } from './model';
import { parseReport, type PhaseReport } from './report';

export type PhaseDetail = {
  id: string;
  number: number;
  name: string;
  goal: string | null;
  coachNotes: string | null;
  startsOn: LocalDate;
  endsOn: LocalDate;
  weeks: number;
  weekOffset: number;
  status: Enums<'program_status'>;
  /** The week the phase runs today, already shifted. */
  current: number;
  plan: PlanWeek[];
  /** Workouts done in the phase, whole or in part. */
  done: number;
  /** True once the first day of the phase has arrived. */
  started: boolean;
  /** True once the last day of the phase is behind us. */
  over: boolean;
  /** Set when the phase has already been closed with a report. */
  closedAt: string | null;
  /** The report written when the phase closed. */
  report: PhaseReport | null;
  /** What the coach said about the phase, once it was asked. */
  reviewSummary: string | null;
  /** Items of the final assessment, and how many of them were answered. */
  finalDone: number;
  finalTotal: number;
};

/**
 * One phase in full: what it asks week by week and where it stands. The id is optional
 * so the screen can open on the phase in force without knowing which one that is.
 */
export function usePhase(userId: string | undefined, phaseId: string | null) {
  const today = localDateToday();

  return useQuery<PhaseDetail | null>({
    queryKey: ['phase', userId, phaseId, today],
    enabled: Boolean(userId),
    queryFn: async () => {
      const base = supabase
        .from('programs')
        .select(
          'id, phase_number, name, goal, coach_notes, starts_on, ends_on, weeks, week_offset, status',
        );

      const { data: program, error } = phaseId
        ? await base.eq('id', phaseId).maybeSingle()
        : await base
            .in('status', ['scheduled', 'active'])
            .order('starts_on', { ascending: false })
            .limit(1)
            .maybeSingle();

      // A read that failed is not an account without a phase.
      if (error) {
        throw error;
      }

      if (!program) {
        return null;
      }

      const [workouts, schedule, sessions, report, items, review, finals] = await Promise.all([
        supabase
          .from('program_workouts')
          .select('id, program_workout_exercises(id, sets)')
          .eq('program_id', program.id),
        supabase
          .from('program_schedule')
          .select('weekday, program_workout_id')
          .eq('program_id', program.id)
          .eq('kind', 'workout'),
        supabase
          .from('sessions')
          .select('id')
          .eq('program_id', program.id)
          .in('status', ['completed', 'partial']),
        supabase
          .from('phase_reports')
          .select('created_at, report')
          .eq('program_id', program.id)
          .maybeSingle(),
        supabase
          .from('program_assessment_items')
          .select('key', { count: 'exact', head: true })
          .eq('program_id', program.id),
        supabase
          .from('phase_reviews')
          .select('coach_summary, status')
          .eq('program_id', program.id)
          .maybeSingle(),
        supabase
          .from('assessment_results')
          .select('item_key')
          .eq('program_id', program.id)
          .eq('kind', 'final')
          .not('value', 'is', null),
      ]);

      for (const part of [workouts, schedule, sessions, report, items, review, finals]) {
        if (part.error) {
          throw part.error;
        }
      }

      const exercises = (workouts.data ?? []).flatMap((workout) =>
        (workout.program_workout_exercises ?? []).map((row) => ({
          id: row.id,
          programWorkoutId: workout.id,
          sets: row.sets,
        })),
      );

      const { data: overrides, error: overridesError } = exercises.length
        ? await supabase
            .from('program_week_overrides')
            .select('program_workout_exercise_id, week_number, sets, label')
            .in(
              'program_workout_exercise_id',
              exercises.map((row) => row.id),
            )
        : { data: [], error: null };

      if (overridesError) {
        throw overridesError;
      }

      const runsPerWeek: Record<string, number> = {};

      for (const row of schedule.data ?? []) {
        if (row.program_workout_id) {
          runsPerWeek[row.program_workout_id] = (runsPerWeek[row.program_workout_id] ?? 0) + 1;
        }
      }

      return {
        id: program.id,
        number: program.phase_number,
        name: program.name,
        goal: program.goal,
        coachNotes: program.coach_notes,
        startsOn: program.starts_on,
        endsOn: program.ends_on,
        weeks: program.weeks,
        weekOffset: program.week_offset,
        status: program.status,
        current: weekInForce({
          elapsedDays: daysBetween(program.starts_on, today),
          weeks: program.weeks,
          weekOffset: program.week_offset,
        }),
        plan: planWeeks({
          weeks: program.weeks,
          exercises,
          overrides: (overrides ?? []).map((row) => ({
            programWorkoutExerciseId: row.program_workout_exercise_id,
            weekNumber: row.week_number,
            sets: row.sets,
            label: row.label,
          })),
          runsPerWeek,
        }),
        done: (sessions.data ?? []).length,
        started: daysBetween(program.starts_on, today) >= 0,
        over: daysBetween(today, program.ends_on) < 0,
        closedAt: report.data?.created_at ?? null,
        report: parseReport(report.data?.report),
        reviewSummary: review.data?.coach_summary ?? null,
        finalDone: (finals.data ?? []).length,
        finalTotal: items.count ?? 0,
      };
    },
  });
}
