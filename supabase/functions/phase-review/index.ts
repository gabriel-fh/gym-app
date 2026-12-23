import { createClient } from 'npm:@supabase/supabase-js@2.49.4';

import { ask, Unanswered } from '../_shared/ai.ts';
import { trainingContext } from '../_shared/context.ts';
import { providersFor } from '../_shared/providers.ts';
import { readReview, REVIEW_SCHEMA, REVIEW_SYSTEM, summaryOf } from '../_shared/review-model.ts';
import {
  BALANCE_UNKNOWN,
  bookCall,
  CORS,
  json,
  releaseUsage,
  settleUsage,
} from '../_shared/usage.ts';

/**
 * The verdict on a phase. The numbers are not asked of the model: they are computed in
 * the app when the phase closes and stored with it. What the model adds is the reading
 * of those numbers and what to change next.
 */
/** The longest verdict, thinking included. */
const MAX_OUTPUT = 4000;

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

  const providers = providersFor('json', (name) => Deno.env.get(name));

  if (providers.length === 0) {
    await admin
      .from('phase_reviews')
      .update({ status: 'error', error: 'sem chave' })
      .eq('user_id', user.id)
      .eq('program_id', programId);

    return json({ error: 'a avaliação ainda não tem chave configurada' }, 503);
  }

  let booking: string | null = null;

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
      { user_id: user.id, function: 'phase-review', model: providers[0].model },
      { column: 'cost_usd', amount: 0, ceiling: 0 },
    );

    if ('refused' in booked) {
      return await failWith('saldo não conferido', BALANCE_UNKNOWN, 503);
    }

    booking = booked.id;

    const answer = await ask({
      providers,
      system: REVIEW_SYSTEM,
      turns: [{ role: 'user', content: prompt }],
      maxTokens: MAX_OUTPUT,
      effort: 'medium',
      schema: REVIEW_SCHEMA,
      accept: (text) => readReview(text) !== null,
    });

    const review = readReview(answer.text);

    if (!review) {
      throw new Error('avaliação incompleta');
    }

    const summary = summaryOf(review);

    await admin
      .from('phase_reviews')
      .update({ status: 'done', coach_summary: summary, error: null })
      .eq('user_id', user.id)
      .eq('program_id', programId);

    await settleUsage(admin, 'ai_usage', booking, {
      model: `${answer.origin.provider}/${answer.origin.model}`,
      input_tokens: answer.inputTokens,
      output_tokens: answer.outputTokens,
      cache_read_tokens: answer.cachedTokens,
    });

    return json({ summary, review });
  } catch (error) {
    const message =
      error instanceof Unanswered
        ? error.reason === 'limit'
          ? 'o limite grátis da IA acabou por hoje'
          : 'a IA não respondeu, tente de novo'
        : error instanceof Error
          ? error.message
          : 'falhou';

    if (booking && error instanceof Unanswered) {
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
