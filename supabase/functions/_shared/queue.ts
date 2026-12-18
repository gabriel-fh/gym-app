/**
 * What each day of a phase asks for. The workout is not tied to the weekday: the order of
 * the workouts and the rhythm of training and resting decide it, and both are read from
 * what was done, never from a pointer saved somewhere.
 *
 * The phase has an ordered list of workouts (A, B, C, back to A) and two numbers:
 *
 * - `workouts_in_a_row`, how many days in a row of training before a day off;
 * - `rest_days`, how many days off come after that.
 *
 * The next workout is always the one after the last one done, so marking a workout other
 * than the one asked for carries the order on from the one marked. The day off is counted
 * in days in a row, not in places of a cycle: a day that passes with nothing marked is a
 * day off and starts the count over, and when the count reaches `workouts_in_a_row` the
 * days off are asked for and then training resumes. A day off is only ever a suggestion;
 * a workout marked on one carries the count on as usual.
 *
 * Today is not a day off until it is over: with nothing marked it still asks for what it
 * was going to ask for. The days ahead are the same rules carried forward, taking it that
 * every day asked for is trained.
 *
 * Nothing is written when a day turns, so two phones never disagree and editing a day
 * that has passed reorders everything by itself.
 *
 * Shared by the app and the coach function, so it imports nothing.
 */

/** A day on the calendar of the phone, YYYY-MM-DD. */
type LocalDate = string;

/** One workout of the phase, in the order the phase puts them. */
export type CycleWorkout = {
  id: string;
  code: string;
  /** Its place in the order, from 0. */
  position: number;
};

export type QueueProgram = {
  id: string;
  starts_on: LocalDate;
  ends_on: LocalDate;
  /** The first day of the phase the days that passed are written down from. */
  queue_from?: LocalDate | null;
  /** Days in a row of training before a day off. Null: the rule by the number of workouts. */
  workouts_in_a_row?: number | null;
  /** Days off after them. Null: the rule by the number of workouts. */
  rest_days?: number | null;
};

/** A session that was finished, of this phase or of any other. */
export type FinishedSession = {
  /** Breaks a tie between sessions of one day, so every read resolves them the same way. */
  id?: string;
  localDate: LocalDate;
  workoutId: string | null;
};

/** What a day asks for. */
export type Day = {
  date: LocalDate;
  kind: 'workout' | 'rest';
  /** The workout of the day, null on a day off. */
  workoutId: string | null;
  /** The day in a row of training this one would be, 0 on a day off. */
  inARow: number;
};

/** What a day that has passed came to. */
export type PastDay =
  /** Trained. The workout is null when the session named none. */
  | { state: 'done'; workoutId: string | null }
  /** Nothing was marked, so the day was a day off. */
  | { state: 'rest' };

/** How long the phase trains and rests. */
export type Rhythm = { workoutsInARow: number; restDays: number };

export type Queue = {
  /** What each day asks for, from today (or tomorrow, if today is done) to the last day. */
  ahead: Day[];
  /** What each day that has passed came to, by date. */
  past: Map<LocalDate, PastDay>;
  /** Days in a row of training up to the last day counted. */
  inARow: number;
  /** Days off already taken of the ones owed. */
  rested: number;
  rhythm: Rhythm;
};

function addDays(date: LocalDate, days: number): LocalDate {
  const [year, month, day] = date.split('-').map(Number);
  return new Date(Date.UTC(year, month - 1, day + days)).toISOString().slice(0, 10);
}

/**
 * The rhythm of a phase that does not state one: three workouts or fewer train three days
 * and rest one; four or more train the whole list and rest two.
 */
export function rhythmOf(program: QueueProgram, workouts: number): Rhythm {
  const stated = {
    workoutsInARow: program.workouts_in_a_row ?? null,
    restDays: program.rest_days ?? null,
  };

  return {
    workoutsInARow: Math.max(1, stated.workoutsInARow ?? (workouts <= 3 ? 3 : workouts)),
    restDays: Math.max(1, stated.restDays ?? (workouts <= 3 ? 1 : 2)),
  };
}

export function queueOf(input: {
  program: QueueProgram;
  /** The workouts of the phase. Their order is the order of the sequence. */
  workouts: readonly CycleWorkout[];
  /** Every session finished, of this phase or not: the count is of the whole history. */
  finished: readonly FinishedSession[];
  today: LocalDate;
}): Queue {
  const { program, today } = input;
  const order = [...input.workouts].sort((a, b) =>
    a.position !== b.position ? a.position - b.position : a.code < b.code ? -1 : 1,
  );
  const rhythm = rhythmOf(program, order.length);
  const past = new Map<LocalDate, PastDay>();

  if (order.length === 0) {
    return { ahead: [], past, inARow: 0, rested: 0, rhythm };
  }

  const place = new Map(order.map((workout, index) => [workout.id, index]));

  // Oldest first, then by id, so every read and every phone resolves them alike.
  const finished = [...input.finished].sort((a, b) =>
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

  const byDay = new Map<LocalDate, FinishedSession[]>();
  for (const session of finished) {
    const list = byDay.get(session.localDate);
    if (list) {
      list.push(session);
    } else {
      byDay.set(session.localDate, [session]);
    }
  }

  const written = program.queue_from ?? program.starts_on;
  // The count is of days in a row, so it is read from the first day there is anything to
  // read, phases before this one included.
  const start = finished[0] && finished[0].localDate < written ? finished[0].localDate : written;

  let inARow = 0;
  let rested = 0;
  let last: string | null = null;
  let date = start;

  for (; date <= today; date = addDays(date, 1)) {
    const sessions = byDay.get(date) ?? [];

    if (sessions.length === 0) {
      // Today with nothing marked is not a day off yet: it still asks for its day.
      if (date === today) {
        break;
      }

      rested += 1;
      // A day off ends the count, and so does one that was not owed.
      if (inARow < rhythm.workoutsInARow || rested >= rhythm.restDays) {
        inARow = 0;
      }

      if (date >= written) {
        past.set(date, { state: 'rest' });
      }

      continue;
    }

    inARow += 1;
    rested = 0;

    // The order carries on from the last workout of the phase that was named, so marking
    // another one than the day asked for moves the sequence to it.
    const named = [...sessions]
      .reverse()
      .find((session) => session.workoutId && place.has(session.workoutId));
    if (named?.workoutId) {
      last = named.workoutId;
    }

    if (date >= written) {
      past.set(date, { state: 'done', workoutId: named?.workoutId ?? null });
    }
  }

  // What is asked from here on, taking it that every day asked for is trained.
  const ahead: Day[] = [];
  let index = last !== null ? (place.get(last) ?? -1) : -1;
  let row = inARow;
  let off = rested;

  for (
    let on = date > program.starts_on ? date : program.starts_on;
    on <= program.ends_on;
    on = addDays(on, 1)
  ) {
    if (row >= rhythm.workoutsInARow && off < rhythm.restDays) {
      ahead.push({ date: on, kind: 'rest', workoutId: null, inARow: 0 });
      off += 1;
      if (off >= rhythm.restDays) {
        row = 0;
      }
      continue;
    }

    index = (index + 1) % order.length;
    row += 1;
    off = 0;
    ahead.push({ date: on, kind: 'workout', workoutId: order[index].id, inARow: row });
  }

  return { ahead, past, inARow, rested, rhythm };
}
