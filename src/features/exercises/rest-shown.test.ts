import { restShown } from './rest-shown';

describe('the rest the movement screen shows', () => {
  it("shows the week's rest from the plan", () => {
    expect(restShown({ restSeconds: 150 }, 90)).toBe(150);
  });

  it('shows none while a plan saved before rests were kept is read again', () => {
    expect(restShown({}, 90)).toBeNull();
  });

  it('keeps a line with no rest without one', () => {
    expect(restShown({ restSeconds: null }, 90)).toBeNull();
  });

  it('falls back to the base rest without a workout to go by', () => {
    expect(restShown(null, 90)).toBe(90);
  });
});
