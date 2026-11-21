import { formatClock, formatMinutes } from './duration';

describe('formatClock', () => {
  it('writes minutes and seconds while the hour has not come', () => {
    expect(formatClock(0)).toBe('00:00');
    expect(formatClock(59)).toBe('00:59');
    expect(formatClock(90)).toBe('01:30');
    expect(formatClock(3599)).toBe('59:59');
  });

  it('brings the hour out instead of counting past sixty minutes', () => {
    expect(formatClock(3600)).toBe('1:00:00');
    // The session that showed 247:18 before.
    expect(formatClock(247 * 60 + 18)).toBe('4:07:18');
    expect(formatClock(36_000)).toBe('10:00:00');
  });

  it('never goes negative', () => {
    expect(formatClock(-30)).toBe('00:00');
  });
});

describe('formatMinutes', () => {
  it('stays in minutes below the hour', () => {
    expect(formatMinutes(0)).toBe('0 min');
    expect(formatMinutes(48)).toBe('48 min');
  });

  it('writes the hour once there is one', () => {
    expect(formatMinutes(60)).toBe('1 h');
    expect(formatMinutes(127)).toBe('2 h 7 min');
    expect(formatMinutes(247)).toBe('4 h 7 min');
  });
});
