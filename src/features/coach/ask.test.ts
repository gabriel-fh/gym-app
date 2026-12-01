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
});
