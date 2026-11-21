import { strings } from '@/strings';

/** "1 semana" or "4 semanas", so a phase of one week does not read as plural. */
export function weeksWord(count: number): string {
  return count === 1 ? strings.phase.weekOne : strings.phase.weekMany.replace('%s', String(count));
}
