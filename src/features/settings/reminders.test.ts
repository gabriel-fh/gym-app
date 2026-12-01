import { isQuiet, nextReminders } from './reminders';

const QUIET = { fromHour: 22, toHour: 7 };

describe('isQuiet', () => {
  it('cobre a virada da meia-noite', () => {
    expect(isQuiet(23, QUIET)).toBe(true);
    expect(isQuiet(2, QUIET)).toBe(true);
    expect(isQuiet(7, QUIET)).toBe(false);
    expect(isQuiet(18, QUIET)).toBe(false);
  });

  it('cobre a janela que não vira o dia', () => {
    expect(isQuiet(14, { fromHour: 13, toHour: 15 })).toBe(true);
    expect(isQuiet(16, { fromHour: 13, toHour: 15 })).toBe(false);
  });

  it('não silencia nada quando as duas pontas são iguais', () => {
    expect(isQuiet(5, { fromHour: 8, toHour: 8 })).toBe(false);
  });
});

describe('nextReminders', () => {
  // Monday, 23/11/2026, 10:00 on the device clock.
  const now = new Date(2026, 10, 23, 10, 0, 0);

  it('toca só nos dias de treino, na hora escolhida', () => {
    const dates = nextReminders({
      now,
      hour: 18,
      minute: 30,
      weekdays: [1, 3, 5],
      quiet: QUIET,
      days: 7,
    });

    expect(dates.map((date) => date.getDate())).toEqual([23, 25, 27]);
    expect(dates[0].getHours()).toBe(18);
    expect(dates[0].getMinutes()).toBe(30);
  });

  it('toca nos dias que a fila oferece treino, quando eles vêm', () => {
    const dates = nextReminders({
      now,
      hour: 18,
      minute: 30,
      weekdays: [1, 3, 5],
      dates: ['2026-11-24', '2026-11-26'],
      quiet: QUIET,
      days: 7,
    });

    expect(dates.map((date) => date.getDate())).toEqual([24, 26]);
  });

  it('não agenda nada quando a fila não oferece dia', () => {
    expect(nextReminders({ now, hour: 18, minute: 30, dates: [], quiet: QUIET })).toEqual([]);
  });

  it('não agenda no passado do próprio dia', () => {
    const dates = nextReminders({
      now: new Date(2026, 10, 23, 19, 0, 0),
      hour: 18,
      minute: 30,
      weekdays: [1, 3],
      quiet: QUIET,
      days: 7,
    });

    expect(dates.map((date) => date.getDate())).toEqual([25]);
  });

  it('não agenda nada dentro do horário de silêncio', () => {
    expect(
      nextReminders({ now, hour: 23, minute: 0, weekdays: [1, 3], quiet: QUIET, days: 7 }),
    ).toEqual([]);
  });

  it('não agenda nada sem dia de treino', () => {
    expect(
      nextReminders({ now, hour: 18, minute: 30, weekdays: [], quiet: QUIET, days: 7 }),
    ).toEqual([]);
  });
});
