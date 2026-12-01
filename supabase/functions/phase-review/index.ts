import { createClient } from 'npm:@supabase/supabase-js@2.49.4';

import {
  CORS,
  client,
  json,
  modelFor,
  monthlyBudget,
  priceOf,
  BALANCE_UNKNOWN,
  bookCall,
  ceilingCost,
  refusedByApi,
  releaseUsage,
  settleUsage,
} from '../_shared/claude.ts';
import { trainingContext } from '../_shared/context.ts';

/**
 * The verdict on a phase. The numbers are not asked of the model: they are computed in
 * the app when the phase closes and stored with it. What the model adds is the reading
 * of those numbers and what to change next.
 */
/** The longest verdict, thinking included. It also prices the booking. */
const MAX_OUTPUT = 4000;

const SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: ['verdict', 'keep', 'change', 'next_goal', 'watch'],
  properties: {
    verdict: { type: 'string', description: 'O que a fase entregou, de duas a quatro frases.' },
    keep: {
      type: 'array',
      items: { type: 'string' },
      description: 'O que manteria na próxima fase, no máximo quatro itens.',
    },
    change: {
      type: 'array',
      items: { type: 'string' },
      description: 'O que mudaria, no máximo quatro itens.',
    },
    next_goal: { type: 'string', description: 'O objetivo da próxima fase, em uma frase.' },
    watch: {
      type: 'array',
      items: { type: 'string' },
      description: 'Sinais de alerta, como dor recorrente. Vazio se não houver.',
    },
  },
} as const;

const SYSTEM = `Você avalia uma fase de treino de calistenia que acabou de fechar.

Regras:
- Português do Brasil, direto, sem saudação e sem elogio vazio.
- Os números vêm no relatório. Não invente nenhum e não recalcule nada.
- Aderência baixa é fato, não defeito de caráter: diga o que fazer com ela.
- Dor repetida em articulação pesa mais que qualquer meta.
- Nunca use travessão nem emoji.`;

Deno.serve(async (request) => {
  if (request.method === 'OPTIONS') {
    return new Response('ok', { headers: CORS });
  }

  const authorization = request.headers.get('Authorization');

  if (!authorization) {
    return json({ error: 'sem credencial' }, 401);
  }

  const db = createClient(
    Deno.env.get('SUPABASE_URL') ?? '',
    Deno.env.get('SUPABASE_ANON_KEY') ?? '',
    { global: { headers: { Authorization: authorization } } },
  );

  const { data: auth } = await db.auth.getUser();
  const user = auth?.user;

  if (!user) {
    return json({ error: 'sem credencial' }, 401);
  }

  const body = (await request.json().catch(() => null)) as { programId?: string } | null;
  const programId = body?.programId;

  if (!programId) {
    return json({ error: 'fase não informada' }, 400);
  }

  const { data: report } = await db
    .from('phase_reports')
    .select('report, user_comments')
    .eq('program_id', programId)
    .maybeSingle();

  if (!report) {
    return json({ error: 'a fase ainda não foi fechada' }, 409);
  }

  const admin = createClient(
    Deno.env.get('SUPABASE_URL') ?? '',
    Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '',
  );

  await admin
    .from('phase_reviews')
    .upsert(
      { user_id: user.id, program_id: programId, status: 'running', error: null },
      { onConflict: 'user_id,program_id' },
    );

  let anthropic;

  try {
    anthropic = client();
  } catch {
    await admin
      .from('phase_reviews')
      .update({ status: 'error', error: 'sem chave' })
      .eq('user_id', user.id)
      .eq('program_id', programId);

    return json({ error: 'a avaliação ainda não tem chave configurada' }, 503);
  }

  let booking: string | null = null;
  let answered = false;

  const failWith = async (message: string, body: unknown, status: number) => {
    await admin
      .from('phase_reviews')
      .update({ status: 'error', error: message })
      .eq('user_id', user.id)
      .eq('program_id', programId);

    return json(body, status);
  };

  try {
    const context = await trainingContext(db, user.id);
    const prompt = [
      'Relatório da fase, calculado pelo app:',
      JSON.stringify(report.report),
      report.user_comments ? `O que ele escreveu: ${report.user_comments}` : '',
      'Contexto do treino:',
      context,
    ]
      .filter(Boolean)
      .join('\n\n');

    const booked = await bookCall(
      admin,
      'ai_usage',
      { user_id: user.id, function: 'phase-review', model: modelFor('review') },
      {
        column: 'cost_usd',
        amount: ceilingCost([SYSTEM, JSON.stringify(SCHEMA), prompt].join('\n'), MAX_OUTPUT),
        ceiling: monthlyBudget(),
      },
    );

    if ('refused' in booked) {
      return booked.refused === 'budget'
        ? await failWith(
            'teto do mês',
            { error: 'o teto de gasto do mês com a IA foi atingido' },
            429,
          )
        : await failWith('saldo não conferido', BALANCE_UNKNOWN, 503);
    }

    booking = booked.id;

    const response = await anthropic.messages.create({
      model: modelFor('review'),
      max_tokens: MAX_OUTPUT,
      system: SYSTEM,
      output_config: { effort: 'high', format: { type: 'json_schema', schema: SCHEMA } },
      messages: [{ role: 'user', content: prompt }],
    });
    answered = true;

    const text = response.content
      .filter((block): block is { type: 'text'; text: string } => block.type === 'text')
      .map((block) => block.text)
      .join('');

    const review = JSON.parse(text) as {
      verdict: string;
      keep: string[];
      change: string[];
      next_goal: string;
      watch: string[];
    };

    const summary = [
      review.verdict,
      review.keep.length > 0 ? `Manter: ${review.keep.join('; ')}.` : '',
      review.change.length > 0 ? `Mudar: ${review.change.join('; ')}.` : '',
      `Próxima fase: ${review.next_goal}`,
      review.watch.length > 0 ? `De olho: ${review.watch.join('; ')}.` : '',
    ]
      .filter(Boolean)
      .join('\n\n');

    const usage = priceOf(response.usage);

    await admin
      .from('phase_reviews')
      .update({ status: 'done', coach_summary: summary, error: null })
      .eq('user_id', user.id)
      .eq('program_id', programId);

    await settleUsage(admin, 'ai_usage', booking, {
      input_tokens: usage.inputTokens,
      output_tokens: usage.outputTokens,
      cache_read_tokens: usage.cacheReadTokens,
      cache_write_tokens: usage.cacheWriteTokens,
      cost_usd: usage.costUsd,
    });

    return json({ summary, review });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'falhou';

    if (booking && !answered && refusedByApi(error)) {
      await releaseUsage(admin, 'ai_usage', booking);
    }

    await admin
      .from('phase_reviews')
      .update({ status: 'error', error: message })
      .eq('user_id', user.id)
      .eq('program_id', programId);

    return json({ error: message }, 500);
  }
});
