import { dayTitle, fill, parsePrice, reais, weekTitle } from './words';

it('names a day the way the screen does', () => {
  expect(dayTitle('2026-12-22')).toBe('Terça, 22/12');
  expect(dayTitle('2026-12-26')).toBe('Sábado, 26/12');
});

it('names a week inside one month and across two', () => {
  expect(weekTitle('2026-12-20', '2026-12-26')).toBe('20 a 26 de dezembro');
  expect(weekTitle('2026-12-27', '2027-01-02')).toBe('27 de dezembro a 2 de janeiro');
});

it('fills each gap once, whatever is in the value', () => {
  expect(fill('%s e %s', 'a $& %', 'b')).toBe('a $& % e b');
});

it('reads a price typed with a comma, and nothing from an empty field', () => {
  expect(parsePrice('23,90')).toBe(23.9);
  expect(parsePrice('R$ 8')).toBe(8);
  expect(parsePrice('')).toBeNull();
  expect(parsePrice('1.2.3')).toBeNull();
  expect(reais(38.7)).toBe('R$ 38,70');
});
