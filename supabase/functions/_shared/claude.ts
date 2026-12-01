import Anthropic from 'npm:@anthropic-ai/sdk@0.69.0';
import type { SupabaseClient } from 'npm:@supabase/supabase-js@2.49.4';

const DEFAULT_MODEL = 'claude-opus-5-5';

/**
 * One model for both functions, with a secret as escape hatch: trocar de modelo não pode
 * exigir deploy novo quando a conta está pegando fogo.
 */
export function modelFor(kind: 'coach' | 'review'): string {
  const name = kind === 'coach' ? 'COACH_MODEL' : 'REVIEW_MODEL';
  return Deno.env.get(name)?.trim() || DEFAULT_MODEL;
}

/** Dollars per million tokens, for the cost written into `ai_usage`. */
const PRICE = {
  input: 4,
  output: 20,
  cacheRead: 0.2,
  cacheWrite: 5,
} as const;

export type Usage = {
  inputTokens: number;
  outputTokens: number;
  cacheReadTokens: number;
  cacheWriteTokens: number;
  costUsd: number;
};

export function client(): Anthropic {
  const apiKey = Deno.env.get('ANTHROPIC_API_KEY');

  if (!apiKey) {
    throw new Error('missing ANTHROPIC_API_KEY');
  }

  return new Anthropic({ apiKey });
}

type RawUsage = {
  input_tokens?: number | null;
  output_tokens?: number | null;
  cache_read_input_tokens?: number | null;
  cache_creation_input_tokens?: number | null;
};

/** What the call cost, from what the API says it used. */
export function priceOf(usage: RawUsage | null | undefined): Usage {
  const input = usage?.input_tokens ?? 0;
  const output = usage?.output_tokens ?? 0;
  const cacheRead = usage?.cache_read_input_tokens ?? 0;
  const cacheWrite = usage?.cache_creation_input_tokens ?? 0;

  const costUsd =
    (input * PRICE.input +
      output * PRICE.output +
      cacheRead * PRICE.cacheRead +
      cacheWrite * PRICE.cacheWrite) /
    1_000_000;

  return {
    inputTokens: input,
    outputTokens: output,
    cacheReadTokens: cacheRead,
    cacheWriteTokens: cacheWrite,
    costUsd,
  };
}

export const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
} as const;

/** Dollars a month, across the two functions. Zero or less turns the ceiling off. */
export function monthlyBudget(): number {
  const raw = Number(Deno.env.get('AI_MONTHLY_BUDGET_USD') ?? '10');
  return Number.isFinite(raw) ? raw : 10;
}

/**
 * What the month has cost so far. The ceiling is on the money, not on the number of
 * calls: um mês de perguntas curtas não é o mesmo que um mês de relatórios. A read that
 * fails throws: a balance that could not be read is not a balance of zero, and the paid
 * call waits instead of going out unchecked.
 */
export async function spentThisMonth(admin: SupabaseClient, userId: string): Promise<number> {
  const since = new Date();
  since.setDate(1);
  since.setHours(0, 0, 0, 0);

  const { data, error } = await admin
    .from('ai_usage')
    .select('cost_usd')
    .eq('user_id', userId)
    .gte('created_at', since.toISOString());

  if (error) {
    throw new Error(error.message);
  }

  return (data ?? []).reduce((total, row) => total + Number(row.cost_usd), 0);
}

/** What a paid function answers when it could not read what has been spent. */
export const BALANCE_UNKNOWN = { error: 'não deu para conferir o gasto do mês. Tente de novo.' };

export function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...CORS, 'Content-Type': 'application/json' },
  });
}
