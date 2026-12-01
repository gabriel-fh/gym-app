import { weekInForce } from '@/features/phase/model';

import {
  bestSets,
  dayFrom,
  phaseOn,
  weekOf,
  writeContext,
  type ContextInput,
  type Phase,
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
  weekly: [
    { weekday: 1, kind: 'workout', title: null, program_workout_id: 'a' },
    { weekday: 2, kind: 'workout', title: null, program_workout_id: 'b' },
    { weekday: 3, kind: 'rest', title: null, program_workout_id: null },
  ],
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

  it('says the day, the week, the grid and today with the week prescription', () => {
    const text = writeContext(base);

    expect(text).toContain('Hoje é 2026-12-01 (ter).');
    expect(text).toContain('Semana em vigor: 2 de 4.');
    expect(text).toContain(
      'Grade da semana: seg A Barra e empurrar; ter B Perna e core; qua descanso.',
    );
    expect(text).toContain('Treino de hoje: B Perna e core, prescrição da semana 2:');
    expect(text).toContain('- Agachamento livre: 4 séries, 15 a 25 reps, RIR 2, descanso 90 s');
  });

  it('takes an exception over the weekday', () => {
    const text = writeContext({
      ...base,
      exceptions: [
        {
          on_date: '2026-12-01',
          weekday: 0,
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

    expect(text).toContain('Barra 5 / ? reps');
    expect(text).toContain('2026-11-30 pain em ombro intensidade 3: pontada');
    expect(text).toContain('Não deu para ler agora: séries. Não suponha esses dados.');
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

  describe('with the workout queue', () => {
    it('names a carried workout as late and prescribes it with the week it was planned in', () => {
      // Monday 2026-12-07 (week 3) offers Tuesday 2026-12-01's B (week 2).
      const text = writeContext({
        ...base,
        today: '2026-12-07',
        queue: {
          offered: { workoutId: 'b', occurrenceDate: '2026-12-01' },
          doneToday: false,
          behind: 1,
          unknown: false,
        },
      });

      expect(text).toContain('B Perna e core (atrasado, era de 2026-12-01)');
      expect(text).toContain('prescrição da semana 2');
      expect(text).toContain('4 séries');
      expect(text).toContain('Treinos atrasados na fila: 1.');
    });

    it('says the day is done once it was trained', () => {
      const text = writeContext({
        ...base,
        queue: { offered: null, doneToday: true, behind: 0, unknown: false },
      });

      expect(text).toContain('O treino de hoje já foi feito.');
      expect(text).not.toContain('Treino de hoje:');
    });

    it('does not name a workout when the queue did not load', () => {
      const text = writeContext({
        ...base,
        queue: { offered: null, doneToday: false, behind: 0, unknown: true },
      });

      expect(text).toContain('Não afirme qual é o treino de hoje.');
    });

    it('gives no balance from a queue that did not load', () => {
      const text = writeContext({
        ...base,
        queue: { offered: null, doneToday: false, behind: 3, unknown: true },
      });

      expect(text).not.toContain('Treinos atrasados na fila');
    });
  });
});
