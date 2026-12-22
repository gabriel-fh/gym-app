import { readHold } from './hold-timer';

const START = 1_700_000_000_000;

describe('a set held for time', () => {
  it('counts up in whole seconds', () => {
    expect(readHold(START, START, 30).seconds).toBe(0);
    expect(readHold(START, START + 999, 30).seconds).toBe(0);
    expect(readHold(START, START + 1_000, 30).seconds).toBe(1);
    expect(readHold(START, START + 29_900, 30).seconds).toBe(29);
  });

  it('reaches the target and keeps counting past it', () => {
    expect(readHold(START, START + 29_000, 30).reached).toBe(false);
    expect(readHold(START, START + 30_000, 30).reached).toBe(true);
    expect(readHold(START, START + 45_000, 30)).toEqual({ seconds: 45, reached: true });
  });

  it('never reaches a target it does not have', () => {
    expect(readHold(START, START + 90_000, null).reached).toBe(false);
    expect(readHold(START, START + 90_000, 0).reached).toBe(false);
  });

  it('reads zero when the clock went backwards', () => {
    expect(readHold(START, START - 5_000, 30)).toEqual({ seconds: 0, reached: false });
  });
});
