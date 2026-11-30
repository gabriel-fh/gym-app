import { parseWeight } from './weight';

describe('parseWeight', () => {
  it('reads a weighing with a comma or a point', () => {
    expect(parseWeight('78,4')).toEqual({ kind: 'valid', kg: 78.4 });
    expect(parseWeight('78.45')).toEqual({ kind: 'valid', kg: 78.45 });
  });

  it('rounds to the two decimals the database keeps', () => {
    expect(parseWeight('78.456')).toEqual({ kind: 'valid', kg: 78.46 });
  });

  it('treats a cleared field as no weighing', () => {
    expect(parseWeight('  ')).toEqual({ kind: 'empty' });
  });

  it('refuses a value the database would refuse', () => {
    expect(parseWeight('7')).toEqual({ kind: 'invalid' });
    expect(parseWeight('401')).toEqual({ kind: 'invalid' });
    expect(parseWeight('7a')).toEqual({ kind: 'invalid' });
    expect(parseWeight('.')).toEqual({ kind: 'invalid' });
  });
});
