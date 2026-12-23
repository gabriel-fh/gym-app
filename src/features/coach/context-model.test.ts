import { weekInForce } from '@/features/phase/model';

import {
  bestSets,
  dayFrom,
  lastTimes,
  notesWithoutLoadRule,
  phaseOn,
  weekOf,
  writeContext,
  type ContextInput,
  type Phase,
  type PlanRow,
  type SetRow,
} from '../../../supabase/functions/_shared/context-model';

const phase: Phase = {
  id: 'p',
  phase_number: 1,
  name: 'Fase 1: Base de barra',
  goal: 'Mais barras',
  goals: null,
  coach_notes: null,
  starts_on: '2026-11-23',
  ends_on: '2026-12-18',
  weeks: 4,
  week_offset: 0,
  status: 'active',
};

const base: ContextInput = {
  today: '2026-12-01',
  profile: null,
  phase,
  // The sequence asks for B today, the second day in a row of training.
  queue: {
    asked: { workoutId: 'b', kind: 'workout' },
    doneToday: false,
    inARow: 1,
    workoutsInARow: 3,
    restDays: 1,
    unknown: false,
  },
  exceptions: [],
  workouts: [
    { id: 'a', code: 'A', name: 'Barra e empurrar' },
    { id: 'b', code: 'B', name: 'Perna e core' },
  ],
  prescribed: [
    {
      id: 'b-1',
      position: 0,
      name: 'Agachamento livre',
      sets: 3,
      reps_min: 15,
      reps_max: 25,
      seconds_min: null,
      seconds_max: null,
      rest_seconds: 90,
      rir_target: 2,
    },
  ],
  changes: [
    { program_workout_exercise_id: 'b-1', week_number: 2, sets: 4 },
    { program_workout_exercise_id: 'b-1', week_number: 3, sets: 5 },
  ],
  sets: [],
  assessment: [{ key: 'pull', label: 'Barra', unit: 'reps' }],
  results: [{ kind: 'initial', item_key: 'pull', value: 5 }],
  sessions: [],
  issues: [
    { local_date: '2026-11-30', type: 'pain', body_area: 'ombro', intensity: 3, text: 'pontada' },
  ],
  missing: [],
};

