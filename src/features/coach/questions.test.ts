import type { Grade, Headroom } from '@/features/progress/model';

import { questionsOf } from './questions';

const workout = (date: string, exercises: [string, Grade][]): Headroom => ({
  workoutId: date,
  code: 'A',
  name: 'A',
  date,
  exercises: exercises.map(([name, grade]) => ({
    exerciseId: name,
    name,
    grade,
    values: [1],
    target: { sets: 1, min: 1, max: 1, unit: 'reps' },
  })),
});

const quiet = {
  headroom: [] as Headroom[],
  standing: { asked: 0, done: 0, behind: 0 },
  weekLabel: null,
  nextWeekLabel: null,
};

it('asks about what fell short last, the workout owed and what can go up', () => {
  expect(
    questionsOf({
      ...quiet,
      headroom: [
        workout('2026-12-10', [['Remada', 'below']]),
        workout('2026-12-16', [
          ['Barra pronada (barra reta)', 'below'],
          ['Flexão', 'ceiling'],
        ]),
      ],
      standing: { asked: 5, done: 4, behind: 1 },
      weekLabel: 'leve',
    }),
  ).toEqual([
    'Fiquei abaixo do pedido em Barra pronada. O que ajusto?',
    'Faltou um treino. Ainda encaixo nesta semana?',
    'Já dá para subir em Flexão?',
  ]);
});

it('says the week once, however the plan wrote it', () => {
  expect(questionsOf({ ...quiet, weekLabel: 'Semana leve' })[0]).toBe(
    'O que muda depois da semana leve?',
  );
  expect(questionsOf({ ...quiet, nextWeekLabel: 'Leve' })[0]).toBe('O que muda na semana leve?');
});

it('has one to ask before the first workout', () => {
  expect(questionsOf(quiet)).toEqual(['Como devo encarar os primeiros treinos da fase?']);
});
