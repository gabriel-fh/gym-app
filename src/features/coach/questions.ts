import type { Grade, Headroom, Standing } from '@/features/progress/model';
import { strings } from '@/strings';

const MOST = 3;

/**
 * Questions worth asking today, taken from what was logged: what fell short, a workout
 * owed, what has room to go up and what the plan does next. Most pressing first.
 */
export function questionsOf(input: {
  headroom: readonly Headroom[];
  standing: Standing;
  /** The words the phase put on this week and the next, such as "leve". */
  weekLabel: string | null;
  nextWeekLabel: string | null;
}): string[] {
  const latest = [...input.headroom].sort((a, b) => b.date.localeCompare(a.date));
  const named = (grades: readonly Grade[]) =>
    latest
      .flatMap((workout) => workout.exercises)
      .find((entry) => grades.includes(entry.grade))
      // The bracket explains the movement in a list; in a question it only makes it long.
      ?.name.replace(/\s*\(.*\)$/, '');

  const below = named(['below']);
  const room = named(['above', 'ceiling']);
  const { behind } = input.standing;
  const words = strings.coach.questions;
  // The plan may write "leve" or "semana leve"; the question already says the week.
  const bare = (label: string) => label.replace(/^semana\s+/i, '').toLowerCase();

  return [
    below ? words.below.replace('%s', below) : null,
    behind === 1 ? words.missedOne : behind > 1 ? words.missed.replace('%s', String(behind)) : null,
    room ? words.room.replace('%s', room) : null,
    input.weekLabel
      ? words.afterWeek.replace('%s', bare(input.weekLabel))
      : input.nextWeekLabel
        ? words.nextWeek.replace('%s', bare(input.nextWeekLabel))
        : null,
    latest.length === 0 ? words.start : words.progress,
  ]
    .filter((question) => question !== null)
    .slice(0, MOST);
}
