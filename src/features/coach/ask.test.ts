import { streamReader } from './ask';

jest.mock('@/lib/supabase', () => ({ supabase: {} }));
jest.mock('expo/fetch', () => ({ fetch: jest.fn() }));

function read(chunks: string[]) {
  const text: string[] = [];
  const reader = streamReader((chunk) => text.push(chunk));
  for (const chunk of chunks) {
    reader.push(chunk);
  }
  let failed = false;
  try {
    reader.end();
  } catch {
    failed = true;
  }
  return { text: text.join(''), failed };
}

describe('streamReader', () => {
  it('passes the words through and ends quietly', () => {
    expect(read(['Faça ', '3 séries.'])).toEqual({ text: 'Faça 3 séries.', failed: false });
  });

  it('keeps a failure out of the answer, even split across chunks', () => {
    expect(read(['Faça 3', ' séries\u001e{"err', 'or":"falhou"}'])).toEqual({
      text: 'Faça 3 séries',
      failed: true,
    });
  });

  it('reads the failure line of an older server as a failure too', () => {
    expect(read(['Faça 3 séries', '\n[erro] overloaded'])).toEqual({
      text: 'Faça 3 séries',
      failed: true,
    });
  });

  it('catches the old marker split across two reads', () => {
    expect(read(['Faça 3 séries\n[er', 'ro] overloaded'])).toEqual({
      text: 'Faça 3 séries',
      failed: true,
    });
  });

  it('gives back held text that was not a marker after all', () => {
    expect(read(['Linha um\n', '[nota] dois', '\n'])).toEqual({
      text: 'Linha um\n[nota] dois\n',
      failed: false,
    });
  });

  it('reads who is answering before the words, split anywhere, and never shows it', () => {
    const origin = { provider: 'Groq', model: 'gpt-oss-120b' };
    const all = `\u001d${JSON.stringify(origin)}\u001dFaça 3 séries`;

    for (let size = 1; size <= all.length; size += 1) {
      const text: string[] = [];
      const seen = jest.fn();
      const reader = streamReader((chunk) => text.push(chunk), seen);
      (all.match(new RegExp(`[^]{1,${size}}`, 'g')) ?? []).forEach(reader.push);
      reader.end();

      expect(text.join('')).toBe('Faça 3 séries');
      expect(seen).toHaveBeenCalledTimes(1);
      expect(seen).toHaveBeenCalledWith(origin);
    }
  });

  it('says the limit is over only when that is the failure', () => {
    const fail = (chunks: string[]) => {
      const reader = streamReader(() => undefined);
      chunks.forEach(reader.push);
      return reader.end;
    };

    expect(fail(['\u001e{"error":"falhou","rea', 'son":"limit"}'])).toThrow(/limite grátis/);
    expect(fail(['\u001e{"error":"falhou"}'])).toThrow('Não deu para falar com o coach.');
  });
});
