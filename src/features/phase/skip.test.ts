import { skipsInForce, type SkipDecision } from './skip';

const decision = (date: string, cancelled: boolean, decidedAt: string | null): SkipDecision => ({
  programId: 'p',
  date,
  cancelled,
  decidedAt,
});

describe('skips in force', () => {
  it('lays the phone over the read', () => {
    const read = [decision('2026-12-04', false, '2026-12-04T10:00:00Z')];
    const phone = [decision('2026-12-04', true, '2026-12-04T11:00:00Z')];

    expect(skipsInForce(read, phone)).toEqual([]);
  });

  it('does not bring back a decision the read has since overturned', () => {
    // Another phone took the skip back after this one skipped.
    const read = [decision('2026-12-04', true, '2026-12-04T12:00:00Z')];
    const phone = [decision('2026-12-04', false, '2026-12-04T11:00:00Z')];

    expect(skipsInForce(read, phone)).toEqual([]);
  });

  it('keeps a skip the read does not hold yet', () => {
    expect(skipsInForce([], [decision('2026-12-04', false, '2026-12-04T11:00:00Z')])).toEqual([
      { programId: 'p', date: '2026-12-04' },
    ]);
  });
});
