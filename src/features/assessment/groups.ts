import type { AssessmentItem } from './use-assessment';

export type AssessmentGroup = {
  /** The rest asked for after each test of the group; null when none is. */
  restAfterSeconds: number | null;
  items: AssessmentItem[];
};

/**
 * The tests in the order the phase lists them, cut where the rest changes, so the rest is
 * said once for the tests that share it. Tests that come later with the same rest open a
 * group of their own: the order they are done in is part of the measure.
 */
export function groupByRest(items: readonly AssessmentItem[]): AssessmentGroup[] {
  const groups: AssessmentGroup[] = [];

  for (const item of items) {
    const rest = item.restAfterSeconds || null;
    const last = groups[groups.length - 1];

    if (last && last.restAfterSeconds === rest) {
      last.items.push(item);
    } else {
      groups.push({ restAfterSeconds: rest, items: [item] });
    }
  }

  return groups;
}

/** "Chin-up, palma virada para você" as the test and the detail under it. */
export function splitLabel(label: string): { name: string; detail: string | null } {
  const at = label.indexOf(', ');

  return at > 0
    ? { name: label.slice(0, at), detail: label.slice(at + 2).trim() || null }
    : { name: label, detail: null };
}
