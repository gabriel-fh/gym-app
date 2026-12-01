import {
  barRatioFor,
  wholeTicks,
  paceOf,
  buildWeeks,
  historiesOf,
  ladderOf,
  normalise,
  recordsOf,
  shortLabels,
  streakOf,
  type LadderItem,
  type Record_,
  type SetReading,
} from './model';

const isoWeekdayOf = (date: string) => ((new Date(`${date}T12:00:00`).getDay() + 6) % 7) + 1;

const PHASE = { startsOn: '2026-11-23', endsOn: '2026-12-18', weeks: 4 };
// Monday, Tuesday, Wednesday, Thursday, Friday.
const WEEKDAYS = [1, 2, 3, 4, 5];

describe('buildWeeks', () => {
  it('counts only the days the phase actually covers', () => {
    const weeks = buildWeeks(PHASE, WEEKDAYS, new Set(['2026-11-23', '2026-11-24']));

    expect(weeks).toHaveLength(4);
    expect(weeks[0]).toMatchObject({ number: 1, from: '2026-11-23', planned: 5, done: 2 });
    // The phase ends on a Friday, so the last week owes five and not seven days of its own.
    expect(weeks[3]).toMatchObject({ number: 4, to: '2026-12-18', planned: 5, done: 0 });
  });

  it('reads the exceptions of each date and counts only the days that were owed', () => {
    // Thursday the 26th moved to a rest day, Saturday the 28th asks for a workout instead.
    const owed = (date: string) =>
      date === '2026-11-28' || (date !== '2026-11-26' && WEEKDAYS.includes(isoWeekdayOf(date)));
    const weeks = buildWeeks(PHASE, owed, new Set(['2026-11-26', '2026-11-28', '2026-11-29']));

    expect(weeks[0]).toMatchObject({ planned: 5, done: 1 });
  });

  it('leaves out a week the phase never reaches', () => {
    const short = { startsOn: '2026-11-23', endsOn: '2026-11-27', weeks: 4 };

    expect(buildWeeks(short, WEEKDAYS, new Set())).toHaveLength(1);
  });
});

describe('streakOf', () => {
  it('counts the days in a row that were owed and done', () => {
    const done = new Set(['2026-11-25', '2026-11-26', '2026-11-27']);

    expect(streakOf('2026-11-27', WEEKDAYS, done)).toBe(3);
  });

  it('does not break on a day the phase asked nothing of', () => {
    // 28 and 29 November 2026 are the Saturday and the Sunday.
    const done = new Set(['2026-11-27', '2026-11-30']);

    expect(streakOf('2026-11-30', WEEKDAYS, done)).toBe(2);
  });

  it('does not break on a today that is still open', () => {
    const done = new Set(['2026-11-25', '2026-11-26']);

    expect(streakOf('2026-11-27', WEEKDAYS, done)).toBe(2);
  });

  it('breaks on a day that was owed and never came', () => {
    const done = new Set(['2026-11-24', '2026-11-26']);

    expect(streakOf('2026-11-26', WEEKDAYS, done)).toBe(1);
  });
});

describe('recordsOf', () => {
  const set = (over: Partial<SetReading>): SetReading => ({
    exerciseId: 'a',
    name: 'Barra pronada',
    reps: null,
    seconds: null,
    addedLoadKg: null,
    at: '2026-11-23',
    ...over,
  });

  it('keeps the best set of each movement', () => {
    const records = recordsOf([
      set({ reps: 3 }),
      set({ reps: 6, at: '2026-11-25' }),
      set({ reps: 4, at: '2026-11-27' }),
    ]);

    expect(records).toHaveLength(1);
    expect(records[0]).toMatchObject({ best: 6, unit: 'reps', at: '2026-11-25' });
  });

  it('measures a held movement in seconds', () => {
    const records = recordsOf([set({ exerciseId: 'b', name: 'Prancha', seconds: 45 })]);

    expect(records[0]).toMatchObject({ unit: 'seconds', best: 45 });
  });

  it('falls back to the load only when nothing else was counted', () => {
    const records = recordsOf([
      set({ exerciseId: 'c', name: 'Peso extra', addedLoadKg: 8 }),
      set({ exerciseId: 'd', name: 'Barra com peso', reps: 5, addedLoadKg: 10 }),
    ]);

    expect(records.find((r) => r.exerciseId === 'c')).toMatchObject({ unit: 'kg', best: 8 });
    expect(records.find((r) => r.exerciseId === 'd')).toMatchObject({ unit: 'reps', best: 5 });
  });

  it('ignores a set with nothing measured in it', () => {
    expect(recordsOf([set({})])).toHaveLength(0);
  });
});

