import { isoWeekday, type LocalDate } from '@/lib/local-date';
import type { Enums } from '@/types/database';

/**
 * Which phase governs a date and what that date asks for. Hoje, the calendar month, the
 * day sheet and the session all read the plan through here, so no two screens can
 * disagree about the same day.
 */

export type PhaseSpan = {
  id: string;
  starts_on: LocalDate;
  ends_on: LocalDate;
  status: Enums<'program_status'>;
};

/** A phase that was proposed and never taken, or set aside, never governs a day. */
const IN_FORCE: readonly Enums<'program_status'>[] = ['scheduled', 'active', 'completed'];

/** Still waiting to be run or closed. */
const OPEN: readonly Enums<'program_status'>[] = ['scheduled', 'active'];

function covers(phase: PhaseSpan, date: LocalDate): boolean {
  return phase.starts_on <= date && date <= phase.ends_on;
}

/** The phase whose dates hold this day, for the calendar. Two that overlap: the later wins. */
export function phaseOn<T extends PhaseSpan>(phases: readonly T[], date: LocalDate): T | null {
  let found: T | null = null;

  for (const phase of phases) {
    if (IN_FORCE.includes(phase.status) && covers(phase, date)) {
      if (!found || phase.starts_on > found.starts_on) {
        found = phase;
      }
    }
  }

  return found;
}

/**
 * The phase Hoje is about. The one running today first; then one whose days are over
 * but that was never closed, because closing it is the next thing to do; then the next
 * one to start.
 */
export function phaseForToday<T extends PhaseSpan>(
  phases: readonly T[],
  today: LocalDate,
): T | null {
  const open = phases.filter((phase) => OPEN.includes(phase.status));

  const running = phaseOn(open, today);
  if (running) {
    return running;
  }

  const overdue = open
    .filter((phase) => phase.ends_on < today)
    .sort((a, b) => (a.ends_on < b.ends_on ? 1 : -1))[0];
  if (overdue) {
    return overdue;
  }

  return (
    open
      .filter((phase) => phase.starts_on > today)
      .sort((a, b) => (a.starts_on < b.starts_on ? -1 : 1))[0] ?? null
  );
}

export type ScheduleEntry = {
  kind: Enums<'day_kind'>;
  title: string | null;
  notes: string | null;
  program_workout_id: string | null;
};

/** What a date asks for: an exception written for that date wins over the weekday. */
export function entryOn<
  Weekly extends ScheduleEntry & { weekday: number },
  Override extends ScheduleEntry & { on_date: LocalDate },
>(
  date: LocalDate,
  weekly: readonly Weekly[],
  overrides: readonly Override[],
): ScheduleEntry | null {
  const override = overrides.find((row) => row.on_date === date);
  if (override) {
    return override;
  }

  return weekly.find((row) => row.weekday === isoWeekday(date)) ?? null;
}

const RANK: Record<Enums<'session_status'>, number> = {
  completed: 3,
  partial: 2,
  in_progress: 1,
  discarded: 0,
};

/**
 * The session that speaks for a day that has more than one. A finished workout beats a
 * cut one, which beats one still open, and a discarded one never speaks; between equals
 * the later start wins.
 */
export function sessionOfDay<T extends { status: Enums<'session_status'>; started_at: string }>(
  sessions: readonly T[],
): T | null {
  let best: T | null = null;

  for (const session of sessions) {
    if (session.status === 'discarded') {
      continue;
    }

    if (
      !best ||
      RANK[session.status] > RANK[best.status] ||
      (RANK[session.status] === RANK[best.status] && session.started_at > best.started_at)
    ) {
      best = session;
    }
  }

  return best;
}
