import {
  ADJUST_STEP_SECONDS,
  adjustRest,
  extendRest,
  isClockImplausible,
  MAX_REST_SECONDS,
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

    // Two minutes in another app: the rest is long over.
    const reading = read(state, NOW + 120_000);

    expect(reading.done).toBe(true);
    expect(reading.remainingSeconds).toBe(0);
  });

  it('stops at zero instead of climbing once the rest is over', () => {
    const state = startRest(60, NOW);

    expect(read(state, NOW + 75_000).remainingSeconds).toBe(0);
    expect(read(state, NOW + 200_000).remainingSeconds).toBe(0);
    expect(read(state, NOW + 200_000).done).toBe(true);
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

describe('the longest rest', () => {
  it('extending again and again stops at the longest rest a reopened app will keep', () => {
    let state: RestState = startRest(150, NOW);

    for (let press = 0; press < 30; press += 1) {
      state = extendRest(state, 30, NOW);
    }

    expect(read(state, NOW).remainingSeconds).toBe(MAX_REST_SECONDS);
    expect(isClockImplausible(state, NOW)).toBe(false);
  });

  it('adding time stops at the same ceiling', () => {
    let state: RestState = startRest(590, NOW);

    state = adjustRest(state, 60, NOW);

    expect(read(state, NOW).remainingSeconds).toBe(MAX_REST_SECONDS);
  });
});

describe('the last second', () => {
  it('is not over until its end, so the screen and the alarm agree', () => {
    const state = startRest(60, NOW);

    expect(read(state, NOW + 59_600)).toEqual({ remainingSeconds: 1, done: false });
    expect(read(state, NOW + 60_000)).toEqual({ remainingSeconds: 0, done: true });
  });
});
