import { entryOn, phaseForToday, phaseOn, sessionOfDay, type PhaseSpan } from './schedule';

function phase(id: string, starts: string, ends: string, status: PhaseSpan['status']): PhaseSpan {
  return { id, starts_on: starts, ends_on: ends, status };
}

const entry = (kind: 'workout' | 'rest', workout: string | null = null) => ({
  kind,
  title: null,
  notes: null,
  program_workout_id: workout,
});

describe('phaseOn', () => {
  it('finds the phase whose dates hold the day', () => {
    const phases = [
      phase('one', '2026-11-02', '2026-11-29', 'completed'),
      phase('two', '2026-11-30', '2026-12-27', 'active'),
    ];

    expect(phaseOn(phases, '2026-11-29')?.id).toBe('one');
    expect(phaseOn(phases, '2026-11-30')?.id).toBe('two');
    expect(phaseOn(phases, '2026-12-28')).toBeNull();
  });

  it('never lets a proposed or archived phase govern a day', () => {
    const phases = [
      phase('proposed', '2026-11-30', '2026-12-27', 'proposed'),
      phase('archived', '2026-11-30', '2026-12-27', 'archived'),
    ];

    expect(phaseOn(phases, '2026-12-01')).toBeNull();
  });
});

describe('phaseForToday', () => {
  it('prefers the phase running today', () => {
    const phases = [
      phase('next', '2026-12-28', '2027-01-24', 'scheduled'),
      phase('now', '2026-11-30', '2026-12-27', 'active'),
    ];

    expect(phaseForToday(phases, '2026-12-01')?.id).toBe('now');
  });

  it('keeps a finished phase that was never closed ahead of the next one', () => {
    const phases = [
      phase('next', '2026-12-10', '2027-01-06', 'scheduled'),
      phase('over', '2026-11-02', '2026-11-29', 'active'),
    ];

    expect(phaseForToday(phases, '2026-12-01')?.id).toBe('over');
  });

  it('falls back to the next phase to start', () => {
    expect(
      phaseForToday([phase('next', '2026-12-07', '2027-01-03', 'scheduled')], '2026-12-01')?.id,
    ).toBe('next');
  });

  it('ignores a closed phase', () => {
    expect(
      phaseForToday([phase('done', '2026-11-02', '2026-11-29', 'completed')], '2026-12-01'),
    ).toBeNull();
  });
});

describe('entryOn', () => {
  const weekly = [
    { ...entry('workout', 'a'), weekday: 1 },
    { ...entry('rest'), weekday: 2 },
  ];

  it('reads the weekday', () => {
    expect(entryOn('2026-11-30', weekly, [])?.program_workout_id).toBe('a');
  });

  it('lets an exception on the date win', () => {
    const overrides = [{ ...entry('rest'), on_date: '2026-11-30' }];

    expect(entryOn('2026-11-30', weekly, overrides)?.kind).toBe('rest');
  });
});

describe('sessionOfDay', () => {
  it('lets a finished workout speak for the day over a later cut one', () => {
    const picked = sessionOfDay([
      { id: 'done', status: 'completed' as const, started_at: '2026-11-30T10:00:00Z' },
      { id: 'cut', status: 'partial' as const, started_at: '2026-11-30T18:00:00Z' },
    ]);

    expect(picked?.id).toBe('done');
  });

  it('takes the later start between equals and skips discarded ones', () => {
    const picked = sessionOfDay([
      { id: 'early', status: 'partial' as const, started_at: '2026-11-30T10:00:00Z' },
      { id: 'late', status: 'partial' as const, started_at: '2026-11-30T18:00:00Z' },
      { id: 'gone', status: 'discarded' as const, started_at: '2026-11-30T20:00:00Z' },
    ]);

    expect(picked?.id).toBe('late');
  });
});