describe('shortLabels', () => {
  it('cuts the name at the qualifier', () => {
    expect(shortLabels(['Barra pronada, barra reta'])).toEqual(['Barra pronada']);
  });

  it('keeps two that would collide apart by the word that differs', () => {
    expect(shortLabels(['Hand grip, mão direita', 'Hand grip, mão esquerda'])).toEqual([
      'Direita',
      'Esquerda',
    ]);
  });

  it('leaves a name with no qualifier alone', () => {
    expect(shortLabels(['Prancha', 'Flexões'])).toEqual(['Prancha', 'Flexões']);
  });
});

describe('normalise', () => {
  it('puts each spoke against its own ceiling', () => {
    expect(normalise([5, 45], [10, 60])).toEqual([0.5, 0.75]);
  });

  it('reads a missing measurement as nothing, not as a full spoke', () => {
    expect(normalise([null, 30], [10, 60])).toEqual([0, 0.5]);
  });

  it('never divides by a ceiling of zero', () => {
    expect(normalise([0], [0])).toEqual([0]);
  });
});

describe('historiesOf', () => {
  const set = (over: Partial<SetReading>): SetReading => ({
    exerciseId: 'a',
    name: 'Barra pronada',
    reps: null,
    seconds: null,
    addedLoadKg: null,
    at: '2026-11-23',
    ...over,
  });

  it('keeps one point per day, the best set of that day', () => {
    const [history] = historiesOf([set({ reps: 2 }), set({ reps: 5 }), set({ reps: 3 })]);

    expect(history.points).toEqual([{ date: '2026-11-23', value: 5 }]);
  });

  it('puts the days in order, oldest first', () => {
    const [history] = historiesOf([
      set({ reps: 6, at: '2026-11-27' }),
      set({ reps: 2, at: '2026-11-23' }),
      set({ reps: 4, at: '2026-11-25' }),
    ]);

    expect(history.points.map((point) => point.value)).toEqual([2, 4, 6]);
  });

  it('gives each movement its own line', () => {
    const histories = historiesOf([
      set({ reps: 5 }),
      set({ exerciseId: 'b', name: 'Prancha', seconds: 40 }),
    ]);

    expect(histories).toHaveLength(2);
    expect(histories.find((h) => h.exerciseId === 'b')).toMatchObject({ unit: 'seconds' });
  });
});

describe('shortLabels, nomes longos', () => {
  it('corta numa palavra e nunca termina numa preposição', () => {
    expect(shortLabels(['Elevação lateral com mochila ou garrafas'])).toEqual(['Elevação']);
    expect(shortLabels(['Elevação de joelhos pendurado'])).toEqual(['Elevação']);
    expect(shortLabels(['Afundo para trás'])).toEqual(['Afundo']);
  });

  it('separa dois eixos que cortariam para o mesmo nome', () => {
    expect(shortLabels(['Agachamento búlgaro', 'Agachamento livre'])).toEqual(['Búlgaro', 'Livre']);
  });

  it('deixa em paz o que já cabe', () => {
    expect(shortLabels(['Chin-up (palma virada para você)'])).toEqual(['Chin-up']);
    expect(shortLabels(['Prancha'])).toEqual(['Prancha']);
  });
});

describe('wholeTicks', () => {
  it('puts every mark on a whole number', () => {
    expect(wholeTicks(5)).toBe(6);
    expect(wholeTicks(3)).toBe(4);
    expect(wholeTicks(6)).toBe(4);
    expect(wholeTicks(10)).toBe(6);
    expect(wholeTicks(7)).toBe(2);
    expect(wholeTicks(0)).toBe(2);
  });
});

