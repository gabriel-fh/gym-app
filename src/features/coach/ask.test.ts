import { streamReader } from './ask';

jest.mock('@/lib/supabase', () => ({ supabase: {} }));
jest.mock('expo/fetch', () => ({ fetch: jest.fn() }));

describe('streamReader', () => {
  it('passes the words through and ends quietly', () => {
    const text: string[] = [];
    const reader = streamReader((chunk) => text.push(chunk));

    reader.push('Faça ');
    reader.push('3 séries.');

    expect(() => reader.end()).not.toThrow();
    expect(text.join('')).toBe('Faça 3 séries.');
  });

  it('keeps a failure out of the answer, even split across chunks', () => {
    const text: string[] = [];
    const reader = streamReader((chunk) => text.push(chunk));

    reader.push('Faça 3');
    reader.push(' séries\u001e{"err');
    reader.push('or":"falhou"}');

    expect(text.join('')).toBe('Faça 3 séries');
    expect(() => reader.end()).toThrow();
  });

  it('reads the failure line of an older server as a failure too', () => {
    const text: string[] = [];
    const reader = streamReader((chunk) => text.push(chunk));

    reader.push('Faça 3 séries');
    reader.push('\n[erro] overloaded');

    expect(text.join('')).toBe('Faça 3 séries');
    expect(() => reader.end()).toThrow();
  });
});
