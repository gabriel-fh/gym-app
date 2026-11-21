/**
 * The training day. It is the calendar date on the device, never derived from UTC:
 * a workout that starts at 23:40 in São Paulo belongs to that day, not to the next
 * one in London.
 */

/** A date as YYYY-MM-DD, read from the device calendar. */
export type LocalDate = string;

export function toLocalDate(date: Date): LocalDate {
  const year = date.getFullYear();
  const month = (date.getMonth() + 1).toString().padStart(2, '0');
  const day = date.getDate().toString().padStart(2, '0');

  return `${year}-${month}-${day}`;
}

export function localDateToday(now: Date = new Date()): LocalDate {
  return toLocalDate(now);
}

/** Midnight of that local date, for ordering and for date arithmetic. */
export function fromLocalDate(value: LocalDate): Date {
  const [year, month, day] = value.split('-').map(Number);
  return new Date(year, month - 1, day);
}

export function addDays(value: LocalDate, days: number): LocalDate {
  const date = fromLocalDate(value);
  date.setDate(date.getDate() + days);
  return toLocalDate(date);
}

export function daysBetween(from: LocalDate, to: LocalDate): number {
  const start = fromLocalDate(from);
  const end = fromLocalDate(to);
  // Compare at noon so a daylight saving shift cannot round the difference off.
  start.setHours(12, 0, 0, 0);
  end.setHours(12, 0, 0, 0);

  return Math.round((end.getTime() - start.getTime()) / 86_400_000);
}

/**
 * The Sunday of the week that holds this date. The program contract counts weekdays
 * the ISO way, with Monday first, but a week is read here the way a calendar prints
 * it, so the two never share a function.
 */
export function startOfWeek(value: LocalDate): LocalDate {
  return addDays(value, -(isoWeekday(value) % 7));
}

/** The seven dates of that week, Sunday first. */
export function calendarWeek(value: LocalDate): LocalDate[] {
  const sunday = startOfWeek(value);
  return Array.from({ length: 7 }, (_, index) => addDays(sunday, index));
}

/** The day of the month, for a calendar cell. */
export function dayOfMonth(value: LocalDate): number {
  return Number(value.slice(8, 10));
}

/** ISO weekday, 1 for Monday through 7 for Sunday, matching the program contract. */
export function isoWeekday(value: LocalDate): number {
  const day = fromLocalDate(value).getDay();
  return day === 0 ? 7 : day;
}