describe('the coach context', () => {
  it('reads the week the way the app does, the shift included', () => {
    for (const offset of [-2, 0, 1]) {
      for (const day of ['2026-11-20', '2026-11-23', '2026-12-01', '2026-12-10', '2026-12-30']) {
        const shifted = { ...phase, week_offset: offset };
        const elapsed = Math.round(
          (Date.parse(`${day}T12:00:00Z`) - Date.parse('2026-11-23T12:00:00Z')) / 86_400_000,
        );

        expect(weekOf(shifted, day)).toBe(
          weekInForce({ elapsedDays: Math.max(0, elapsed), weeks: 4, weekOffset: offset }),
        );
      }
    }
  });

  it('says the day, the week, the sequence and today with the week prescription', () => {
    const text = writeContext(base);

    expect(text).toContain('Hoje é 2026-12-01 (ter).');
    expect(text).toContain('Fase 1: Base de barra, de 23/11 a 18/12, semana 2 de 4.');
    expect(text).toContain('Sequência, em ciclo: A Barra e empurrar; B Perna e core.');
    expect(text).toContain('Treino de hoje: B Perna e core, prescrição da semana 2:');
    expect(text).toContain('- Agachamento livre: 4 séries, 15-25 reps, RIR 2, descanso 90 s');
  });

  it('takes an exception over what the rhythm asks', () => {
    const text = writeContext({
      ...base,
      exceptions: [
        {
          on_date: '2026-12-01',
          kind: 'rest',
          title: 'Folga',
          program_workout_id: null,
        },
      ],
    });

    expect(text).toContain('Hoje: Folga.');
    expect(text).not.toContain('Treino de hoje');
  });

  it('keeps the assessment, the pain text and what could not be read', () => {
    const text = writeContext({ ...base, missing: ['séries'] });

    expect(text).toContain('Barra 5/? reps');
    expect(text).toContain('30/11 dor em ombro intensidade 3: pontada');
    expect(text).toContain('Não deu para ler agora: séries. Não suponha esses dados.');
  });

  it('writes days without the year, except from another season', () => {
    const text = writeContext({
      ...base,
      sets: [
        { name: 'Barra', reps: 7, seconds: null, load: null, date: '2026-11-30' },
        { name: 'Barra', reps: 3, seconds: null, load: 10, date: '2025-11-26' },
      ],
      sessions: [
        { local_date: '2026-11-30', status: 'completed', effort: 7, sleep: 3 },
        { local_date: '2026-11-29', status: 'partial', effort: null, sleep: null },
      ],
    });

    expect(text).toContain('Melhor série: Barra 7 reps (30/11); Barra 3 reps +10 kg (26/11/25).');
    expect(text).toContain('30/11 7 3; 29/11 parcial - -.');
  });

  it('keeps the best set of each movement apart by unit and by load', () => {
    const best = bestSets([
      { name: 'Barra', reps: 5, seconds: null, load: null, date: '2026-11-24' },
      { name: 'Barra', reps: 7, seconds: null, load: null, date: '2026-11-30' },
      { name: 'Barra', reps: 3, seconds: null, load: 10, date: '2026-11-26' },
      { name: 'Prancha', reps: null, seconds: 70, load: null, date: '2026-11-25' },
    ]);

    expect(best).toEqual([
      { name: 'Barra', unit: 'reps', value: 7, load: null, date: '2026-11-30' },
      { name: 'Barra', unit: 'reps', value: 3, load: 10, date: '2026-11-26' },
      { name: 'Prancha', unit: 's', value: 70, load: null, date: '2026-11-25' },
    ]);
  });

  it('speaks for the phase that covers the day, not a finished one', () => {
    const done = { ...phase, id: 'old', status: 'completed', ends_on: '2026-12-30' };
    const next = { ...phase, id: 'next', starts_on: '2026-12-19', ends_on: '2027-01-15' };

    expect(phaseOn([done, phase, next], '2026-12-01')?.id).toBe('p');
    expect(phaseOn([done, next], '2026-12-01')?.id).toBe('next');
  });
});

describe('a context read in part', () => {
  it('does not name a workout for today when the agenda did not load', () => {
    const text = writeContext({ ...base, todayUnknown: true });

    expect(text).toContain('Não deu para saber o que a agenda pede hoje.');
    expect(text).not.toContain('Treino de hoje');
  });

  it('says the numbers are the base when the week changes did not load', () => {
    const text = writeContext({ ...base, changes: [], changesUnknown: true });

    expect(text).toContain('os números abaixo são a base da fase');
    expect(text).toContain('- Agachamento livre: 3 séries');
  });

  it('takes only a date that exists', () => {
    expect(dayFrom('2026-12-01')).toBe('2026-12-01');
    expect(dayFrom('2026-02-31')).not.toBe('2026-02-31');
    expect(dayFrom('amanhã')).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });

  describe('with the rhythm', () => {
    const rhythm = {
      doneToday: false,
      inARow: 1,
      workoutsInARow: 3,
      restDays: 1,
      unknown: false,
    };

    it('names the workout the sequence asks for, with the week it falls in', () => {
      const text = writeContext({
        ...base,
        today: '2026-12-07',
        queue: { ...rhythm, asked: { workoutId: 'b', kind: 'workout' } },
      });

      expect(text).toContain('B Perna e core');
      expect(text).toContain('prescrição da semana 3');
      expect(text).toContain('5 séries');
      expect(text).toContain('3 dias seguidos de treino e 1 de descanso');
      expect(text).toContain('Dias seguidos até ontem: 1.');
    });

    it('gives the sequence in the order of the phase', () => {
      const text = writeContext({ ...base, queue: { ...rhythm, asked: null } });

      expect(text).toContain('A Barra e empurrar; B Perna e core');
    });

    it('says the day is done once it was trained', () => {
      const text = writeContext({
        ...base,
        queue: { ...rhythm, asked: null, doneToday: true },
      });

      expect(text).toContain('O treino de hoje já foi feito.');
      expect(text).not.toContain('Treino de hoje:');
    });

    it('does not name a workout when the history did not load', () => {
      const text = writeContext({
        ...base,
        queue: { ...rhythm, asked: null, unknown: true },
      });

      expect(text).toContain('Não afirme qual é o treino de hoje.');
    });
  });
});

