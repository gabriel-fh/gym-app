import type { Outing } from '@/features/progress/history';
import { writeDecimal } from '@/lib/decimal';
import { strings } from '@/strings';

import { nextSet } from './actions';
import type { SessionExercise, SetLog } from './model';

/** One line of the exercise's table: a set of today beside the same set of last time. */
export type SetRow = {
  key: string;
  setNumber: number;
  side: SetLog['side'];
  /** Null while the set is still owed. */
  set: SetLog | null;
  /** What the same set was last time, already in words. */
  last: string | null;
  /** The set the footer is about to log. */
  next: boolean;
};

const LAST_UNIT: Record<Outing['unit'], string> = {
  reps: strings.session.reps,
  seconds: strings.session.seconds,
  kg: 'kg',
};

function lastText(last: Outing | null, index: number): string | null {
  const value = last?.values[index];

  if (!last || value === undefined) {
    return null;
  }

  const load = last.loads[index] ?? 0;
  const text = `${writeDecimal(value)} ${LAST_UNIT[last.unit]}`;

  return last.unit === 'kg' || load <= 0 ? text : `${text}, ${writeDecimal(load)} kg`;
}

/**
 * The sets that are in, then the ones the phase still asks for, then whatever last time
 * had beyond them. Last time comes in the order the sets were done, left before right, so
 * the two columns meet by position.
 */
export function setRows(
  exercise: SessionExercise,
  last: Outing | null,
  logging: boolean,
): SetRow[] {
  const logged = exercise.sets.length;
  const planned = (exercise.target.sets ?? 0) * (exercise.perSide ? 2 : 1);
  const total = Math.max(planned, last?.values.length ?? 0, logged + (logging ? 1 : 0));

  const rows: SetRow[] = exercise.sets.map((set, index) => ({
    key: set.id,
    setNumber: set.setNumber,
    side: set.side,
    set,
    last: lastText(last, index),
    next: false,
  }));

  let { setNumber, side } = nextSet(exercise);

  for (let index = logged; index < total; index += 1) {
    rows.push({
      key: `${setNumber}-${side ?? 'both'}`,
      setNumber,
      side,
      set: null,
      last: lastText(last, index),
      next: logging && index === logged,
    });

    if (side === 'left') {
      side = 'right';
    } else {
      setNumber += 1;
      side = side === 'right' ? 'left' : null;
    }
  }

  return rows;
}

/** "10 reps, esquerda, 5 kg, RIR 3", and "RIR?" on a set left unrated. */
export function loggedText(set: SetLog): string {
  return [
    set.reps !== null
      ? `${set.reps} ${strings.session.reps}`
      : `${set.seconds ?? 0} ${strings.session.seconds}`,
    set.side ? sideText(set.side) : null,
    set.addedLoadKg ? `${writeDecimal(set.addedLoadKg)} kg` : null,
    set.rir !== null ? `${strings.session.rirShort} ${set.rir}` : strings.session.rirMissing,
  ]
    .filter(Boolean)
    .join(', ');
}

export function sideText(side: 'left' | 'right'): string {
  return (side === 'left' ? strings.session.left : strings.session.right).toLowerCase();
}
