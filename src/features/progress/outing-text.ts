import { writeDecimal } from '@/lib/decimal';
import { strings } from '@/strings';

import { RECORD_UNIT, type Outing } from './history';

/** The sets of a workout in a line: "5, 5, 4 reps com 10 kg". */
export function outingText(outing: Outing): string {
  const sets = `${outing.values.map(writeDecimal).join(', ')} ${RECORD_UNIT[outing.unit]}`;
  const heaviest = Math.max(...outing.loads);

  if (outing.unit === 'kg' || heaviest <= 0) {
    return sets;
  }

  const same = outing.loads.every((load) => load === heaviest);
  return (same ? strings.movement.withLoad : strings.movement.upToLoad)
    .replace('%s', sets)
    .replace('%s', writeDecimal(heaviest));
}