describe('the assessment', () => {
  it('leaves out what was not measured, so it is not asked for in every answer', () => {
    const text = writeContext({
      ...base,
      assessment: [...base.assessment, { key: 'weight', label: 'Peso', unit: 'kg' }],
    });

    expect(text).toContain('Avaliação (início/fim): Barra 5/? reps.');
    expect(text).not.toContain('Peso');
    expect(writeContext({ ...base, results: [] })).not.toContain('Avaliação');
  });
});

describe('the last sets against the target', () => {
  const plan = (name: string, sets: number, min: number, max: number): PlanRow => ({
    id: name,
    workoutId: 'a',
    position: 0,
    name,
    sets,
    reps_min: min,
    reps_max: max,
    seconds_min: null,
    seconds_max: null,
    rest_seconds: null,
    rir_target: null,
  });
  const did = (name: string, date: string, reps: number[], more: Partial<SetRow> = {}): SetRow[] =>
    reps.map((value, index) => ({
      name,
      reps: value,
      seconds: null,
      load: null,
      date,
      session: date,
      setNumber: index + 1,
      side: null,
      ...more,
    }));
  const text = (input: Partial<ContextInput>) => writeContext({ ...base, ...input });

  it('does not let the rule of the phase pass for something he did', () => {
    const written = text({
      phase: { ...phase, coach_notes: 'Bateu o teto de reps em todas as séries: aumente o peso.' },
      plan: [plan('Barra', 4, 3, 5), plan('Flexão', 4, 8, 12)],
      sets: [
        ...did('Barra', '2026-11-30', [4, 4, 4, 4]),
        ...did('Flexão', '2026-11-30', [10, 10, 10, 10]),
      ],
    });

    expect(written).not.toContain('Bateu o teto');
    expect(written).toContain(
      '- Barra (4x3-5 reps): 30/11 fez 4,4,4,4: abaixo do teto de 5, manter a carga',
    );
    expect(written).toContain(
      '- Flexão (4x8-12 reps): 30/11 fez 10,10,10,10: abaixo do teto de 12, manter a carga',
    );
    expect(written).toContain('Não é hora de subir a carga em nenhum movimento.');
  });

  it('names only the movements that reached the top in every set asked for', () => {
    const written = text({
      plan: [plan('Barra', 3, 3, 5), plan('Flexão', 3, 8, 12), plan('Remada', 3, 10, 15)],
      sets: [
        ...did('Barra', '2026-11-30', [5, 5, 6]),
        ...did('Flexão', '2026-11-30', [12, 12, 11]),
        ...did('Remada', '2026-11-30', [15, 15]),
      ],
    });

    expect(written).toContain('Pode subir a carga só em: Barra. Em todos os outros, manter.');
    expect(written).toContain('Remada (3x10-15 reps): 30/11 fez 15,15: só 2 de 3 séries, manter');
  });

  it('counts a set done on both sides once, by the weaker side', () => {
    const sides = [
      ...did('Búlgaro', '2026-11-30', [12, 12, 12], { side: 'left' }),
      ...did('Búlgaro', '2026-11-30', [12, 11, 12], { side: 'right' }),
    ];

    expect(lastTimes([plan('Búlgaro', 4, 8, 12)], [], phase, sides)).toMatchObject([
      { values: [12, 11, 12], atTop: false },
    ]);
  });

  it('reads the newest day whatever order the sets came in', () => {
    const sets = [
      ...did('Barra', '2026-11-28', [5, 5, 5]),
      ...did('Barra', '2026-11-30', [3, 3, 3]),
      ...did('Barra', '2026-11-26', [5, 5, 5]),
    ];

    expect(lastTimes([plan('Barra', 3, 3, 5)], [], phase, sets)).toMatchObject([
      { date: '2026-11-30', values: [3, 3, 3], atTop: false },
    ]);
  });

  it('asks for the sets of the week the day was in', () => {
    const light = [{ program_workout_exercise_id: 'Barra', week_number: 2, sets: 2 }];
    const sets = did('Barra', '2026-11-30', [5, 5]);

    expect(lastTimes([plan('Barra', 4, 3, 5)], light, phase, sets)[0].atTop).toBe(true);
    expect(lastTimes([plan('Barra', 4, 3, 5)], [], phase, sets)[0].atTop).toBe(false);
  });

  it('measures a hold in seconds, and shows the load', () => {
    const hold = { ...plan('Prancha', 2, 0, 0), reps_min: null, reps_max: null };
    const written = text({
      plan: [{ ...hold, seconds_min: 45, seconds_max: 60 }, plan('Remada', 2, 10, 15)],
      sets: [
        ...did('Prancha', '2026-11-30', [0, 0], { reps: null, seconds: 60 }),
        ...did('Remada', '2026-11-30', [12, 10], { load: 8 }),
      ],
    });

    expect(written).toContain('- Prancha (2x45-60 s): 30/11 fez 60,60 s: chegou ao teto');
    expect(written).toContain('- Remada (2x10-15 reps): 30/11 fez 12,10 +8 kg: abaixo do teto');
    expect(written).toContain('Pode subir a carga só em: Prancha.');
  });

  it('does not say again a best set the last time already shows', () => {
    const written = text({
      plan: [plan('Barra', 2, 3, 5)],
      sets: [
        ...did('Barra', '2026-11-30', [4, 4]),
        ...did('Pendurado', '2026-11-30', [0], { reps: null, seconds: 35 }),
      ],
    });

    expect(written).toContain('Melhor série: Pendurado 35 s (30/11).');
  });

  it('puts the last time and what to do with the load beside today, once', () => {
    const today = { ...plan('Agachamento livre', 3, 15, 25), id: 'b-1', workoutId: 'b' };
    const written = text({
      plan: [today, { ...plan('Remada', 3, 10, 15), rest_seconds: 90 }],
      prescribed: [today, { ...plan('Stiff', 3, 10, 15), position: 1 }],
      changes: [],
      sets: [
        ...did('Agachamento livre', '2026-11-30', [20, 20, 20]),
        ...did('Remada', '2026-11-30', [10, 10, 10]),
      ],
    });

    expect(written).toContain(
      '- Agachamento livre: 3 séries, 15-25 reps. Em 30/11 fez 20,20,20: abaixo do teto de 25, manter a carga',
    );
    expect(written).toContain('- Stiff: 3 séries, 10-15 reps. Ainda sem registro');
    expect(written).toContain('Outros movimentos da fase, última vez:');
    expect(written).toContain('- Remada (3x10-15 reps, descanso 90 s): 30/11');
    expect(written.match(/Agachamento livre/g)).toHaveLength(1);
  });

  it('does not say a movement was never done when the sets did not load', () => {
    const today = plan('Stiff', 3, 10, 15);
    const written = text({ plan: [today], prescribed: [today], missing: ['séries'] });

    expect(written).not.toContain('Ainda sem registro');
  });

  it('takes only the load rule out of the notes of the phase', () => {
    expect(
      notesWithoutLoadRule(
        'Pare 1 rep antes da falha. Bateu o teto de reps: aumente o peso. Dor é sinal para parar.',
      ),
    ).toBe('Pare 1 rep antes da falha. Dor é sinal para parar.');
    expect(notesWithoutLoadRule('Aumente o peso devagar.')).toBe('Aumente o peso devagar.');
  });

  it('says nothing about the top when the week changes or the sets did not load', () => {
    const sets = did('Barra', '2026-11-30', [5, 5]);

    expect(text({ plan: [plan('Barra', 2, 3, 5)], sets, changesUnknown: true })).not.toContain(
      'teto',
    );
    expect(text({ plan: [plan('Barra', 2, 3, 5)], sets: [] })).not.toContain('teto');
  });
});
