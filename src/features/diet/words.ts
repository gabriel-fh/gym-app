import { format } from 'date-fns';
import { ptBR } from 'date-fns/locale';

import { fromLocalDate, type LocalDate } from '@/lib/local-date';
import { strings } from '@/strings';

/** "Terça, 22/12". */
export function dayTitle(date: LocalDate): string {
  const weekday = format(fromLocalDate(date), 'EEEE', { locale: ptBR }).split('-')[0];
  return `${weekday.charAt(0).toUpperCase()}${weekday.slice(1)}, ${shortDate(date)}`;
}

export function shortDate(date: LocalDate): string {
  return format(fromLocalDate(date), 'dd/MM');
}

/** "20 a 26 de dezembro", or both months when the week crosses one. */
export function weekTitle(first: LocalDate, last: LocalDate): string {
  const long = (date: LocalDate) => format(fromLocalDate(date), "d 'de' MMMM", { locale: ptBR });
  const from =
    first.slice(0, 7) === last.slice(0, 7) ? String(Number(first.slice(8))) : long(first);
  return fill(strings.diet.weekRange, from, long(last));
}

/** Puts each value in the next `%s` of a string. */
export function fill(text: string, ...values: (string | number)[]): string {
  return values.reduce<string>((out, value) => out.replace('%s', () => String(value)), text);
}

export function reais(value: number): string {
  return `R$ ${value.toFixed(2).replace('.', ',')}`;
}

/** Without cents when there are none, for a sentence. */
export function about(value: number): string {
  return `R$ ${Math.round(value)}`;
}

/** What was typed as a price, or null when it is not one. */
export function parsePrice(text: string): number | null {
  const clean = text.replace(/[^\d.,]/g, '').replace(',', '.');
  const value = Number(clean);
  return clean && Number.isFinite(value) && value < 100_000 ? Math.round(value * 100) / 100 : null;
}

/** "Dezembro", from `2026-12`. */
export function monthName(month: string): string {
  const name = format(fromLocalDate(`${month}-01`), 'MMMM', { locale: ptBR });
  return name.charAt(0).toUpperCase() + name.slice(1);
}
