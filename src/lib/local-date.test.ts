import { addDays, daysBetween, isoWeekday, localDateToday, toLocalDate } from './local-date';

describe('local date', () => {
  it('takes the day from the device calendar, not from UTC', () => {
    // 23:40 on 23/11 in São Paulo is already 02:40 on 24/11 in UTC.
    const lateNight = new Date(2026, 10, 23, 23, 40, 0);

    expect(toLocalDate(lateNight)).toBe('2026-11-23');
    expect(lateNight.toISOString().slice(0, 10)).not.toBe('2026-11-23');
  });

  it('pads the month and the day', () => {
    expect(toLocalDate(new Date(2027, 0, 5))).toBe('2027-01-05');
  });

  it('reads today from the clock it is given', () => {
    expect(localDateToday(new Date(2026, 11, 18, 6, 0, 0))).toBe('2026-12-18');
  });

  it('walks forward and backward across a month boundary', () => {
    expect(addDays('2026-11-30', 1)).toBe('2026-12-01');
    expect(addDays('2026-12-01', -1)).toBe('2026-11-30');
    expect(addDays('2026-11-23', 27)).toBe('2026-12-20');
  });

  it('counts the days of the phase', () => {
    expect(daysBetween('2026-11-23', '2026-12-18')).toBe(25);
    expect(daysBetween('2026-11-23', '2026-11-23')).toBe(0);
    expect(daysBetween('2026-12-18', '2026-11-23')).toBe(-25);
  });

  it('numbers the weekdays the way the contract does', () => {
    // 23/11/2026 is a Monday.
    expect(isoWeekday('2026-11-23')).toBe(1);
    expect(isoWeekday('2026-11-28')).toBe(6);
    expect(isoWeekday('2026-11-29')).toBe(7);
  });
});
