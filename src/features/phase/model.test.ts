import { planWeeks, shiftEffect, shiftFor, weekInForce } from './model';

describe('planWeeks', () => {
  const exercises = [
    { id: 'barra', programWorkoutId: 'a', sets: 5 },
    { id: 'flexao', programWorkoutId: 'a', sets: 4 },
    { id: 'agachamento', programWorkoutId: 'b', sets: 3 },
  ];

  const runsPerWeek = { a: 2, b: 1 };

  it('conta as séries de cada vez que o treino roda na semana', () => {
    const weeks = planWeeks({ weeks: 1, exercises, overrides: [], runsPerWeek });

    expect(weeks).toEqual([{ number: 1, sets: 5 * 2 + 4 * 2 + 3, label: null }]);
  });

  it('usa a exceção da semana no lugar da prescrição base', () => {
    const weeks = planWeeks({
      weeks: 2,
      exercises,
      overrides: [
        { programWorkoutExerciseId: 'barra', weekNumber: 2, sets: 6, label: null },
        { programWorkoutExerciseId: 'flexao', weekNumber: 2, sets: 2, label: 'leve' },
      ],
      runsPerWeek,
    });

    expect(weeks[0].sets).toBe(21);
    expect(weeks[1]).toEqual({ number: 2, sets: 6 * 2 + 2 * 2 + 3, label: 'leve' });
  });

  it('não conta treino que a semana não roda', () => {
    const weeks = planWeeks({ weeks: 1, exercises, overrides: [], runsPerWeek: { a: 1 } });

    expect(weeks[0].sets).toBe(9);
  });
});

describe('weekInForce', () => {
  it('conta a semana pelo dia decorrido', () => {
    expect(weekInForce({ elapsedDays: 0, weeks: 4, weekOffset: 0 })).toBe(1);
    expect(weekInForce({ elapsedDays: 13, weeks: 4, weekOffset: 0 })).toBe(2);
  });

  it('anda com o deslocamento, para frente e para trás', () => {
    expect(weekInForce({ elapsedDays: 7, weeks: 4, weekOffset: 1 })).toBe(3);
    expect(weekInForce({ elapsedDays: 7, weeks: 4, weekOffset: -1 })).toBe(1);
  });

  it('não sai da fase', () => {
    expect(weekInForce({ elapsedDays: -3, weeks: 4, weekOffset: 0 })).toBe(1);
    expect(weekInForce({ elapsedDays: 90, weeks: 4, weekOffset: 0 })).toBe(4);
    expect(weekInForce({ elapsedDays: 0, weeks: 4, weekOffset: -3 })).toBe(1);
  });
});

describe('shiftFor', () => {
  it('repete tirando uma semana e adianta somando uma', () => {
    expect(shiftFor({ weekOffset: 0, weeks: 4, direction: 'repeat' })).toBe(-1);
    expect(shiftFor({ weekOffset: 0, weeks: 4, direction: 'advance' })).toBe(1);
  });

  it('devolve nada quando o deslocamento sairia da fase', () => {
    expect(shiftFor({ weekOffset: -3, weeks: 4, direction: 'repeat' })).toBeNull();
    expect(shiftFor({ weekOffset: 3, weeks: 4, direction: 'advance' })).toBeNull();
  });
});

describe('shiftEffect', () => {
  // A four-week phase of 28 days, on its tenth day: week 2.
  const base = { elapsedDays: 9, totalDays: 27, weeks: 4, weekOffset: 0 };

  it('says that repeating changes today and leaves the last week out', () => {
    expect(shiftEffect({ ...base, nextOffset: -1 })).toEqual({
      today: { before: 2, after: 1 },
      next: { from: 14, week: 2 },
      last: 3,
    });
  });

  it('says that skipping ahead runs the last week to the end', () => {
    expect(shiftEffect({ ...base, nextOffset: 1 })).toEqual({
      today: { before: 2, after: 3 },
      next: { from: 14, week: 4 },
      last: 4,
    });
  });

  it('keeps week 1 on the first week when repeating', () => {
    const effect = shiftEffect({ ...base, elapsedDays: 2, nextOffset: -1 });

    expect(effect.today).toEqual({ before: 1, after: 1 });
    expect(effect.next).toEqual({ from: 7, week: 1 });
  });

  it('has no next block in the last days of the phase', () => {
    expect(shiftEffect({ ...base, elapsedDays: 25, nextOffset: -1 }).next).toBeNull();
  });
});

describe('shiftEffect after two weeks back', () => {
  it('still leaves the last week out when skipping one of them back', () => {
    const effect = shiftEffect({
      elapsedDays: 16,
      totalDays: 27,
      weeks: 4,
      weekOffset: -2,
      nextOffset: -1,
    });

    expect(effect.last).toBe(3);
  });
});
