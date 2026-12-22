import type { Outcome } from '@/features/phase/tally';
import { addDays, isoWeekday, phaseWeek, type LocalDate } from '@/lib/local-date';

/** One week of the phase, as the adherence chart reads it. */
export type Week = {
  /** 1-based, the way the phase counts them. */
  number: number;
  from: LocalDate;
  to: LocalDate;
  planned: number;
  /** Days of the week that were trained. */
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
  /** The weekdays that ask for a workout, or a rule that reads each date's exceptions too. */
  workoutDays: readonly number[] | ((date: LocalDate) => boolean),
  doneDates: ReadonlySet<LocalDate>,
  /** What each day came to, from the queue. Without it, a day trained is a day done. */
  outcome?: (date: LocalDate) => Outcome,
): Week[] {
  const weekdays = typeof workoutDays === 'function' ? null : new Set(workoutDays);
  const owes = (date: LocalDate) =>
    typeof workoutDays === 'function' ? workoutDays(date) : weekdays!.has(isoWeekday(date));

  return Array.from({ length: phase.weeks }, (_, index) => {
    const from = addDays(phase.startsOn, index * 7);
    const dates = Array.from({ length: 7 }, (_, day) => addDays(from, day)).filter(
      (date) => date >= phase.startsOn && date <= phase.endsOn,
    );

    return {
      number: index + 1,
      from,
      to: dates[dates.length - 1] ?? from,
      planned: dates.filter(owes).length,
      // A workout on a day that asked for none is extra, not a day of the week's count.
      done: dates.filter(
        (date) => owes(date) && (outcome ? outcome(date) === 'day' : doneDates.has(date)),
      ).length,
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
  /** The weekdays that ask for a workout, or a rule that reads each date's exceptions too. */
  workoutDays: readonly number[] | ((date: LocalDate) => boolean),
  doneDates: ReadonlySet<LocalDate>,
  limit = 400,
): number {
  const weekdays = typeof workoutDays === 'function' ? null : new Set(workoutDays);
  const owes = (date: LocalDate) =>
    typeof workoutDays === 'function' ? workoutDays(date) : weekdays!.has(isoWeekday(date));
  let count = 0;

  for (let back = 0; back < limit; back += 1) {
    const date = addDays(today, -back);

    if (doneDates.has(date)) {
      count += 1;
      continue;
    }

    if (!owes(date)) {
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
 * first comma or bracket, which is where these labels put the qualifier, and two that
 * collide keep the initial of what set them apart: "Hand grip D" and "Hand grip E".
 */
/** A spoke holds about this much before the chart starts cutting the name itself. */
const LABEL_CHARS = 13;

/** Words a cut must never end on: they promise something that was cut away. */
const DANGLING = new Set(['para', 'de', 'do', 'da', 'com', 'no', 'na', 'ou', 'e', 'em']);

/** Cuts on a word, never mid-syllable, and never leaves the cut dangling. */
function cap(name: string): string {
  const words = name.split(/\s+/);
  let out = words[0];

  for (const word of words.slice(1)) {
    if (`${out} ${word}`.length > LABEL_CHARS) {
      break;
    }
    out = `${out} ${word}`;
  }

  const kept = out.split(/\s+/);

  while (kept.length > 1 && DANGLING.has(kept[kept.length - 1].toLowerCase())) {
    kept.pop();
  }

  return kept.join(' ');
}

export function shortLabels(labels: readonly string[]): string[] {
  const bases = labels.map((label) => label.split(/[,(]/)[0].trim());
  const capped = bases.map(cap);
  const seen = new Map<string, number>();

  for (const label of capped) {
    seen.set(label, (seen.get(label) ?? 0) + 1);
  }

  // Two spokes reading the same word name nothing. What tells them apart is the word
  // the cut threw away, so that one becomes the name.
  return capped.map((label, index) => {
    if ((seen.get(label) ?? 0) < 2) {
      return label;
    }

    const rest = labels[index]
      .slice(label.length)
      .replace(/[(),]/g, ' ')
      .split(/\s+/)
      .filter((word) => word.length > 0 && !DANGLING.has(word.toLowerCase()));

    const distinct = rest.at(-1);

    return distinct ? distinct.charAt(0).toUpperCase() + distinct.slice(1) : label;
  });
}

/** Each spoke against its own ceiling, because the items are not in the same unit. */
export function normalise(
  values: readonly (number | null)[],
  ceilings: readonly number[],
): number[] {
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

/** Six spokes, so the web is a hexagon and the names still fit around it. */
export const RADAR_AXES = 6;

export type Demand = {
  exerciseId: string;
  name: string;
  short: string;
  /** What the phase asks of one set of it. */
  target: number;
  /** The best set logged so far. */
  done: number;
};

/**
 * What the phase asks of each movement against what has been done of it. This is the
 * shape of the phase while it is being lived, which is the question the assessment only
 * answers at the end.
 */
export function demandsOf(
  prescriptions: readonly { exerciseId: string; name: string; target: number }[],
  histories: readonly History[],
): Demand[] {
  const best = new Map(histories.map((history) => [history.exerciseId, history]));

  const unique = new Map<string, { exerciseId: string; name: string; target: number }>();

  for (const row of prescriptions) {
    const current = unique.get(row.exerciseId);

    if (!current || row.target > current.target) {
      unique.set(row.exerciseId, row);
    }
  }

  const seen = new Map<string, number>();

  for (const row of prescriptions) {
    seen.set(row.exerciseId, (seen.get(row.exerciseId) ?? 0) + 1);
  }

  // A radar with twenty spokes is a scribble. The phase leans on a handful of
  // movements, and those are the ones the shape is about.
  const rows = Array.from(unique.values())
    .sort((a, b) => {
      const byCount = (seen.get(b.exerciseId) ?? 0) - (seen.get(a.exerciseId) ?? 0);
      return byCount !== 0 ? byCount : a.name.localeCompare(b.name, 'pt-BR');
    })
    .slice(0, RADAR_AXES);

  const short = shortLabels(rows.map((row) => row.name));

  return rows.map((row, index) => ({
    exerciseId: row.exerciseId,
    name: row.name,
    short: short[index],
    target: row.target,
    done: best.get(row.exerciseId)?.points.at(-1)?.value ?? 0,
  }));
}

/**
 * How wide a bar should be against its slot. The ratio is of the slot, and the slot is
 * the chart divided by the number of bars, so the same ratio draws a matchstick in a
 * row of eight and half the card when there is one. These keep the bar itself at a
 * sane width whichever it is.
 */
/**
 * How many marks the axis of a count needs so each one lands on a whole number: the
 * smallest whole step that keeps it to five gaps. A ceiling of 5 split in two gaps put a
 * mark at 2.5, printed as 3.
 */
export function wholeTicks(ceiling: number): number {
  const top = Math.max(1, Math.round(ceiling));
  for (let step = 1; step <= top; step += 1) {
    if (top % step === 0 && top / step <= 5) {
      return top / step + 1;
    }
  }
  return 2;
}

export function barRatioFor(count: number): number {
  if (count <= 1) {
    return 0.12;
  }

  return count === 2 ? 0.22 : 0.35;
}

export type Pace = {
  /** Workouts the phase has asked for by the end of each week, running total. */
  planned: number[];
  /** Workouts done by then, running total. */
  done: number[];
  /** Where the running totals end. */
  total: number;
};

/**
 * The phase as a climb rather than as a row of weeks: what it has asked for by now
 * against what has been done by now. Two lines that start together and separate say
 * ahead or behind in one look, which four pairs of bars never quite do.
 */
export function paceOf(weeks: readonly Week[]): Pace {
  let planned = 0;
  let done = 0;

  const plannedLine: number[] = [];
  const doneLine: number[] = [];

  for (const week of weeks) {
    planned += week.planned;
    done += week.done;
    plannedLine.push(planned);
    doneLine.push(done);
  }

  // The lines start at the opening of the phase, where both are nothing.
  return {
    planned: [0, ...plannedLine],
    done: [0, ...doneLine],
    total: planned,
  };
}

export type LadderItem = {
  key: string;
  label: string;
  unit: string;
  exerciseId: string | null;
  slug: string;
};

export type Ladder = {
  key: string;
  /** The assessment item of the movement that holds the best reading. */
  itemKey: string;
  label: string;
  unit: 'reps' | 'seconds';
  /** The rungs the phase set, lowest first. */
  rungs: number[];
  /** The best single set so far, logged or measured. */
  current: number;
  /** The rung being climbed, or null once the last one is done. */
  next: number | null;
  /**
   * The reading came from the assessment and not from a set logged in a workout. The
   * screen says so, because a test is one maximum taken on purpose and a logged set is
   * what a workout happened to ask for.
   */
  fromTest: boolean;
};

const LADDER_SUFFIX = '_ladder';

function rungsOf(value: unknown): number[] {
  if (!Array.isArray(value)) {
    return [];
  }

  const numbers = value.filter(
    (entry): entry is number => typeof entry === 'number' && Number.isFinite(entry) && entry > 0,
  );

  return Array.from(new Set(numbers)).sort((a, b) => a - b);
}

/**
 * A goal like `pull_up_ladder: [10, 20, 30]` is a set of rungs for one movement, and
 * the reading that climbs them is the best single set of it: ten pull-ups means ten in
 * a row, not ten across the week.
 *
 * Which movements count is read from the assessment, never from a slug written here:
 * an item measures a maximum in one set, so a negative or an assisted rep, which has no
 * item, never passes for the real thing.
 */
export function ladderOf(
  goals: unknown,
  items: readonly LadderItem[],
  records: readonly Record_[],
  results: readonly { itemKey: string; value: number | null }[],
): Ladder | null {
  if (typeof goals !== 'object' || goals === null || Array.isArray(goals)) {
    return null;
  }

  const measured = new Map<string, number>();

  for (const result of results) {
    if (result.value === null) {
      continue;
    }
    measured.set(result.itemKey, Math.max(measured.get(result.itemKey) ?? 0, result.value));
  }

  const logged = new Map(records.map((record) => [record.exerciseId, record]));

  for (const [key, value] of Object.entries(goals)) {
    if (!key.endsWith(LADDER_SUFFIX)) {
      continue;
    }

    const rungs = rungsOf(value);
    const prefix = key.slice(0, -LADDER_SUFFIX.length).replaceAll('_', '-');
    const matched = items.filter(
      (item) => item.slug.includes(prefix) && (item.unit === 'reps' || item.unit === 'seconds'),
    );

    if (rungs.length === 0 || matched.length === 0) {
      continue;
    }

    let best = matched[0];
    let current = 0;
    let fromTest = false;

    for (const item of matched) {
      const record = item.exerciseId ? logged.get(item.exerciseId) : undefined;
      const tested = measured.get(item.key) ?? 0;
      const set = record && record.unit === item.unit ? record.best : 0;
      const reading = Math.max(tested, set);

      if (reading > current) {
        current = reading;
        best = item;
        // A tie goes to the logged set: it is the more recent kind of proof.
        fromTest = tested > set;
      }
    }

    return {
      key,
      itemKey: best.key,
      label: best.label,
      unit: matched[0].unit === 'seconds' ? 'seconds' : 'reps',
      rungs,
      current,
      next: rungs.find((rung) => rung > current) ?? null,
      fromTest,
    };
  }

  return null;
}

/** Workouts the phase has asked for so far, against the ones answered. */
export type Standing = {
  asked: number;
  done: number;
  /** Workouts owed right now. Zero when the phase is up to date or ahead of itself. */
  behind: number;
};

/**
 * Where the phase stands today, counting only up to today and never to the end of the
 * week: a Monday is not behind for a Friday that has not come. Today counts, because a
 * day that asks for a workout and has none is a workout owed, and it stops being owed
 * the moment it is marked.
 */
export function standingOf(input: {
  phase: Phase;
  today: LocalDate;
  /** Whether the day asks a workout of the phase, which already covers days trained. */
  asks: (date: LocalDate) => boolean;
  doneDates: ReadonlySet<LocalDate>;
}): Standing {
  const last = input.today < input.phase.endsOn ? input.today : input.phase.endsOn;
  let asked = 0;
  let done = 0;

  for (let date = input.phase.startsOn; date <= last; date = addDays(date, 1)) {
    if (input.asks(date)) {
      asked += 1;
    }

    if (input.doneDates.has(date)) {
      done += 1;
    }
  }

  return { asked, done, behind: Math.max(0, asked - done) };
}

/** A day of the phase week, as the strip reads it. */
export type PhaseDay = {
  date: LocalDate;
  /** The letter of the workout trained that day, when there was one. */
  code: string | null;
  state: 'done' | 'rest' | 'ahead';
};

/**
 * The seven days of the phase week today falls in. A day trained carries its letter, a
 * day that passed without one was a rest day, and a day still to come is left open:
 * the rhythm is a suggestion and any of those days can still answer it.
 */
export function phaseDaysOf(input: {
  phase: Phase;
  today: LocalDate;
  /** The workout marked on the day, by its letter. */
  codeOn: (date: LocalDate) => string | null;
  doneDates: ReadonlySet<LocalDate>;
}): PhaseDay[] {
  return phaseWeek(input.phase.startsOn, input.today)
    .filter((date) => date >= input.phase.startsOn && date <= input.phase.endsOn)
    .map((date) =>
      input.doneDates.has(date)
        ? { date, code: input.codeOn(date), state: 'done' as const }
        : { date, code: null, state: date < input.today ? ('rest' as const) : ('ahead' as const) },
    );
}

/**
 * The movements the bar count is about. A negative and an assisted rep are not pull-ups
 * and never enter it, which is why the list is of slugs and not of a prefix.
 */
export const BAR_SLUGS: readonly string[] = ['pull-up-pronated', 'chin-up'];

/** One prescribed exercise of a workout, as the phase wrote it. */
export type Prescription = {
  id: string;
  programWorkoutId: string;
  exerciseId: string;
  name: string;
  slug: string;
  position: number;
  sets: number | null;
  repsMin: number | null;
  repsMax: number | null;
  secondsMin: number | null;
  secondsMax: number | null;
};

/** What one week changes in one prescribed exercise. */
export type WeekOverride = {
  programWorkoutExerciseId: string;
  weekNumber: number;
  sets: number | null;
  repsMin: number | null;
  repsMax: number | null;
  secondsMin: number | null;
  secondsMax: number | null;
};

/** What a week asks of one exercise. */
export type Target = {
  sets: number | null;
  min: number | null;
  max: number | null;
  /** Null when the phase set neither reps nor seconds: the exercise is open. */
  unit: 'reps' | 'seconds' | null;
};

/**
 * The prescription as a given week asks it. An override only replaces the fields it
 * names, the way the session itself applies it: null in the override means unchanged,
 * never cleared.
 */
export function targetOf(
  base: Prescription,
  overrides: readonly WeekOverride[],
  week: number | null,
): Target {
  const override =
    week === null
      ? undefined
      : overrides.find(
          (entry) => entry.programWorkoutExerciseId === base.id && entry.weekNumber === week,
        );

  const pick = (key: 'sets' | 'repsMin' | 'repsMax' | 'secondsMin' | 'secondsMax') =>
    override?.[key] ?? base[key];

  const repsMin = pick('repsMin');
  const repsMax = pick('repsMax');
  const secondsMin = pick('secondsMin');
  const secondsMax = pick('secondsMax');

  const reps = repsMin !== null || repsMax !== null;
  const seconds = secondsMin !== null || secondsMax !== null;

  return {
    sets: pick('sets'),
    min: reps ? repsMin : seconds ? secondsMin : null,
    max: reps ? repsMax : seconds ? secondsMax : null,
    unit: reps ? 'reps' : seconds ? 'seconds' : null,
  };
}

/** Reps of the week asked of one exercise: every set at the top of its range. */
function askedReps(target: Target): number {
  const top = target.max ?? target.min;

  return target.unit === 'reps' && top !== null ? (target.sets ?? 1) * top : 0;
}

/** One session, as the bar column reads it. */
export type BarSession = {
  sessionId: string;
  date: LocalDate;
  /** The letter of the workout, for the column's label. */
  code: string | null;
  /** Reps of every set of a bar movement in the session. */
  reps: number;
  /** Sets times reps the week asked of the bar movements of that workout. */
  asked: number;
};

/**
 * Bar reps workout by workout. The total and not the best set, because this is the
 * one place the question is how much bar work the day held, and that is what the
 * prescription is written in: sets times reps.
 */
export function barSessionsOf(input: {
  sessions: readonly {
    id: string;
    date: LocalDate;
    code: string | null;
    programWorkoutId: string | null;
    weekNumber: number | null;
  }[];
  prescriptions: readonly Prescription[];
  overrides: readonly WeekOverride[];
  sets: readonly { sessionId: string; slug: string; reps: number | null }[];
}): BarSession[] {
  const bars = new Set(BAR_SLUGS);
  const logged = new Map<string, number>();

  for (const set of input.sets) {
    if (!bars.has(set.slug) || set.reps === null) {
      continue;
    }

    logged.set(set.sessionId, (logged.get(set.sessionId) ?? 0) + set.reps);
  }

  return input.sessions
    .map((session) => {
      const asked = input.prescriptions
        .filter((row) => row.programWorkoutId === session.programWorkoutId && bars.has(row.slug))
        .reduce(
          (total, row) => total + askedReps(targetOf(row, input.overrides, session.weekNumber)),
          0,
        );

      return {
        sessionId: session.id,
        date: session.date,
        code: session.code,
        reps: logged.get(session.id) ?? 0,
        asked,
      };
    })
    .filter((session) => session.reps > 0 || session.asked > 0)
    .sort((a, b) => a.date.localeCompare(b.date));
}

/** Where an exercise stands against what the week asked of it. */
export type Grade = 'below' | 'above' | 'ceiling' | 'inRange' | 'noTarget';

/**
 * The order the list reads in: what fell short first, because that is the thing to
 * answer; then what is already past the ceiling, which is what the next phase has to
 * raise; then the rest.
 */
export const GRADE_ORDER: readonly Grade[] = ['below', 'above', 'ceiling', 'inRange', 'noTarget'];

/**
 * How a session's sets of one exercise stand against the week's range. A range with
 * only one end read is that one number at both ends, and an exercise the phase left
 * open has nothing to be measured against.
 */
export function gradeOf(values: readonly number[], target: Target): Grade {
  if (target.unit === null || (target.min === null && target.max === null)) {
    return 'noTarget';
  }

  // Nothing logged reached the minimum. The screen never asks this, which drops the
  // exercises of a session that was cut short, but the answer has to be total.
  if (values.length === 0) {
    return 'below';
  }

  const min = target.min ?? (target.max as number);
  const max = target.max ?? (target.min as number);

  if (values.some((value) => value < min)) {
    return 'below';
  }

  if (values.every((value) => value >= max)) {
    return values.some((value) => value > max) ? 'above' : 'ceiling';
  }

  return 'inRange';
}

/** One exercise of the last session of a workout. */
export type HeadroomExercise = {
  exerciseId: string;
  name: string;
  grade: Grade;
  /** What each set came to, in the order they were done. */
  values: number[];
  target: Target;
};

/** The last session of one workout, exercise by exercise. */
export type Headroom = {
  workoutId: string;
  code: string;
  name: string;
  date: LocalDate;
  exercises: HeadroomExercise[];
};

/**
 * The last session of each workout against what its week asked. The last one and not an
 * average: the question is what to change next time this workout comes round, and the
 * answer is in the sets that were just done.
 */
export function headroomOf(input: {
  workouts: readonly { id: string; code: string; name: string }[];
  sessions: readonly {
    id: string;
    date: LocalDate;
    programWorkoutId: string | null;
    weekNumber: number | null;
  }[];
  prescriptions: readonly Prescription[];
  overrides: readonly WeekOverride[];
  sets: readonly { sessionId: string; exerciseId: string; value: number | null }[];
}): Headroom[] {
  const rank = new Map(GRADE_ORDER.map((grade, index) => [grade, index]));

  return input.workouts.flatMap((workout) => {
    const last = input.sessions
      .filter((session) => session.programWorkoutId === workout.id)
      .sort((a, b) => a.date.localeCompare(b.date))
      .at(-1);

    if (!last) {
      return [];
    }

    const values = new Map<string, number[]>();

    for (const set of input.sets) {
      if (set.sessionId !== last.id || set.value === null) {
        continue;
      }

      values.set(set.exerciseId, [...(values.get(set.exerciseId) ?? []), set.value]);
    }

    const exercises = input.prescriptions
      .filter((row) => row.programWorkoutId === workout.id)
      .sort((a, b) => a.position - b.position)
      .flatMap((row) => {
        const done = values.get(row.exerciseId);

        // An exercise with nothing logged was skipped, and a skipped exercise says
        // nothing about where there is room to go up.
        if (!done || done.length === 0) {
          return [];
        }

        const target = targetOf(row, input.overrides, last.weekNumber);

        return [
          {
            exerciseId: row.exerciseId,
            name: row.name,
            grade: gradeOf(done, target),
            values: done,
            target,
          },
        ];
      })
      .sort((a, b) => (rank.get(a.grade) ?? 0) - (rank.get(b.grade) ?? 0));

    return [
      {
        workoutId: workout.id,
        code: workout.code,
        name: workout.name,
        date: last.date,
        exercises,
      },
    ];
  });
}