describe('barRatioFor', () => {
  it('segura a largura da barra sozinha, cujo slot é a tela inteira', () => {
    expect(barRatioFor(1)).toBeLessThan(barRatioFor(4));
    expect(barRatioFor(2)).toBeLessThan(barRatioFor(4));
  });

  it('usa a mesma razão de quatro em diante, quando o slot já é estreito', () => {
    expect(barRatioFor(4)).toBe(barRatioFor(8));
  });
});

describe('paceOf', () => {
  const weeks = [
    { number: 1, from: '2026-11-23', to: '2026-11-29', planned: 5, done: 3, recovered: 0 },
    { number: 2, from: '2026-11-30', to: '2026-12-06', planned: 5, done: 5, recovered: 0 },
  ];

  it('soma semana a semana e abre as duas linhas no zero', () => {
    const pace = paceOf(weeks);

    expect(pace.planned).toEqual([0, 5, 10]);
    expect(pace.done).toEqual([0, 3, 8]);
    expect(pace.total).toBe(10);
  });

  it('devolve só o ponto de partida quando não há semana', () => {
    expect(paceOf([])).toEqual({ planned: [0], done: [0], total: 0 });
  });
});

describe('ladderOf', () => {
  const items: LadderItem[] = [
    {
      key: 'pull_up_pronated_max',
      label: 'Barra pronada, barra reta',
      unit: 'reps',
      exerciseId: 'pronada',
      slug: 'pull-up-pronated',
    },
    {
      key: 'neutral_pull_up_max',
      label: 'Barra nos pegadores do meio',
      unit: 'reps',
      exerciseId: 'neutra',
      slug: 'neutral-grip-pull-up',
    },
    {
      key: 'push_up_max',
      label: 'Flexões',
      unit: 'reps',
      exerciseId: 'flexao',
      slug: 'push-up',
    },
  ];

  const record = (exerciseId: string, best: number): Record_ => ({
    exerciseId,
    name: exerciseId,
    unit: 'reps',
    best,
    at: '2026-11-25',
  });

  it('lê os degraus em ordem e aponta o próximo acima da melhor série', () => {
    const ladder = ladderOf({ pull_up_ladder: [30, 10, 20] }, items, [record('pronada', 7)], []);

    expect(ladder).toMatchObject({ rungs: [10, 20, 30], current: 7, next: 10, unit: 'reps' });
  });

  it('fica com a melhor leitura entre a série registrada e a avaliação', () => {
    const ladder = ladderOf(
      { pull_up_ladder: [10, 20] },
      items,
      [record('pronada', 7)],
      [{ itemKey: 'neutral_pull_up_max', value: 9 }],
    );

    expect(ladder?.current).toBe(9);
    expect(ladder?.itemKey).toBe('neutral_pull_up_max');
  });

  it('não conta movimento que a avaliação não mede em uma série', () => {
    const ladder = ladderOf(
      { pull_up_ladder: [10] },
      items,
      [record('negativa', 12), record('pronada', 4)],
      [],
    );

    expect(ladder?.current).toBe(4);
  });

  it('não confunde a escada com outro movimento', () => {
    const ladder = ladderOf({ push_up_ladder: [40] }, items, [record('pronada', 7)], []);

    expect(ladder).toMatchObject({ itemKey: 'push_up_max', current: 0, next: 40 });
  });

  it('não tem próximo degrau quando o último já foi feito', () => {
    const ladder = ladderOf({ pull_up_ladder: [10, 20] }, items, [record('pronada', 22)], []);

    expect(ladder?.next).toBeNull();
  });

  it('devolve nada sem meta, sem degrau válido ou sem item que meça', () => {
    expect(ladderOf({}, items, [], [])).toBeNull();
    expect(ladderOf({ pull_up_ladder: [] }, items, [], [])).toBeNull();
    expect(ladderOf({ pull_up_ladder: ['dez'] }, items, [], [])).toBeNull();
    expect(ladderOf({ dip_ladder: [10] }, items, [], [])).toBeNull();
    expect(ladderOf(null, items, [], [])).toBeNull();
  });
});
