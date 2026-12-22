/**
 * One question, asked of each host in turn until one answers. Only the standard `fetch`,
 * passed in by the tests, so the app's test suite runs it.
 */

import { reasonOf, type Provider, type Reason } from './providers.ts';

export type Turn = { role: 'user' | 'assistant'; content: string };

/** Who answered, and who was meant to when it was not the first choice. */
export type Origin = {
  provider: string;
  model: string;
  from?: { provider: string; model: string; reason: Reason };
};

export type Answer = {
  text: string;
  origin: Origin;
  inputTokens: number;
  cachedTokens: number;
  outputTokens: number;
};

export type Question = {
  providers: readonly Provider[];
  system: string;
  turns: readonly Turn[];
  /** The longest answer, thinking included. */
  maxTokens: number;
  effort: 'low' | 'medium' | 'high';
  /** Holds the answer to a JSON schema. Without it the answer is streamed. */
  schema?: object;
  /** An answer it turns down counts as a failure, and the next host is asked. */
  accept?: (text: string) => boolean;
  onStart?: (origin: Origin) => void;
  onText?: (text: string) => void;
};

/** No host answered. `limit` when the first choice was out of its allowance. */
export class Unanswered extends Error {
  constructor(readonly reason: Reason) {
    super(`no provider answered: ${reason}`);
  }
}

class Refused extends Error {
  constructor(
    readonly reason: Reason,
    message: string,
  ) {
    super(message);
  }
}

/** Silence after which a host counts as down: between two reads, or for a whole JSON answer. */
const STREAM_SILENCE_MS = 25_000;
const JSON_SILENCE_MS = 60_000;

/**
 * Asks each host in order. One is left for the next only while it has said nothing: past
 * its first word a failure is thrown, since two halves of different answers are no answer.
 */
export async function ask(question: Question, fetcher: typeof fetch = fetch): Promise<Answer> {
  let from: Origin['from'];
  let first: Reason | undefined;

  for (const provider of question.providers) {
    const origin: Origin = {
      provider: provider.name,
      model: provider.model,
      ...(from ? { from } : {}),
    };
    let started = false;

    try {
      const read = question.schema ? readWhole : readStream;
      const answer = await read(provider, question, fetcher, (text) => {
        if (!started) {
          started = true;
          question.onStart?.(origin);
        }
        question.onText?.(text);
      });

      if (!answer.text.trim()) {
        throw new Refused('down', 'empty answer');
      }
      if (question.accept && !question.accept(answer.text)) {
        throw new Refused('down', 'answer turned down');
      }

      return { ...answer, origin };
    } catch (error) {
      if (started) {
        throw error;
      }

      const reason = error instanceof Refused ? error.reason : 'down';
      console.error(`${provider.id} ${reason}`, error instanceof Error ? error.message : error);
      first ??= reason;
      from = { provider: provider.name, model: provider.model, reason };
    }
  }

  throw new Unanswered(first ?? 'down');
}

type Read = Omit<Answer, 'origin'>;
type Reader = (
  provider: Provider,
  question: Question,
  fetcher: typeof fetch,
  onText: (text: string) => void,
) => Promise<Read>;

function bodyFor(provider: Provider, question: Question): Record<string, unknown> {
  const { schema } = question;
  const system =
    schema && !provider.schema
      ? `${question.system}\n\nResponda só com um objeto JSON válido, sem texto em volta, neste formato: ${JSON.stringify(schema)}`
      : question.system;

  return {
    model: provider.modelId,
    messages: [{ role: 'system', content: system }, ...question.turns],
    reasoning_effort: question.effort,
    ...(provider.id === 'groq'
      ? { max_completion_tokens: question.maxTokens, include_reasoning: false }
      : { max_tokens: question.maxTokens }),
    ...(schema ? {} : { stream: true, stream_options: { include_usage: true } }),
    ...(schema && provider.schema
      ? {
          response_format: {
            type: 'json_schema',
            json_schema: { name: 'answer', strict: true, schema },
          },
        }
      : {}),
  };
}

