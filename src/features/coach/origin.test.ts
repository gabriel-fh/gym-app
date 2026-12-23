import { lastOrigin, noticeOf, readOrigin, type Origin } from './origin';

const cloudflare: Origin = { provider: 'Cloudflare', model: 'gpt-oss-120b' };
const groq = (reason: 'limit' | 'down'): Origin => ({
  provider: 'Groq',
  model: 'gpt-oss-120b',
  from: { ...cloudflare, reason },
});

describe('noticeOf', () => {
  it('says why the reserve took over, on the first answer it gives', () => {
    expect(noticeOf(cloudflare, groq('limit'))).toBe(
      'Limite diário da Cloudflare (gpt-oss-120b) atingido. Trocado para gpt-oss-120b, da Groq.',
    );
    expect(noticeOf(null, groq('down'))).toBe(
      'A Cloudflare (gpt-oss-120b) não respondeu. Trocado para gpt-oss-120b, da Groq.',
    );
  });

  it('says it once, and once more on the way back', () => {
    expect(noticeOf(groq('limit'), groq('limit'))).toBeNull();
    expect(noticeOf(groq('limit'), cloudflare)).toBe('De volta à Cloudflare (gpt-oss-120b).');
  });

  it('is quiet in a conversation that never changed, and on answers from before', () => {
    expect(noticeOf(null, cloudflare)).toBeNull();
    expect(noticeOf(cloudflare, null)).toBeNull();
  });
});

it('finds the last answer that says who gave it', () => {
  expect(lastOrigin([{ origin: cloudflare }, { origin: null }])).toEqual(cloudflare);
  expect(lastOrigin([])).toBeNull();
});

it('takes anything else in the column for no origin', () => {
  expect(readOrigin(null)).toBeNull();
  expect(readOrigin({ provider: 'Groq' })).toBeNull();
});
