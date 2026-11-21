import { CALM_INTENSITY, issueSchema, needsCalmWord, wantsBodyArea } from './model';

describe('issue model', () => {
  it('asks where it hurts only for pain', () => {
    expect(wantsBodyArea('pain')).toBe(true);
    expect(wantsBodyArea('difficulty')).toBe(false);
    expect(wantsBodyArea('equipment')).toBe(false);
    expect(wantsBodyArea('other')).toBe(false);
  });

  it('says the calm word from the threshold up, and never without a number', () => {
    expect(needsCalmWord({ type: 'pain', intensity: CALM_INTENSITY - 1 })).toBe(false);
    expect(needsCalmWord({ type: 'pain', intensity: CALM_INTENSITY })).toBe(true);
    expect(needsCalmWord({ type: 'pain', intensity: 10 })).toBe(true);
    expect(needsCalmWord({ type: 'pain', intensity: null })).toBe(false);
  });

  it('never says it for a problem that is not pain', () => {
    expect(needsCalmWord({ type: 'difficulty', intensity: 9 })).toBe(false);
    expect(needsCalmWord({ type: 'equipment', intensity: 10 })).toBe(false);
  });

  it('refuses an intensity outside the scale the column allows', () => {
    expect(issueSchema.safeParse({ type: 'pain', intensity: 11 }).success).toBe(false);
    expect(issueSchema.safeParse({ type: 'pain', intensity: -1 }).success).toBe(false);
    expect(issueSchema.safeParse({ type: 'pain', intensity: 10 }).success).toBe(true);
  });

  it('fills in the fields a problem without a body leaves out', () => {
    const parsed = issueSchema.parse({ type: 'equipment' });

    expect(parsed).toEqual({ type: 'equipment', bodyArea: null, intensity: null, text: null });
  });
});