async function open(
  provider: Provider,
  question: Question,
  fetcher: typeof fetch,
  signal: AbortSignal,
): Promise<Response> {
  const response = await fetcher(provider.url, {
    method: 'POST',
    headers: { Authorization: `Bearer ${provider.key}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(bodyFor(provider, question)),
    signal,
  });

  if (!response.ok) {
    const body = await response.text().catch(() => '');
    throw new Refused(
      reasonOf(response.status, body),
      `status ${response.status} ${body.slice(0, 300)}`,
    );
  }

  return response;
}

const readWhole: Reader = async (provider, question, fetcher) => {
  const silence = new AbortController();
  const timer = setTimeout(() => silence.abort(), JSON_SILENCE_MS);

  try {
    const response = await open(provider, question, fetcher, silence.signal);
    const body = (await response.json()) as Chunk;
    const text = body.choices?.[0]?.message?.content ?? '';
    return { text, ...tokensOf(body.usage, question, text) };
  } finally {
    clearTimeout(timer);
  }
};

const readStream: Reader = async (provider, question, fetcher, onText) => {
  const silence = new AbortController();
  let timer = setTimeout(() => silence.abort(), STREAM_SILENCE_MS);

  try {
    const response = await open(provider, question, fetcher, silence.signal);
    const reader = response.body?.getReader();
    if (!reader) {
      throw new Refused('down', 'no body');
    }

    const decoder = new TextDecoder();
    let text = '';
    let usage: RawUsage | null | undefined;
    let finished = false;

    const take = (chunk: Chunk) => {
      if (chunk.error) {
        throw new Error(`stream error ${JSON.stringify(chunk.error).slice(0, 300)}`);
      }
      const choice = chunk.choices?.[0];
      if (choice?.delta?.content) {
        text += choice.delta.content;
        onText(choice.delta.content);
      }
      finished = finished || Boolean(choice?.finish_reason);
      usage = chunk.usage ?? chunk.x_groq?.usage ?? usage;
    };

    const events = eventReader(take, () => {
      finished = true;
    });

    for (;;) {
      const { done, value } = await reader.read();
      if (done) {
        break;
      }
      clearTimeout(timer);
      timer = setTimeout(() => silence.abort(), STREAM_SILENCE_MS);
      events.push(decoder.decode(value, { stream: true }));
    }
    events.end();

    // A connection that closed early looks like an end, and half an answer is not stored.
    if (!finished) {
      throw new Error('stream cut short');
    }

    return { text, ...tokensOf(usage, question, text) };
  } finally {
    clearTimeout(timer);
  }
};

type RawUsage = {
  prompt_tokens?: number;
  completion_tokens?: number;
  prompt_tokens_details?: { cached_tokens?: number } | null;
};

type Chunk = {
  choices?: {
    delta?: { content?: string | null };
    message?: { content?: string | null };
    finish_reason?: string | null;
  }[];
  usage?: RawUsage | null;
  x_groq?: { usage?: RawUsage | null };
  error?: unknown;
};

/** Server-sent events, put back together from reads that cut them anywhere. */
function eventReader(onData: (chunk: Chunk) => void, onDone: () => void) {
  let rest = '';

  const line = (raw: string) => {
    if (!raw.startsWith('data:')) {
      return;
    }
    const data = raw.slice(5).trim();
    if (data === '[DONE]') {
      onDone();
    } else if (data) {
      onData(JSON.parse(data) as Chunk);
    }
  };

  return {
    push(text: string) {
      const lines = (rest + text).split(/\r?\n/);
      rest = lines.pop() ?? '';
      lines.forEach(line);
    },
    end() {
      line(rest);
      rest = '';
    },
  };
}

/** What the host says it used, or a guess from the length when it does not say. */
function tokensOf(usage: RawUsage | null | undefined, question: Question, text: string) {
  const guess = (length: number) => Math.ceil(length / 3);
  const cached = usage?.prompt_tokens_details?.cached_tokens ?? 0;
  const input =
    usage?.prompt_tokens ??
    guess(question.system.length + question.turns.reduce((sum, t) => sum + t.content.length, 0));

  return {
    inputTokens: Math.max(0, input - cached),
    cachedTokens: cached,
    outputTokens: usage?.completion_tokens ?? guess(text.length),
  };
}

/** The JSON object in an answer, even with words around it, or null. */
export function jsonIn(text: string): unknown {
  try {
    return JSON.parse(text.slice(text.indexOf('{'), text.lastIndexOf('}') + 1));
  } catch {
    return null;
  }
}
