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

  // No retries inside the SDK: a retried call can leave an earlier attempt billed with no
  // trace, and the booking is only given back when the one attempt was refused outright.
  return new Anthropic({ apiKey, maxRetries: 0 });
}

/**
 * True when the API itself turned the call down with a status, which it does not bill. A
 * lost connection says nothing about whether the call ran, so it keeps its booking.
 */
export function refusedByApi(error: unknown): boolean {
  return error instanceof Anthropic.APIError && typeof error.status === 'number';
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

/** The most rows one answer of the API carries (`max_rows` in supabase/config.toml). */
const PAGE = 1000;

/**
 * A column summed over the month, page by page: one answer stops at a thousand rows, and
 * a sum of the first thousand would let the month spend past its ceiling.
 */
export async function sumThisMonth(
  admin: SupabaseClient,
  table: 'ai_usage' | 'tts_usage',
  column: 'cost_usd' | 'chars',
  userId: string,
): Promise<number> {
  const since = new Date();
  since.setDate(1);
  since.setHours(0, 0, 0, 0);

  let total = 0;
  // Each page starts after the last id read, not at a position: a booking taken back
  // meanwhile would shift positions and skip a row that still counts.
  let after: string | null = null;

  for (;;) {
    let query = admin
      .from(table)
      .select(`id, ${column}`)
      .eq('user_id', userId)
      .gte('created_at', since.toISOString());

    if (after) {
      query = query.gt('id', after);
    }

    const { data, error } = await query.order('id', { ascending: true }).limit(PAGE);

    if (error) {
      throw new Error(error.message);
    }

    const rows = (data ?? []) as Record<string, unknown>[];
    total += rows.reduce((sum, row) => sum + Number(row[column] ?? 0), 0);

    if (rows.length < PAGE) {
      return total;
    }
    after = String(rows[rows.length - 1].id);
  }
}

/**
 * The most a call can cost, in dollars, priced before it goes out. Every token is at
 * least one byte of what is sent, so the bytes bound the input, read at the dearest input
 * price; `max_tokens` bounds the output, thinking included.
 */
export function ceilingCost(sent: string, maxOutput: number): number {
  const bytes = new TextEncoder().encode(sent).length;
  return (bytes * PRICE.cacheWrite + maxOutput * PRICE.output) / 1_000_000;
}

export type Booking = { id: string } | { refused: 'budget' | 'daily' | 'unknown' };

type BookingRules = {
  column: 'cost_usd' | 'chars';
  amount: number;
  /** Zero or less turns the monthly ceiling off. */
  ceiling: number;
  daily?: { name: string; limit: number };
};

/**
 * Books a paid call before it is made, then reads the month with the booking already in
 * it. Two calls at once each see their own booking, so they cannot both pass a ceiling
 * only one fits under: at worst both are turned away. The id is fixed here, so trying
 * the write again never counts the call twice.
 */
export async function bookCall(
  admin: SupabaseClient,
  table: 'ai_usage' | 'tts_usage',
  row: Record<string, unknown>,
  rules: BookingRules,
): Promise<Booking> {
  const id = crypto.randomUUID();
  let booked = false;

  for (let attempt = 0; attempt < 2 && !booked; attempt += 1) {
    const { error } = await admin
      .from(table)
      .upsert(
        { ...row, [rules.column]: rules.amount, id },
        { onConflict: 'id', ignoreDuplicates: true },
      );
    if (error) {
      console.error(`usage not booked in ${table}`, error.message);
    } else {
      booked = true;
    }
  }

  if (!booked) {
    return { refused: 'unknown' };
  }

  try {
    if (rules.ceiling > 0) {
      const total = await sumThisMonth(admin, table, rules.column, String(row.user_id));
      if (total > rules.ceiling) {
        await releaseUsage(admin, table, id);
        return { refused: 'budget' };
      }
    }

    if (rules.daily) {
      const since = new Date();
      since.setHours(0, 0, 0, 0);

      const { count, error } = await admin
        .from(table)
        .select('id', { count: 'exact', head: true })
        .eq('user_id', String(row.user_id))
        .eq('function', rules.daily.name)
        .gte('created_at', since.toISOString());

      if (error) {
        throw new Error(error.message);
      }
      if ((count ?? 0) > rules.daily.limit) {
        await releaseUsage(admin, table, id);
        return { refused: 'daily' };
      }
    }
  } catch (error) {
    console.error(`balance not read in ${table}`, error instanceof Error ? error.message : error);
    await releaseUsage(admin, table, id);
    return { refused: 'unknown' };
  }

  return { id };
}

/**
 * Replaces a booking with what the call really used. When this fails the booking stays,
 * and it is the larger number, so the ceiling still holds.
 */
export async function settleUsage(
  admin: SupabaseClient,
  table: 'ai_usage' | 'tts_usage',
  id: string,
  values: Record<string, unknown>,
): Promise<void> {
  for (let attempt = 0; attempt < 2; attempt += 1) {
    const { error } = await admin.from(table).update(values).eq('id', id);
    if (!error) {
      return;
    }
    console.error(`usage not settled in ${table}`, error.message);
  }
}

/** Takes back a booking for a call that was never made. A failure leaves the larger number. */
export async function releaseUsage(
  admin: SupabaseClient,
  table: 'ai_usage' | 'tts_usage',
  id: string,
): Promise<void> {
  const { error } = await admin.from(table).delete().eq('id', id);
  if (error) {
    console.error(`usage not released in ${table}`, error.message);
  }
}

/** What a paid function answers when it could not read what has been spent. */
export const BALANCE_UNKNOWN = { error: 'não deu para conferir o gasto do mês. Tente de novo.' };

export function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...CORS, 'Content-Type': 'application/json' },
  });
}
