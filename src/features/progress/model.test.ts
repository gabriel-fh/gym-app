import {
  barSessionsOf,
  buildWeeks,
  gradeOf,
  headroomOf,
  ladderOf,
  phaseDaysOf,
  recordsOf,
  shortLabels,
  standingOf,
  targetOf,
  type LadderItem,
  type Prescription,
  type Record_,
  type SetReading,
  type Target,
  type WeekOverride,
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

describe('standingOf', () => {
  // A three week phase that asks for a workout every day but Sunday.
  const phase = { startsOn: '2026-12-07', endsOn: '2026-12-27', weeks: 3 };
  const asks = (date: string) => isoWeekdayOf(date) !== 7;

  it('counts only up to today, never to the end of the week', () => {
    // Wednesday. Monday, Tuesday and Wednesday are owed; Thursday on is not yet.
    const standing = standingOf({
      phase,
      today: '2026-12-09',
      asks,
      doneDates: new Set(['2026-12-07', '2026-12-08', '2026-12-09']),
    });

    expect(standing).toEqual({ asked: 3, done: 3, behind: 0 });
  });

  it('counts today itself, because a day owed and unanswered is a workout owed', () => {
    const standing = standingOf({
      phase,
      today: '2026-12-09',
      asks,
      doneDates: new Set(['2026-12-07', '2026-12-08']),
    });

    expect(standing).toEqual({ asked: 3, done: 2, behind: 1 });
  });

  it('leaves a rest day out of the count', () => {
    // Sunday the 13th asks for nothing, so six days of the week are owed.
    const standing = standingOf({
      phase,
      today: '2026-12-13',
      asks,
      doneDates: new Set([
        '2026-12-07',
        '2026-12-08',
        '2026-12-09',
        '2026-12-10',
        '2026-12-11',
        '2026-12-12',
      ]),
    });

    expect(standing).toEqual({ asked: 6, done: 6, behind: 0 });
  });

  it('stops at the end of the phase and is never behind before it starts', () => {
    expect(standingOf({ phase, today: '2026-12-01', asks, doneDates: new Set() })).toEqual({
      asked: 0,
      done: 0,
      behind: 0,
    });

    const after = standingOf({ phase, today: '2027-01-10', asks, doneDates: new Set() });

    expect(after.asked).toBe(18);
  });

  it('is never behind when more was done than the phase asked', () => {
    const standing = standingOf({
      phase,
      today: '2026-12-08',
      asks: () => true,
      doneDates: new Set(['2026-12-07', '2026-12-08']),
    });

    expect(standing).toEqual({ asked: 2, done: 2, behind: 0 });
  });
});

describe('phaseDaysOf', () => {
  const phase = { startsOn: '2026-12-07', endsOn: '2026-12-27', weeks: 3 };

  it('carries the letter of a day trained or asked for, and empties the days off', () => {
    const days = phaseDaysOf({
      phase,
      today: '2026-12-09',
      codeOn: () => 'A',
      askedOn: (date) => (date === '2026-12-13' ? null : 'B'),
      doneDates: new Set(['2026-12-07']),
    });

    expect(days).toHaveLength(7);
    expect(days[0]).toEqual({ date: '2026-12-07', code: 'A', state: 'done', done: true });
    expect(days[1]).toEqual({ date: '2026-12-08', code: null, state: 'rest', done: false });
    expect(days[2]).toEqual({ date: '2026-12-09', code: 'B', state: 'today', done: false });
    expect(days[3]).toEqual({ date: '2026-12-10', code: 'B', state: 'planned', done: false });
    expect(days[6]).toEqual({ date: '2026-12-13', code: null, state: 'rest', done: false });
  });

  it('keeps today as today once it is trained, with the letter that was marked', () => {
    const days = phaseDaysOf({
      phase,
      today: '2026-12-09',
      codeOn: () => 'C',
      askedOn: () => 'B',
      doneDates: new Set(['2026-12-09']),
    });

    expect(days[2]).toEqual({ date: '2026-12-09', code: 'C', state: 'today', done: true });
  });

  it('never runs past the end of the phase', () => {
    const days = phaseDaysOf({
      phase,
      today: '2026-12-26',
      codeOn: () => null,
      askedOn: () => null,
      doneDates: new Set(),
    });

    expect(days.map((day) => day.date)).toEqual([
      '2026-12-21',
      '2026-12-22',
      '2026-12-23',
      '2026-12-24',
      '2026-12-25',
      '2026-12-26',
      '2026-12-27',
    ]);
  });
});

describe('targetOf', () => {
  const base: Prescription = {
    id: 'pwe-1',
    programWorkoutId: 'a',
    exerciseId: 'pronada',
    name: 'Barra pronada',
    slug: 'pull-up-pronated',
    position: 0,
    sets: 4,
    repsMin: 4,
    repsMax: 6,
    secondsMin: null,
    secondsMax: null,
  };

  const override: WeekOverride = {
    programWorkoutExerciseId: 'pwe-1',
    weekNumber: 3,
    sets: 5,
    repsMin: null,
    repsMax: null,
    secondsMin: null,
    secondsMax: null,
  };

  it('reads the phase when no week changes it', () => {
    expect(targetOf(base, [override], 2)).toEqual({ sets: 4, min: 4, max: 6, unit: 'reps' });
  });

  it('replaces only the fields the week names', () => {
    expect(targetOf(base, [override], 3)).toEqual({ sets: 5, min: 4, max: 6, unit: 'reps' });
  });

  it('reads seconds when the phase set no reps, and nothing when it set neither', () => {
    const hold = { ...base, repsMin: null, repsMax: null, secondsMin: 20, secondsMax: 30 };

    expect(targetOf(hold, [], null)).toMatchObject({ min: 20, max: 30, unit: 'seconds' });
    expect(targetOf({ ...hold, secondsMin: null, secondsMax: null }, [], null)).toMatchObject({
      min: null,
      max: null,
      unit: null,
    });
  });
});

describe('gradeOf', () => {
  const range = (min: number | null, max: number | null): Target => ({
    sets: 3,
    min,
    max,
    unit: min === null && max === null ? null : 'reps',
  });

  it('is above when every set reached the ceiling and one passed it', () => {
    expect(gradeOf([6, 7, 6], range(4, 6))).toBe('above');
  });

  it('is at the ceiling when every set is exactly the most asked', () => {
    expect(gradeOf([6, 6, 6], range(4, 6))).toBe('ceiling');
  });

  it('is in range when nothing fell short and something is still under the ceiling', () => {
    expect(gradeOf([6, 5, 4], range(4, 6))).toBe('inRange');
  });

  it('is below when any single set fell under the minimum', () => {
    expect(gradeOf([6, 6, 3], range(4, 6))).toBe('below');
  });

  it('has no target when the phase set neither reps nor seconds', () => {
    expect(gradeOf([12], range(null, null))).toBe('noTarget');
  });

  it('reads a range with one end as that number at both ends', () => {
    expect(gradeOf([8, 8], range(null, 8))).toBe('ceiling');
    expect(gradeOf([8, 7], range(8, null))).toBe('below');
  });

  it('is below when nothing was logged at all', () => {
    expect(gradeOf([], range(4, 6))).toBe('below');
  });
});

describe('headroomOf', () => {
  const workouts = [
    { id: 'a', code: 'A', name: 'Puxar' },
    { id: 'b', code: 'B', name: 'Empurrar' },
  ];

  const prescription = (over: Partial<Prescription>): Prescription => ({
    id: 'pwe',
    programWorkoutId: 'a',
    exerciseId: 'ex',
    name: 'Exercício',
    slug: 'slug',
    position: 0,
    sets: 3,
    repsMin: 4,
    repsMax: 6,
    secondsMin: null,
    secondsMax: null,
    ...over,
  });

  const prescriptions = [
    prescription({ id: 'p1', exerciseId: 'pronada', name: 'Barra pronada', position: 0 }),
    prescription({ id: 'p2', exerciseId: 'flexao', name: 'Flexão', position: 1 }),
    prescription({ id: 'p3', exerciseId: 'remada', name: 'Remada', position: 2 }),
    prescription({
      id: 'p4',
      exerciseId: 'pendurado',
      name: 'Pendurado',
      position: 3,
      repsMin: null,
      repsMax: null,
    }),
    prescription({ id: 'p5', exerciseId: 'pulada', name: 'Pulada', position: 4 }),
  ];

  const sessions = [
    { id: 's1', date: '2026-12-07', programWorkoutId: 'a', weekNumber: 1 },
    { id: 's2', date: '2026-12-10', programWorkoutId: 'a', weekNumber: 1 },
  ];

  const sets = [
    // The older session of A, which the last one has to beat for a place in the list.
    { sessionId: 's1', exerciseId: 'pronada', value: 2 },
    { sessionId: 's2', exerciseId: 'pronada', value: 3 },
    { sessionId: 's2', exerciseId: 'flexao', value: 7 },
    { sessionId: 's2', exerciseId: 'flexao', value: 6 },
    { sessionId: 's2', exerciseId: 'remada', value: 5 },
    { sessionId: 's2', exerciseId: 'pendurado', value: 40 },
  ];

  it('reads the last session of the workout and orders the exercises by what to answer first', () => {
    const [workout, ...rest] = headroomOf({
      workouts,
      sessions,
      prescriptions,
      overrides: [],
      sets,
    });

    expect(rest).toEqual([]);
    expect(workout).toMatchObject({ workoutId: 'a', code: 'A', date: '2026-12-10' });
    expect(workout.exercises.map((entry) => [entry.name, entry.grade])).toEqual([
      ['Barra pronada', 'below'],
      ['Flexão', 'above'],
      ['Remada', 'inRange'],
      ['Pendurado', 'noTarget'],
    ]);
  });

  it('leaves out an exercise with nothing logged in that session', () => {
    const workout = headroomOf({ workouts, sessions, prescriptions, overrides: [], sets })[0];

    expect(workout.exercises.map((entry) => entry.exerciseId)).not.toContain('pulada');
  });

  it('reads the week the session ran, not the phase', () => {
    const overrides: WeekOverride[] = [
      {
        programWorkoutExerciseId: 'p3',
        weekNumber: 1,
        sets: null,
        repsMin: 5,
        repsMax: 5,
        secondsMin: null,
        secondsMax: null,
      },
    ];

    const workout = headroomOf({ workouts, sessions, prescriptions, overrides, sets })[0];

    expect(workout.exercises.find((entry) => entry.exerciseId === 'remada')?.grade).toBe('ceiling');
  });
});

describe('barSessionsOf', () => {
  const prescriptions: Prescription[] = [
    {
      id: 'p1',
      programWorkoutId: 'a',
      exerciseId: 'pronada',
      name: 'Barra pronada',
      slug: 'pull-up-pronated',
      position: 0,
      sets: 4,
      repsMin: 3,
      repsMax: 5,
      secondsMin: null,
      secondsMax: null,
    },
    {
      id: 'p2',
      programWorkoutId: 'a',
      exerciseId: 'negativa',
      name: 'Negativa de barra',
      slug: 'pull-up-negative',
      position: 1,
      sets: 3,
      repsMin: 4,
      repsMax: 4,
      secondsMin: null,
      secondsMax: null,
    },
    {
      id: 'p3',
      programWorkoutId: 'b',
      exerciseId: 'flexao',
      name: 'Flexão',
      slug: 'push-up',
      position: 0,
      sets: 3,
      repsMin: 8,
      repsMax: 12,
      secondsMin: null,
      secondsMax: null,
    },
  ];

  const sessions = [
    { id: 's1', date: '2026-12-07', code: 'A', programWorkoutId: 'a', weekNumber: 1 },
    { id: 's2', date: '2026-12-08', code: 'B', programWorkoutId: 'b', weekNumber: 1 },
    { id: 's3', date: '2026-12-10', code: 'A', programWorkoutId: 'a', weekNumber: 2 },
  ];

  it('sums the reps of the bar movements and leaves the negative out', () => {
    const bars = barSessionsOf({
      sessions,
      prescriptions,
      overrides: [],
      sets: [
        { sessionId: 's1', slug: 'pull-up-pronated', reps: 4 },
        { sessionId: 's1', slug: 'pull-up-pronated', reps: 3 },
        { sessionId: 's1', slug: 'chin-up', reps: 2 },
        { sessionId: 's1', slug: 'pull-up-negative', reps: 20 },
      ],
    });

    expect(bars.map((entry) => [entry.date, entry.reps, entry.asked])).toEqual([
      ['2026-12-07', 9, 20],
      ['2026-12-10', 0, 20],
    ]);
  });

  it('drops a workout with no bar movement at all', () => {
    const bars = barSessionsOf({ sessions, prescriptions, overrides: [], sets: [] });

    expect(bars.map((entry) => entry.sessionId)).toEqual(['s1', 's3']);
  });

  it('reads the week the session ran for what was asked', () => {
    const overrides: WeekOverride[] = [
      {
        programWorkoutExerciseId: 'p1',
        weekNumber: 2,
        sets: 5,
        repsMin: null,
        repsMax: null,
        secondsMin: null,
        secondsMax: null,
      },
    ];

    const bars = barSessionsOf({ sessions, prescriptions, overrides, sets: [] });

    expect(bars.map((entry) => entry.asked)).toEqual([20, 25]);
  });
});
