/**
 * The free hosts of the model, worked out without the network or Deno, so the app's test
 * suite runs it.
 */

export type Provider = {
  id: 'cloudflare' | 'groq';
  name: string;
  /** What the host calls the model. */
  modelId: string;
  /** What the person reads. */
  model: string;
  url: string;
  key: string;
  /** The host holds the answer to a JSON schema on its own. */
  schema: boolean;
};

type Env = (name: string) => string | undefined;

/**
 * Who is asked, in order. The conversation goes to Cloudflare first, which has the larger
 * daily allowance and keeps nothing; answers in JSON go to Groq first, which guarantees
 * the format and leaves that allowance to the conversation. A host without its key is out.
 */
export function providersFor(job: 'chat' | 'json', env: Env): Provider[] {
  const read = (name: string) => env(name)?.trim() || undefined;
  const found: Provider[] = [];

  const account = read('CLOUDFLARE_ACCOUNT_ID');
  const token = read('CLOUDFLARE_API_TOKEN');
  if (account && token) {
    const modelId = read('CLOUDFLARE_MODEL') ?? '@cf/openai/gpt-oss-120b';
    found.push({
      id: 'cloudflare',
      name: 'Cloudflare',
      modelId,
      model: shortName(modelId),
      url: `https://api.cloudflare.com/client/v4/accounts/${account}/ai/v1/chat/completions`,
      key: token,
      schema: false,
    });
  }

  const groq = read('GROQ_API_KEY');
  if (groq) {
    const modelId = read('GROQ_MODEL') ?? 'openai/gpt-oss-120b';
    found.push({
      id: 'groq',
      name: 'Groq',
      modelId,
      model: shortName(modelId),
      url: 'https://api.groq.com/openai/v1/chat/completions',
      key: groq,
      schema: true,
    });
  }

  return job === 'json' ? found.reverse() : found;
}

function shortName(modelId: string): string {
  return modelId.split('/').at(-1) ?? modelId;
}

export type Reason = 'limit' | 'down';

/**
 * Why a host turned a call away. Cloudflare answers 429 both for the day's allowance
 * (3036) and for a passing lack of capacity (3040); only the first is a limit reached.
 */
export function reasonOf(status: number, body: string): Reason {
  return status === 429 && !/\b3040\b|capacity/i.test(body) ? 'limit' : 'down';
}
