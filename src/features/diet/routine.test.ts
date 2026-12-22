import { plan } from './fixture';
import { dayLines, dayNotices, scheduleOf, type Reminder } from './routine';

const notices = (now: string, reminders: Reminder[] = [], silent: string[] = [], days = 1) =>
  dayNotices({
    now: new Date(now),
    today: now.slice(0, 10),
    planFor: () => plan,
    reminders,
    shoppingLogs: [],
    silent,
    days,
  }).map(
    ({ at, title }) => `${at.getHours()}:${String(at.getMinutes()).padStart(2, '0')} ${title}`,
  );

describe('the lines of a day', () => {
  const lines = (date: string, trains: boolean, reminders: Reminder[] = []) =>
    dayLines(plan, scheduleOf(plan, reminders), date, trains).map((line) => line.slot);

  it('has the dinner alone on 22/12', () => {
    expect(lines('2026-12-22', true)).toEqual(['dinner']);
  });

  it('puts the routine and the meals in the order of the clock', () => {
    expect(lines('2026-12-23', true)).toEqual([
      'wake',
      'breakfast',
      'walk',
      'lunch',
      'snack',
      'workout',
      'dinner',
      'sleep',
    ]);
  });

  it('has no workout on a day off', () => {
    expect(lines('2026-12-24', false)).not.toContain('workout');
  });

  it('follows an hour I changed, and keeps a bedtime past midnight at the end', () => {
    const changed = lines('2026-12-23', false, [
      { slot: 'walk', time: '20:00', enabled: false },
      { slot: 'sleep', time: '00:30', enabled: true },
    ]);
    expect(changed.slice(-2)).toEqual(['walk', 'sleep']);
  });
});

describe('the notices of the days ahead', () => {
  it('has the shopping and the dinner on 22/12, with the name of the dish', () => {
    expect(notices('2026-12-22T08:00:00')).toEqual([
      '9:00 Dia de compras',
      '19:30 Hora do jantar: ovos cozidos com batata-doce',
    ]);
  });

  it('rings once per line that starts on, and leaves waking up and the walk quiet', () => {
    const day = notices('2026-12-23T00:00:00');
    expect(day.map((line) => line.split(' ')[0])).toEqual([
      '6:30',
      '12:30',
      '16:00',
      '19:30',
      '22:00',
    ]);
  });

  it('rings at the hour chosen and stops when the line is off', () => {
    const at = (reminder: Reminder) =>
      notices('2026-12-22T10:00:00', [reminder]).filter((line) => line.includes('jantar'));
    expect(at({ slot: 'dinner', time: '20:15', enabled: true })[0]).toMatch(/^20:15 /);
    expect(at({ slot: 'dinner', time: '20:15', enabled: false })).toEqual([]);
  });

  it('never rings in the past, before the plan or on a silent day', () => {
    expect(notices('2026-12-22T21:00:00')).toEqual([]);
    expect(notices('2026-12-21T06:00:00')).toEqual([]);
    expect(notices('2026-12-23T00:00:00', [], ['2026-12-23'])).toEqual([]);
  });

  it('announces the shopping on Saturday at nine', () => {
    expect(notices('2026-12-23T00:00:00', [], [], 7).filter((l) => l.includes('compras'))).toEqual([
      '9:00 Dia de compras',
    ]);
  });
});
