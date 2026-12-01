import phaseOne from '../../supabase/seed/phase-1.json';

import { programContractSchema } from './program-contract';

describe('program contract', () => {
  it('accepts the seeded Phase 1', () => {
    const result = programContractSchema.safeParse(phaseOne);
    expect(result.success).toBe(true);
  });

  it('describes Phase 1 as four weeks of three workouts starting on 23/11/2026', () => {
    const contract = programContractSchema.parse(phaseOne);

    expect(contract.program.phase_number).toBe(1);
    expect(contract.program.source).toBe('seed');
    expect(contract.program.starts_on).toBe('2026-11-23');
    expect(contract.program.weeks).toBe(4);
    expect(contract.workouts.map((workout) => workout.code)).toEqual(['A', 'B', 'C']);
    expect(contract.schedule.weekly).toHaveLength(7);
  });

  it('rejects a workout that names an exercise the contract never defines', () => {
    const broken = structuredClone(phaseOne) as Record<string, unknown>;
    (broken.workouts as { exercises: { exercise: string }[] }[])[0].exercises[0].exercise =
      'nao-existe';

    const result = programContractSchema.safeParse(broken);

    expect(result.success).toBe(false);
    expect(JSON.stringify(result.error?.issues)).toContain('unknown exercise nao-existe');
  });

  it('rejects a week beyond the length of the phase', () => {
    const broken = structuredClone(phaseOne) as Record<string, unknown>;
    const first = (broken.workouts as { exercises: Record<string, unknown>[] }[])[0].exercises[0];
    first.weeks = { '9': { sets: 3 } };

    const result = programContractSchema.safeParse(broken);

    expect(result.success).toBe(false);
    expect(JSON.stringify(result.error?.issues)).toContain('beyond the 4 weeks');
  });

  it('rejects a rest day that points at a workout', () => {
    const broken = structuredClone(phaseOne) as Record<string, unknown>;
    const weekly = (broken.schedule as { weekly: Record<string, unknown>[] }).weekly;
    weekly[6].workout = 'A';

    const result = programContractSchema.safeParse(broken);

    expect(result.success).toBe(false);
    expect(JSON.stringify(result.error?.issues)).toContain('only a workout day can name a workout');
  });

  it('rejects a phase that ends before it starts', () => {
    const broken = structuredClone(phaseOne) as Record<string, unknown>;
    (broken.program as Record<string, unknown>).ends_on = '2026-11-01';

    const result = programContractSchema.safeParse(broken);

    expect(result.success).toBe(false);
    expect(JSON.stringify(result.error?.issues)).toContain('cannot end before it starts');
  });

  it('rejects a rest day that claims a weekday already taken', () => {
    const broken = structuredClone(phaseOne) as Record<string, unknown>;
    const weekly = (broken.schedule as { weekly: Record<string, unknown>[] }).weekly;
    weekly[6].weekday = weekly[5].weekday;

    const result = programContractSchema.safeParse(broken);

    expect(result.success).toBe(false);
    expect(JSON.stringify(result.error?.issues)).toContain('same weekday');
  });

  it('rejects a day outside the phase', () => {
    const broken = structuredClone(phaseOne) as Record<string, unknown>;
    (broken.schedule as { overrides: { date: string }[] }).overrides[0].date = '2027-01-10';

    const result = programContractSchema.safeParse(broken);

    expect(JSON.stringify(result.error?.issues)).toContain('2027-01-10 is outside the phase');
  });

  it('rejects an assessment day with nothing to measure', () => {
    const broken = structuredClone(phaseOne) as Record<string, unknown>;
    (broken.assessment as { items: unknown[] }).items = [];

    const result = programContractSchema.safeParse(broken);

    expect(JSON.stringify(result.error?.issues)).toContain('has no items');
  });

  it('rejects a weekly assessment day with nothing to measure', () => {
    const broken = structuredClone(phaseOne) as Record<string, unknown>;
    (broken.assessment as { items: unknown[] }).items = [];
    (broken.schedule as { overrides: unknown[] }).overrides = [];
    const weekly = (broken.schedule as { weekly: { kind: string; workout?: string }[] }).weekly;
    const rest = weekly.find((entry) => entry.kind === 'rest');
    if (rest) {
      rest.kind = 'assessment';
    }

    const result = programContractSchema.safeParse(broken);

    expect(rest).toBeDefined();
    expect(JSON.stringify(result.error?.issues)).toContain('has no items');
  });

  it('rejects a workout no day of the schedule points at', () => {
    const broken = structuredClone(phaseOne) as Record<string, unknown>;
    const weekly = (broken.schedule as { weekly: { kind: string; workout?: string }[] }).weekly;
    for (const entry of weekly) {
      if (entry.workout === 'C') {
        entry.kind = 'rest';
        delete entry.workout;
      }
    }

    const result = programContractSchema.safeParse(broken);

    expect(JSON.stringify(result.error?.issues)).toContain('workout C is on no day');
  });
});
