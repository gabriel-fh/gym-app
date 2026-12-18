import phaseOne from '../../supabase/seed/phase-1.json';

import { programContractSchema } from './program-contract';

describe('program contract', () => {
  it('accepts the seeded Phase 1', () => {
    const result = programContractSchema.safeParse(phaseOne);
    expect(result.success).toBe(true);
  });

  it('describes Phase 1 as four weeks of three workouts starting on 18/12/2026', () => {
    const contract = programContractSchema.parse(phaseOne);

    expect(contract.program.phase_number).toBe(1);
    expect(contract.program.source).toBe('seed');
    expect(contract.program.starts_on).toBe('2026-12-18');
    expect(contract.program.weeks).toBe(4);
    expect(contract.workouts.map((workout) => workout.code)).toEqual(['A', 'B', 'C']);
    expect(contract.schedule.workouts_in_a_row).toBe(3);
    expect(contract.schedule.rest_days).toBe(1);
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

  it('rejects an exception that is not a workout day and names a workout', () => {
    const broken = structuredClone(phaseOne) as Record<string, unknown>;
    (broken.schedule as { overrides: Record<string, unknown>[] }).overrides[0].workout = 'A';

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

  it('rejects a rhythm that trains no day', () => {
    const broken = structuredClone(phaseOne) as Record<string, unknown>;
    (broken.schedule as { workouts_in_a_row: number }).workouts_in_a_row = 0;

    const result = programContractSchema.safeParse(broken);

    expect(result.success).toBe(false);
  });

  it('rejects a day outside the phase', () => {
    const broken = structuredClone(phaseOne) as Record<string, unknown>;
    (broken.schedule as { overrides: { date: string }[] }).overrides[0].date = '2027-02-10';

    const result = programContractSchema.safeParse(broken);

    expect(JSON.stringify(result.error?.issues)).toContain('2027-02-10 is outside the phase');
  });

  it('rejects an assessment day with nothing to measure', () => {
    const broken = structuredClone(phaseOne) as Record<string, unknown>;
    (broken.assessment as { items: unknown[] }).items = [];

    const result = programContractSchema.safeParse(broken);

    expect(JSON.stringify(result.error?.issues)).toContain('has no items');
  });
});
