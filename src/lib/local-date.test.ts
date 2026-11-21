import {
  addDays,
  addMonths,
  calendarMonth,
  daysBetween,
  isoWeekday,
  localDateToday,
  monthKey,
  startOfMonth,
  toLocalDate,
} from './local-date';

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

describe('calendário do mês', () => {
  it('abre o mês no dia primeiro', () => {
    expect(startOfMonth('2026-03-17')).toBe('2026-03-01');
    expect(startOfMonth('2026-03-01')).toBe('2026-03-01');
  });

  it('anda de mês sem pular para o mês seguinte num mês mais curto', () => {
    expect(addMonths('2026-03-31', -1)).toBe('2026-02-28');
    expect(addMonths('2026-01-31', 1)).toBe('2026-02-28');
    expect(addMonths('2026-03-15', 1)).toBe('2026-04-15');
    expect(addMonths('2026-12-15', 1)).toBe('2027-01-15');
  });

  it('monta seis semanas inteiras começando no domingo', () => {
    const grid = calendarMonth('2026-03-17');

    expect(grid).toHaveLength(42);
    expect(isoWeekday(grid[0])).toBe(7);
    expect(grid[0]).toBe('2026-03-01');
    expect(grid.at(-1)).toBe('2026-04-11');
  });

  it('mantém a altura mesmo quando o mês começa no sábado', () => {
    const grid = calendarMonth('2026-08-10');

    expect(grid).toHaveLength(42);
    expect(grid[0]).toBe('2026-07-26');
    expect(grid).toContain('2026-08-31');
  });

  it('nomeia o mês pela chave', () => {
    expect(monthKey('2026-03-17')).toBe('2026-03');
  });
});
