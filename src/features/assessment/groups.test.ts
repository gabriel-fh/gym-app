import { groupByRest, splitLabel } from './groups';
import type { AssessmentItem } from './use-assessment';

function item(key: string, restAfterSeconds: number | null): AssessmentItem {
  return { key, label: key, unit: 'reps', restAfterSeconds, value: null, version: null };
}

describe('groupByRest', () => {
  it('says each rest once and keeps the order of the phase', () => {
    const groups = groupByRest([
      item('weight', null),
      item('pull', 300),
      item('chin', 300),
      item('push', 180),
      item('grip', null),
    ]);

    expect(groups.map((group) => [group.restAfterSeconds, group.items.map((i) => i.key)])).toEqual([
      [null, ['weight']],
      [300, ['pull', 'chin']],
      [180, ['push']],
      [null, ['grip']],
    ]);
  });

  it('never moves a test to join an earlier group with the same rest', () => {
    expect(groupByRest([item('a', 180), item('b', 300), item('c', 180)])).toHaveLength(3);
  });

  it('has no group for a phase with no tests', () => {
    expect(groupByRest([])).toEqual([]);
  });
});

describe('splitLabel', () => {
  it('takes what follows the comma as the detail', () => {
    expect(splitLabel('Hand grip, mão direita')).toEqual({
      name: 'Hand grip',
      detail: 'mão direita',
    });
  });

  it('leaves a plain name and a decimal alone', () => {
    expect(splitLabel('Prancha')).toEqual({ name: 'Prancha', detail: null });
    expect(splitLabel('Carga de 2,5 kg')).toEqual({ name: 'Carga de 2,5 kg', detail: null });
  });
});
