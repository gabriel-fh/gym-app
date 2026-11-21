import {
  ADJUST_STEP_SECONDS,
  adjustRest,
  extendRest,
  formatClock,
  isClockImplausible,
  read,
  skipRest,
  startRest,
  type RestState,
} from './rest-timer';

const NOW = 1_700_000_000_000;

describe('rest timer', () => {
  it('ends the rest at the planned instant, not after a count of ticks', () => {
    const state = startRest(90, NOW);

    expect(state.status).toBe('running');
    expect(read(state, NOW).remainingSeconds).toBe(90);
    expect(read(state, NOW + 30_000).remainingSeconds).toBe(60);
  });

  it('survives the app being away, because it reads the clock', () => {
    const state = startRest(90, NOW);

    // Two minutes in another app: the rest is long over, and by how much.
    const reading = read(state, NOW + 120_000);

    expect(reading.done).toBe(true);
    expect(reading.remainingSeconds).toBe(0);
    expect(reading.overrunSeconds).toBe(30);
  });

  it('counts up once the rest is over, so I see how long I took', () => {
    const state = startRest(60, NOW);

    expect(read(state, NOW + 75_000).overrunSeconds).toBe(15);
    expect(read(state, NOW + 200_000).overrunSeconds).toBe(140);
  });

  it('adds and removes fifteen seconds', () => {
    const state = startRest(90, NOW);

    const longer = adjustRest(state, ADJUST_STEP_SECONDS, NOW);
    expect(read(longer, NOW).remainingSeconds).toBe(105);

    const shorter = adjustRest(longer, -ADJUST_STEP_SECONDS, NOW);
    expect(read(shorter, NOW).remainingSeconds).toBe(90);
  });

  it('never pushes the end of the rest into the past', () => {
    const state = startRest(10, NOW);

    const shorter = adjustRest(state, -ADJUST_STEP_SECONDS, NOW);

    expect(read(shorter, NOW).remainingSeconds).toBe(0);
    expect(read(shorter, NOW).done).toBe(true);
  });

  it('skipping leaves no rest behind', () => {
    const state = startRest(120, NOW);

    expect(read(skipRest(), NOW + 1000).done).toBe(true);
    expect(skipRest().status).toBe('idle');
    expect(state.status).toBe('running');
  });

  it('clamps a prescription outside the usable range', () => {
    expect(read(startRest(-30, NOW), NOW).remainingSeconds).toBe(0);
    expect(read(startRest(5000, NOW), NOW).remainingSeconds).toBe(600);
  });

  it('treats a rest further out than the longest allowed as a clock that moved', () => {
    const state = startRest(120, NOW);

    expect(isClockImplausible(state, NOW)).toBe(false);

    // The device clock was set back an hour while the rest was running.
    expect(isClockImplausible(state, NOW - 3_600_000)).toBe(true);
  });

  it('a clock moved forward simply ends the rest', () => {
    const state = startRest(120, NOW);

    expect(isClockImplausible(state, NOW + 3_600_000)).toBe(false);
    expect(read(state, NOW + 3_600_000).done).toBe(true);
  });

  it('an idle timer reads as finished and ignores adjustment', () => {
    const idle: RestState = { status: 'idle' };

    expect(read(idle, NOW).done).toBe(true);
    expect(adjustRest(idle, 15, NOW)).toEqual(idle);
  });

  it('shows the face in minutes and seconds', () => {
    expect(formatClock(0)).toBe('00:00');
    expect(formatClock(9)).toBe('00:09');
    expect(formatClock(90)).toBe('01:30');
    expect(formatClock(600)).toBe('10:00');
    expect(formatClock(-5)).toBe('00:00');
  });
});

describe('extendRest', () => {
  it('buys the full time from now once the alarm has already gone off', () => {
    const state = startRest(90, NOW);
    const late = NOW + 100_000;

    // The planned end is ten seconds in the past: adjusting it would give twenty.
    expect(read(adjustRest(state, 30, late), late).remainingSeconds).toBe(20);
    expect(read(extendRest(state, 30, late), late).remainingSeconds).toBe(30);
  });

  it('pushes the end out while the rest is still running', () => {
    const state = startRest(90, NOW);

    expect(read(extendRest(state, 30, NOW + 30_000), NOW + 30_000).remainingSeconds).toBe(90);
  });

  it('leaves a rest that is not running alone', () => {
    expect(extendRest({ status: 'idle' }, 30, NOW)).toEqual({ status: 'idle' });
  });
});
