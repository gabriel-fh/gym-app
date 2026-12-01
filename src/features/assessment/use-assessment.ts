import { useQuery } from '@tanstack/react-query';

import type { LocalDate } from '@/lib/local-date';
import { supabase } from '@/lib/supabase';
import { rememberVersions, versionOf } from '@/lib/sync-queue';
import type { Enums } from '@/types/database';

export type AssessmentItem = {
  key: string;
  label: string;
  /** As the column stores it: `reps`, `seconds`, `kg`. */
  unit: string;
  restAfterSeconds: number | null;
  /** What was measured, when it already was. */
  value: number | null;
};

export type Assessment = {
  programId: string;
  kind: Enums<'assessment_kind'>;
  dueOn: LocalDate;
  rules: string | null;
  items: AssessmentItem[];
  done: number;
};

/**
 * The measurements a phase opens and closes with. The items hang off the phase rather
 * than off one assessment, because the initial and the final run the same list: the
 * whole point is that the two are comparable.
 */
export function useAssessment(
  userId: string | undefined,
  programId: string | null,
  kind: Enums<'assessment_kind'> | null,
) {
  return useQuery<Assessment | null>({
    queryKey: ['assessment', userId, programId, kind],
    enabled: Boolean(userId && programId && kind),
    queryFn: async () => {
      const id = programId as string;
      const which = kind as Enums<'assessment_kind'>;

      const [assessment, items, results] = await Promise.all([
        supabase
          .from('program_assessments')
          .select('kind, due_on, rules')
          .eq('program_id', id)
          .eq('kind', which)
          .maybeSingle(),
        supabase
          .from('program_assessment_items')
          .select('key, label, unit, rest_after_seconds')
          .eq('program_id', id)
          .order('position', { ascending: true }),
        supabase
          .from('assessment_results')
          // Every column, so the version comes along once the server has one.
          .select('*')
          .eq('program_id', id)
          .eq('kind', which),
      ]);

      // A failed read is not a phase without an assessment: it is retried, and the screen
      // says it could not load instead of saying there is nothing to measure.
      for (const part of [assessment, items, results]) {
        if (part.error) {
          throw part.error;
        }
      }

      if (!assessment.data) {
        return null;
      }

      rememberVersions(
        'assessment_results',
        (results.data ?? []).map((row) => ({
          rowId: `${id}:${which}:${row.item_key}`,
          version: versionOf(row),
        })),
      );

      const byKey = new Map((results.data ?? []).map((row) => [row.item_key, row.value]));

      const list: AssessmentItem[] = (items.data ?? []).map((row) => {
        const value = byKey.get(row.key);

        return {
          key: row.key,
          label: row.label,
          unit: row.unit,
          restAfterSeconds: row.rest_after_seconds,
          value: value === undefined || value === null ? null : Number(value),
        };
      });

      return {
        programId: id,
        kind: which,
        dueOn: assessment.data.due_on,
        rules: assessment.data.rules,
        items: list,
        done: list.filter((item) => item.value !== null).length,
      };
    },
  });
}
