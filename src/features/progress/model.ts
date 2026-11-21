import { addDays, isoWeekday, type LocalDate } from '@/lib/local-date';

/** One week of the phase, as the adherence chart reads it. */
export type Week = {
  /** 1-based, the way the phase counts them. */
  number: number;
  from: LocalDate;
  to: LocalDate;
  planned: number;
  done: number;
};

export type Phase = {
  startsOn: LocalDate;
  endsOn: LocalDate;
  weeks: number;
};

/**
 * Workouts done against workouts owed, week by week. A week that falls partly outside
 * the phase only counts the days inside it, so the first and last weeks are not held
 * against days the phase never asked for.
 */
export function buildWeeks(
  phase: Phase,
  workoutWeekdays: readonly number[],
  doneDates: ReadonlySet<LocalDate>,
): Week[] {
  const owed = new Set(workoutWeekdays);

  return Array.from({ length: phase.weeks }, (_, index) => {
    const from = addDays(phase.startsOn, index * 7);
    const dates = Array.from({ length: 7 }, (_, day) => addDays(from, day)).filter(
      (date) => date >= phase.startsOn && date <= phase.endsOn,
    );

    return {
      number: index + 1,
      from,
      to: dates[dates.length - 1] ?? from,
      planned: dates.filter((date) => owed.has(isoWeekday(date))).length,
      done: dates.filter((date) => doneDates.has(date)).length,
    };
  }).filter((week) => week.planned > 0 || week.done > 0);
}

/**
 * Days in a row, counting back from today, where the phase asked for a workout and got
 * one. A rest day does not break the run, because nothing was owed; today does not
 * break it either while it is still today.
 */
export function streakOf(
  today: LocalDate,
  workoutWeekdays: readonly number[],
  doneDates: ReadonlySet<LocalDate>,
  limit = 400,
): number {
  const owed = new Set(workoutWeekdays);
  let count = 0;

  for (let back = 0; back < limit; back += 1) {
    const date = addDays(today, -back);

    if (doneDates.has(date)) {
      count += 1;
      continue;
    }

    if (!owed.has(isoWeekday(date))) {
      continue;
    }

    // The day is not over yet, so an unanswered today is not yet a broken run.
    if (back === 0) {
      continue;
    }

    return count;
  }

  return count;
}

export type SetReading = {
  exerciseId: string;
  name: string;
  reps: number | null;
  seconds: number | null;
  addedLoadKg: number | null;
  at: LocalDate;
};

export type Record_ = {
  exerciseId: string;
  name: string;
  /** What the best set of this movement was measured in. */
  unit: 'reps' | 'seconds' | 'kg';
  best: number;
  at: LocalDate;
};

/**
 * The best set of each movement. A movement is measured in one thing: reps if it was
 * ever counted in reps, seconds if it was held, and the load only when it carried one
 * and nothing else was counted.
 */
export function recordsOf(sets: readonly SetReading[]): Record_[] {
  const best = new Map<string, Record_>();

  for (const set of sets) {
    const value = set.reps ?? set.seconds ?? set.addedLoadKg;

    if (value === null || value === undefined) {
      continue;
    }

    const unit: Record_['unit'] =
      set.reps !== null ? 'reps' : set.seconds !== null ? 'seconds' : 'kg';

    const current = best.get(set.exerciseId);

    if (!current || value > current.best) {
      best.set(set.exerciseId, {
        exerciseId: set.exerciseId,
        name: set.name,
        unit,
        best: value,
        at: set.at,
      });
    }
  }

  return Array.from(best.values()).sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));
}

/**
 * A spoke of the radar has room for a word, not for a sentence. The name is cut at the
 * first comma, which is where these labels put the qualifier, and two that collide keep
 * the initial of what set them apart: "Hand grip D" and "Hand grip E".
 */
export function shortLabels(labels: readonly string[]): string[] {
  const bases = labels.map((label) => label.split(',')[0].trim());
  const seen = new Map<string, number>();

  for (const base of bases) {
    seen.set(base, (seen.get(base) ?? 0) + 1);
  }

  return labels.map((label, index) => {
    const base = bases[index];

    if ((seen.get(base) ?? 0) < 2) {
      return base;
    }

    const tail = label.slice(base.length).replace(/^[,\s]+/, '');
    const last = tail.split(/\s+/).filter(Boolean).at(-1) ?? '';

    return last ? `${base} ${last.charAt(0).toUpperCase()}` : base;
  });
}

/** Each spoke against its own ceiling, because the items are not in the same unit. */
export function normalise(values: readonly (number | null)[], ceilings: readonly number[]): number[] {
  return values.map((value, index) => {
    const ceiling = ceilings[index];
    return value === null || !ceiling ? 0 : value / ceiling;
  });
}

export type HistoryPoint = {
  date: LocalDate;
  value: number;
};

export type History = {
  exerciseId: string;
  name: string;
  unit: Record_['unit'];
  /** The best set of each day the movement was trained, oldest first. */
  points: HistoryPoint[];
};

/**
 * One line per movement: the best set of each day it was trained. The best set and not
 * the total, because the total moves with how many sets the phase asked for that week,
 * and a line that rises because the plan changed is a line that says nothing about me.
 */
export function historiesOf(sets: readonly SetReading[]): History[] {
  const byExercise = new Map<string, History>();

  for (const set of sets) {
    const value = set.reps ?? set.seconds ?? set.addedLoadKg;

    if (value === null || value === undefined) {
      continue;
    }

    const unit: Record_['unit'] =
      set.reps !== null ? 'reps' : set.seconds !== null ? 'seconds' : 'kg';

    const history = byExercise.get(set.exerciseId) ?? {
      exerciseId: set.exerciseId,
      name: set.name,
      unit,
      points: [],
    };

    const existing = history.points.find((point) => point.date === set.at);

    if (!existing) {
      history.points.push({ date: set.at, value });
    } else if (value > existing.value) {
      existing.value = value;
    }

    byExercise.set(set.exerciseId, history);
  }

  return Array.from(byExercise.values())
    .map((history) => ({
      ...history,
      points: [...history.points].sort((a, b) => a.date.localeCompare(b.date)),
    }))
    .sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));
}
