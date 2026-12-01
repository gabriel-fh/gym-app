import { addDays, isoWeekday, localDateToday, type LocalDate } from '@/lib/local-date';

export type QuietHours = {
  /** The hour the quiet window opens, on the clock. */
  fromHour: number;
  /** The hour it closes. Equal to `fromHour` means there is no quiet window. */
  toHour: number;
};

/**
 * Whether an hour falls inside the quiet window. The window usually wraps past
 * midnight, which is the whole point of having one.
 */
export function isQuiet(hour: number, quiet: QuietHours): boolean {
  if (quiet.fromHour === quiet.toHour) {
    return false;
  }

  return quiet.fromHour < quiet.toHour
    ? hour >= quiet.fromHour && hour < quiet.toHour
    : hour >= quiet.fromHour || hour < quiet.toHour;
}

type Input = {
  now: Date;
  hour: number;
  minute: number;
  /** ISO weekdays the phase asks for a workout on. */
  weekdays?: readonly number[];
  /** The days the queue offers a workout on. When given, they are the days that ring. */
  dates?: readonly LocalDate[];
  quiet: QuietHours;
  /** How far ahead to schedule. The app reschedules every time it opens. */
  days?: number;
};

/**
 * When the reminder should ring over the next few days: on workout days, at the hour
 * that was chosen, never inside the quiet window and never in the past. Android holds
 * only so many scheduled notifications, and a week is as far as a plan is trustworthy.
 */
export function nextReminders({
  now,
  hour,
  minute,
  weekdays = [],
  dates,
  quiet,
  days = 7,
}: Input): Date[] {
  if ((dates ? dates.length === 0 : weekdays.length === 0) || isQuiet(hour, quiet)) {
    return [];
  }

  const owed = new Set(weekdays);
  const offered = dates ? new Set(dates) : null;
  const today: LocalDate = localDateToday(now);
  const out: Date[] = [];

  for (let ahead = 0; ahead < days; ahead += 1) {
    const date = addDays(today, ahead);

    if (offered ? !offered.has(date) : !owed.has(isoWeekday(date))) {
      continue;
    }

    const [year, month, day] = date.split('-').map(Number);
    const at = new Date(year, month - 1, day, hour, minute, 0, 0);

    if (at.getTime() > now.getTime()) {
      out.push(at);
    }
  }

  return out;
}
