import { ask, jsonIn, Unanswered, type Question } from '../../../supabase/functions/_shared/ai';
import { providersFor, reasonOf } from '../../../supabase/functions/_shared/providers';

const env: Record<string, string> = {
  CLOUDFLARE_ACCOUNT_ID: 'acc',
  CLOUDFLARE_API_TOKEN: 'cf',
  GROQ_API_KEY: 'gq',
};
const all = (name: string) => env[name];

const DAILY =
  '{"errors":[{"code":3036,"message":"You have used up your daily free allocation of 10,000 neurons."}]}';
const BUSY = '{"errors":[{"code":3040,"message":"Capacity temporarily exceeded"}]}';

/** A streamed answer, cut into reads of a few bytes so a line or a letter never comes whole. */
function streamed(words: string[], { finish = true, usage = true } = {}) {
  const lines = [
    ...words.map((content) => `data: ${JSON.stringify({ choices: [{ delta: { content } }] })}\n\n`),
    ...(finish
      ? [`data: ${JSON.stringify({ choices: [{ delta: {}, finish_reason: 'stop' }] })}\n\n`]
      : []),
    ...(usage
      ? [
          `data: ${JSON.stringify({
            choices: [],
            usage: {
              prompt_tokens: 100,
              completion_tokens: 20,
              prompt_tokens_details: { cached_tokens: 40 },
            },
          })}\n\n`,
        ]
      : []),
    ...(finish ? ['data: [DONE]\n\n'] : []),
  ].join('');
  const bytes = Buffer.from(lines, 'utf-8');
  let at = 0;

  return {
    ok: true,
    status: 200,
    body: {
      getReader: () => ({
        read: async () => {
          if (at >= bytes.length) {
            return { done: true, value: undefined };
          }
          const value = new Uint8Array(bytes.subarray(at, at + 7));
          at += 7;
          return { done: false, value };
        },
      }),
    },
  };
}

const whole = (content: string) => ({
  ok: true,
  status: 200,
  json: async () => ({ choices: [{ message: { content } }] }),
});
const refused = (status: number, body: string) => ({ ok: false, status, text: async () => body });

async function run(replies: unknown[], extra: Partial<Question> = {}) {
  const calls: { url: string; body: Record<string, unknown> }[] = [];
  const fetcher = (async (url: string, init: { body: string }) => {
    calls.push({ url, body: JSON.parse(init.body) });
    const reply = replies.shift();
    if (reply instanceof Error) {
      throw reply;
    }
    return reply;
  }) as unknown as typeof fetch;

  let text = '';
  const starts: unknown[] = [];
  const result = await ask(
    {
      providers: providersFor(extra.schema ? 'json' : 'chat', all),
      system: 'regras',
      turns: [{ role: 'user', content: 'oi' }],
      maxTokens: 500,
      effort: 'low',
      onText: (chunk) => (text += chunk),
      onStart: (origin) => starts.push(origin),
      ...extra,
    },
    fetcher,
  ).catch((error: unknown) => error);

  return { result, calls, text, starts };
}

beforeEach(() => jest.spyOn(console, 'error').mockImplementation(() => undefined));
afterEach(() => jest.restoreAllMocks());

describe('providersFor', () => {
  it('asks Cloudflare first in a conversation and Groq first for JSON', () => {
    expect(providersFor('chat', all).map((p) => p.id)).toEqual(['cloudflare', 'groq']);
    expect(providersFor('json', all).map((p) => p.id)).toEqual(['groq', 'cloudflare']);
  });

  it('leaves out a host without its whole key', () => {
    const only = (name: string) => (name === 'CLOUDFLARE_API_TOKEN' ? undefined : env[name]);
    expect(providersFor('chat', only).map((p) => p.id)).toEqual(['groq']);
    expect(providersFor('chat', () => ' ')).toEqual([]);
  });

  it('tells the day spent from a passing lack of room', () => {
    expect(reasonOf(429, DAILY)).toBe('limit');
    expect(reasonOf(429, BUSY)).toBe('down');
    expect(reasonOf(429, '{"error":{"message":"Rate limit reached"}}')).toBe('limit');
    expect(reasonOf(500, '')).toBe('down');
  });
});

describe('ask', () => {
  it('streams the first host, accents whole, and counts what it used', async () => {
    const { result, text, calls } = await run([streamed(['Faça três ', 'séries.'])]);

    expect(text).toBe('Faça três séries.');
    expect(result).toEqual({
      text: 'Faça três séries.',
      origin: { provider: 'Cloudflare', model: 'gpt-oss-120b' },
      inputTokens: 60,
      cachedTokens: 40,
      outputTokens: 20,
    });
    expect(calls[0].body).toMatchObject({ stream: true, reasoning_effort: 'low', max_tokens: 500 });
  });

  it('goes to Groq with the same conversation when the day is spent, and says so', async () => {
    const { result, calls, starts } = await run([refused(429, DAILY), streamed(['Oi.'])]);
    const origin = {
      provider: 'Groq',
      model: 'gpt-oss-120b',
      from: { provider: 'Cloudflare', model: 'gpt-oss-120b', reason: 'limit' },
    };

    expect(result).toMatchObject({ text: 'Oi.', origin });
    expect(starts).toEqual([origin]);
    expect(calls[1].url).toContain('api.groq.com');
    expect(calls[1].body.messages).toEqual(calls[0].body.messages);
  });

  it('goes on when the first host is unreachable, empty or cut before a word', async () => {
    for (const bad of [new Error('network'), streamed([]), streamed([], { finish: false })]) {
      const { result } = await run([bad, streamed(['Oi.'])]);
      expect(result).toMatchObject({ text: 'Oi.', origin: { from: { reason: 'down' } } });
    }
  });

  it('never joins two answers: cut after a word, it fails', async () => {
    const { result, calls } = await run([
      streamed(['Faça'], { finish: false }),
      streamed(['Outra coisa.']),
    ]);

    expect(result).toBeInstanceOf(Error);
    expect(result).not.toBeInstanceOf(Unanswered);
    expect(calls).toHaveLength(1);
  });

  it('says the limit is over when nobody answers', async () => {
    const { result } = await run([refused(429, DAILY), refused(429, '{}')]);

    expect(result).toBeInstanceOf(Unanswered);
    expect((result as Unanswered).reason).toBe('limit');
  });

  it('holds Groq to the schema and spells it out for Cloudflare', async () => {
    const schema = { type: 'object' };
    const { result, calls } = await run([whole('{"a":0}'), whole('Aqui: {"a":1}')], {
      schema,
      accept: (text) => (jsonIn(text) as { a: number }).a === 1,
    });

    expect(result).toMatchObject({ text: 'Aqui: {"a":1}', origin: { provider: 'Cloudflare' } });
    expect(calls[0].body).toMatchObject({
      response_format: { json_schema: { strict: true, schema } },
    });
    expect(calls[0].body.stream).toBeUndefined();
    expect(calls[1].body.response_format).toBeUndefined();
    expect(JSON.stringify(calls[1].body.messages)).toContain('objeto JSON');
  });

  it('guesses the tokens when the host does not count them', async () => {
    const { result } = await run([streamed(['Faça três.'], { usage: false })]);
    expect((result as { outputTokens: number }).outputTokens).toBeGreaterThan(0);
  });
});
