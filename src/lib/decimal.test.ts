import { writeDecimal } from './decimal';

describe('writeDecimal', () => {
  it('writes the comma and drops the places that say nothing', () => {
    expect(writeDecimal(70.9)).toBe('70,9');
    expect(writeDecimal(30)).toBe('30');
    expect(writeDecimal(2.345)).toBe('2,35');
  });
});
