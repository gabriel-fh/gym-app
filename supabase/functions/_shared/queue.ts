/**
 * The workouts of a phase as a queue, so a missed one is done later instead of lost.
 *
 * Each workout day of the plan is an occurrence, named by the phase and the date the plan
 * put it on. The days themselves never move: rest, recovery and assessments stay where
 * they are, and only workout days take workouts. A day offers the oldest occurrence not
 * yet done, so if Tuesday's B is missed, Wednesday offers B, Thursday the C that was
 * Wednesday's, and so on. Only a finished session (whole or cut short) takes one off the
 * queue, and skipping one is an explicit act, never the passing of a day.
 *
 * Nothing is written when a day turns: the queue is worked out from the plan and what
 * was done, the same way on every phone, so two phones never disagree and reopening the
 * app never moves anything twice.
 *
 * Shared by the app and the coach function, so it imports nothing.
 */

/** A day on the calendar of the phone, YYYY-MM-DD. */
type LocalDate = string;

type ScheduleEntry = { kind: string; program_workout_id: string | null };

/** Calendar arithmetic on the date alone, in UTC, so no clock change can move a day. */
function addDays(date: LocalDate, days: number): LocalDate {
  const [year, month, day] = date.split('-').map(Number);
  return new Date(Date.UTC(year, month - 1, day + days)).toISOString().slice(0, 10);
}

function isoWeekday(date: LocalDate): number {
  const [year, month, day] = date.split('-').map(Number);
  const weekday = new Date(Date.UTC(year, month - 1, day)).getUTCDay();
  return weekday === 0 ? 7 : weekday;
}

/** What a date asks for: an exception written for that date wins over the weekday. */
function entryOn(
  date: LocalDate,
  weekly: readonly (ScheduleEntry & { weekday: number })[],
  overrides: readonly (ScheduleEntry & { on_date: LocalDate })[],
): ScheduleEntry | null {
  return (
    overrides.find((row) => row.on_date === date) ??
    weekly.find((row) => row.weekday === isoWeekday(date)) ??
    null
  );
}

export type QueueProgram = {
  id: string;
  starts_on: LocalDate;
  ends_on: LocalDate;
  /**
   * The first day the queue holds. Workouts owed before it are not carried, so turning
   * the queue on never lands a debt from the weeks before. Null: from the first day.
   */
  queue_from?: LocalDate | null;
};

export type FinishedSession = {
  /** Breaks a tie between sessions of one day, so every read resolves them the same way. */
  id?: string;
  localDate: LocalDate;
  workoutId: string | null;
  /** The occurrence the session was started for. Null for one from before the queue. */
  occurrenceDate: LocalDate | null;
};

export type Occurrence = {
  /** The day the plan put it on: with the phase, what names it. */
  date: LocalDate;
  workoutId: string;
};

export type Offer = Occurrence & {
  /** The day it is offered on, later than its own when it was carried. */
  on: LocalDate;
};

export type Queue = {
  /** What each workout day from today on offers, in order. */
  offers: Offer[];
  /** Occurrences done, with the day each was done on. */
  done: Map<LocalDate, LocalDate>;
  /** Occurrences still to do, oldest first: the ones behind, then the ones ahead. */
  pending: Occurrence[];
  /** Of those, the ones whose own day has passed. */
  behind: Occurrence[];
  /** The ones the phase has no workout day left for: what is owed when it ends. */
  left: Occurrence[];
};

type Weekly = ScheduleEntry & { weekday: number };
type Override = ScheduleEntry & { on_date: LocalDate };

/** Every workout day of the phase, in order, with the workout the plan put on it. */
export function occurrencesOf(
  program: QueueProgram,
  weekly: readonly Weekly[],
  overrides: readonly Override[],
): Occurrence[] {
  const found: Occurrence[] = [];

  for (let date = program.starts_on; date <= program.ends_on; date = addDays(date, 1)) {
    const entry = entryOn(date, weekly, overrides);
    if (entry?.kind === 'workout' && entry.program_workout_id) {
      found.push({ date, workoutId: entry.program_workout_id });
    }
  }

  return found;
}

export function queueOf(input: {
  program: QueueProgram;
  weekly: readonly Weekly[];
  overrides: readonly Override[];
  finished: readonly FinishedSession[];
  /** Occurrences skipped on purpose, by their date. */
  skipped: readonly LocalDate[];
  today: LocalDate;
}): Queue {
  const { program, today } = input;
  const from = program.queue_from ?? program.starts_on;
  const all = occurrencesOf(program, input.weekly, input.overrides);
  const held = all.filter((occurrence) => occurrence.date >= from);
  const skipped = new Set(input.skipped);
  const done = new Map<LocalDate, LocalDate>();

  // Oldest first, then by id, so every read and every phone resolves them alike.
  const finished = [...input.finished]
    .filter((session) => session.localDate >= from)
    .sort((a, b) =>
      a.localDate !== b.localDate
        ? a.localDate < b.localDate
          ? -1
          : 1
        : (a.id ?? '') < (b.id ?? '')
          ? -1
          : (a.id ?? '') > (b.id ?? '')
            ? 1
            : 0,
    );
  const byDate = new Map(held.map((occurrence) => [occurrence.date, occurrence]));
  const inferred: FinishedSession[] = [];

  // A session that names its occurrence takes it, and before any is inferred, so the order
  // the sessions are read in never changes what is done. It names it only if the workout
  // is the one planned there and the day is not before it; otherwise it is read like one
  // from before the queue. A second session for the same occurrence is extra.
  for (const session of finished) {
    const named = session.occurrenceDate ? byDate.get(session.occurrenceDate) : undefined;
    const fits =
      named !== undefined &&
      named.date <= session.localDate &&
      (session.workoutId === null || session.workoutId === named.workoutId);

    if (named && fits) {
      if (!done.has(named.date)) {
        done.set(named.date, session.localDate);
      }
    } else {
      inferred.push(session);
    }
  }

  // From an older build, or logged after the fact without one: it stands for the oldest
  // of its workout still open on or before its day, and for nothing if there is none.
  // With no workout named either, for its own day's occurrence, else the oldest open.
  for (const session of inferred) {
    const open = (occurrence: Occurrence) =>
      occurrence.date <= session.localDate &&
      !done.has(occurrence.date) &&
      !skipped.has(occurrence.date);
    const match = session.workoutId
      ? held.find((occurrence) => occurrence.workoutId === session.workoutId && open(occurrence))
      : (held.find((occurrence) => occurrence.date === session.localDate && open(occurrence)) ??
        held.find(open));
    if (match) {
      done.set(match.date, session.localDate);
    }
  }

  const pending = held.filter(
    (occurrence) => !done.has(occurrence.date) && !skipped.has(occurrence.date),
  );

  // A day is taken once something was finished on it, today's included.
  const trained = new Set(input.finished.map((session) => session.localDate));
  const days = all
    .map((occurrence) => occurrence.date)
    .filter((date) => date >= from && date >= today && !trained.has(date));

  const offers = days.slice(0, pending.length).map((on, index) => ({ ...pending[index], on }));

  return {
    offers,
    done,
    pending,
    behind: pending.filter((occurrence) => occurrence.date < today),
    left: pending.slice(days.length),
  };
}
