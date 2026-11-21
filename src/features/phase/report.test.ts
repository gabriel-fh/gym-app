import { adherenceOf, buildReport, deltaOf } from './report';

const phase = {
  number: 1,
  name: 'Fase 1: Base de barra',
  startsOn: '2026-11-23',
  endsOn: '2026-12-18',
  weeks: 4,
};

const weekly = [
  { number: 1, done: 5, planned: 5 },
  { number: 2, done: 3, planned: 5 },
];

function report(extra: Partial<Parameters<typeof buildReport>[0]> = {}) {
  return buildReport({
    phase,
    weekly,
    sets: [
      { reps: 5, seconds: null },
      { reps: 4, seconds: null },
      { reps: null, seconds: 40 },
    ],
    records: [
      { name: 'Flexão', unit: 'reps', best: 18 },
      { name: 'Barra pronada', unit: 'reps', best: 5 },
    ],
    assessment: [
      { key: 'pull_up_pronated_max', label: 'Barra', unit: 'reps', initial: 3, final: 5 },
      { key: 'plank_max', label: 'Prancha', unit: 'seconds', initial: 55, final: null },
    ],
    weights: [72.4, 70.9],
    issues: [{ type: 'pain' }, { type: 'pain' }, { type: 'equipment' }],
    comments: '  a semana 3 foi dura  ',
    closedOn: '2026-12-18',
    ...extra,
  });
}

describe('buildReport', () => {
  it('soma treinos, séries, reps e segundos do que foi registrado', () => {
    const result = report();

    expect(result.workouts).toEqual({ done: 8, planned: 10 });
    expect(result.volume).toEqual({ sets: 3, reps: 9, seconds: 40 });
  });

  it('guarda os dois extremos do peso e conta os problemas por tipo', () => {
    const result = report();

    expect(result.weight).toEqual({ first: 72.4, last: 70.9 });
    expect(result.issues).toEqual({ pain: 2, equipment: 1 });
  });

  it('apara o comentário e deixa nulo quando é só espaço', () => {
    expect(report().comments).toBe('a semana 3 foi dura');
    expect(report({ comments: '   ' }).comments).toBeNull();
    expect(report({ comments: null }).comments).toBeNull();
  });

  it('não inventa peso quando a fase não teve pesagem', () => {
    expect(report({ weights: [] }).weight).toBeNull();
  });

  it('ordena os recordes pelo nome', () => {
    expect(report().records.map((record) => record.name)).toEqual(['Barra pronada', 'Flexão']);
  });
});

describe('deltaOf', () => {
  it('mede o que mudou só quando os dois lados existem', () => {
    expect(deltaOf(report().assessment[0])).toBe(2);
    expect(deltaOf(report().assessment[1])).toBeNull();
  });
});

describe('adherenceOf', () => {
  it('dá a fração de treinos feitos, sem passar de um', () => {
    expect(adherenceOf(report())).toBeCloseTo(0.8);
    expect(adherenceOf(report({ weekly: [{ number: 1, done: 7, planned: 5 }] }))).toBe(1);
    expect(adherenceOf(report({ weekly: [] }))).toBe(0);
  });
});
