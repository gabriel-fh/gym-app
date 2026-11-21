import { useQuery } from '@tanstack/react-query';

import { supabase } from '@/lib/supabase';
import { strings } from '@/strings';

import { normalise, shortLabels } from './model';

export type ProfileAxis = {
  key: string;
  label: string;
  short: string;
  unit: string;
  initial: number | null;
  final: number | null;
};

export type Profile = {
  axes: ProfileAxis[];
  /** Each spoke against its own ceiling, in the order of `axes`. */
  initial: number[];
  final: number[];
  hasInitial: boolean;
  hasFinal: boolean;
};

const EMPTY: Profile = { axes: [], initial: [], final: [], hasInitial: false, hasFinal: false };

/**
 * The shape of the phase: every item of the assessment, as it was measured at the start
 * and at the end. Body weight is left out on purpose, because more of it is not better
 * and a spoke that grows for the wrong reason makes the whole shape lie.
 */
export function useProfile(userId: string | undefined, programId: string | null) {
  return useQuery<Profile>({
    queryKey: ['profile', userId, programId],
    enabled: Boolean(userId && programId),
    queryFn: async () => {
      const id = programId as string;

      const [items, results] = await Promise.all([
        supabase
          .from('program_assessment_items')
          .select('key, label, unit')
          .eq('program_id', id)
          .order('position', { ascending: true }),
        supabase
          .from('assessment_results')
          .select('kind, item_key, value')
          .eq('program_id', id),
      ]);

      const rows = (items.data ?? []).filter((row) => row.key !== 'weight');

      if (rows.length === 0) {
        return EMPTY;
      }

      const read = (kind: string, key: string): number | null => {
        const found = (results.data ?? []).find(
          (row) => row.kind === kind && row.item_key === key,
        );

        return found?.value === null || found?.value === undefined ? null : Number(found.value);
      };

      const short = shortLabels(rows.map((row) => row.label));

      const axes: ProfileAxis[] = rows.map((row, index) => ({
        key: row.key,
        label: row.label,
        short: strings.progress.axisNames[row.key] ?? short[index],
        unit: row.unit,
        initial: read('initial', row.key),
        final: read('final', row.key),
      }));

      const ceilings = axes.map((axis) => Math.max(axis.initial ?? 0, axis.final ?? 0));

      return {
        axes,
        initial: normalise(
          axes.map((axis) => axis.initial),
          ceilings,
        ),
        final: normalise(
          axes.map((axis) => axis.final),
          ceilings,
        ),
        hasInitial: axes.some((axis) => axis.initial !== null),
        hasFinal: axes.some((axis) => axis.final !== null),
      };
    },
  });
}
