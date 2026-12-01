import { restShown } from './rest-shown';

describe('the rest the movement screen shows', () => {
  it("shows the week's rest from the plan", () => {
    expect(restShown({ fromWorkout: true, planned: { restSeconds: 150 }, baseRest: 90 })).toBe(150);
  });

  it('shows none while a plan saved before rests were kept is read again', () => {
    expect(restShown({ fromWorkout: true, planned: {}, baseRest: 90 })).toBeNull();
  });

  it('shows none while the plan of the workout is not on the phone', () => {
    expect(restShown({ fromWorkout: true, planned: null, baseRest: 90 })).toBeNull();
  });

  it('keeps a line with no rest without one', () => {
    expect(
      restShown({ fromWorkout: true, planned: { restSeconds: null }, baseRest: 90 }),
    ).toBeNull();
  });

  it('falls back to the base rest without a workout to go by', () => {
    expect(restShown({ fromWorkout: false, planned: null, baseRest: 90 })).toBe(90);
  });
});
