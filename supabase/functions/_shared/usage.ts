import type { SupabaseClient } from 'npm:@supabase/supabase-js@2.49.4';

export const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
} as const;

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
