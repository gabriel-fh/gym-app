import { createClient } from 'npm:@supabase/supabase-js@2.49.4';

import {
  BALANCE_UNKNOWN,
  bookCall,
  ceilingCost,
  client,
  CORS,
  json,
  modelFor,
  monthlyBudget,
  priceOf,
  refusedByApi,
  releaseUsage,
  settleUsage,
} from '../_shared/claude.ts';
import { IDEA_SCHEMA, IDEA_SYSTEM, ideaPrompt, readIdea } from '../_shared/idea-model.ts';

/** Six short steps, thinking included. It also prices the booking. */
const MAX_OUTPUT = 4000;

/** Enough to be curious every meal, and far from a loop running the month's money out. */
const DAILY_LIMIT = 20;

/**
 * Another way to make a meal of the menu, from what the meal already has. The last answer
 * is kept with the meal, and the saved recipe is never touched: when this fails, the app
 * still has it.
 */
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

  const body = (await request.json().catch(() => null)) as { mealId?: unknown } | null;

  if (typeof body?.mealId !== 'string') {
    return json({ error: 'refeição não informada' }, 400);
  }

  // Read as the person, so a meal of someone else's menu does not exist here.
  const { data: meal } = await db
    .from('meals')
    .select('id, title, items, recipe')
    .eq('id', body.mealId)
    .maybeSingle();

  if (!meal) {
    return json({ error: 'refeição não encontrada' }, 404);
  }

  const items = (meal.items as { text: string }[]).map((item) => item.text);
  const prompt = ideaPrompt({ title: meal.title, items, recipe: meal.recipe as string[] });

  let anthropic;

  try {
    anthropic = client();
  } catch {
    return json({ error: 'a IA ainda não tem chave configurada' }, 503);
  }

  const admin = createClient(
    Deno.env.get('SUPABASE_URL') ?? '',
    Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '',
  );
  const model = modelFor('coach');

  const booked = await bookCall(
    admin,
    'ai_usage',
    { user_id: user.id, function: 'meal-idea', model },
    {
      column: 'cost_usd',
      amount: ceilingCost(
        [IDEA_SYSTEM, JSON.stringify(IDEA_SCHEMA), prompt].join('\n'),
        MAX_OUTPUT,
      ),
      ceiling: monthlyBudget(),
      daily: { name: 'meal-idea', limit: DAILY_LIMIT },
    },
  );

  if ('refused' in booked) {
    return booked.refused === 'unknown'
      ? json(BALANCE_UNKNOWN, 503)
      : json({ error: 'o limite de uso da IA foi atingido' }, 429);
  }

  let answered = false;

  try {
    const response = await anthropic.messages.create({
      model,
      max_tokens: MAX_OUTPUT,
      system: IDEA_SYSTEM,
      output_config: { effort: 'low', format: { type: 'json_schema', schema: IDEA_SCHEMA } },
      messages: [{ role: 'user', content: prompt }],
    });
    answered = true;

    const usage = priceOf(response.usage);
    await settleUsage(admin, 'ai_usage', booked.id, {
      input_tokens: usage.inputTokens,
      output_tokens: usage.outputTokens,
      cache_read_tokens: usage.cacheReadTokens,
      cache_write_tokens: usage.cacheWriteTokens,
      cost_usd: usage.costUsd,
    });

    // Anything but a finished turn is cut short or declined, and is not a recipe.
    const text =
      response.stop_reason === 'end_turn'
        ? response.content
            .filter((block): block is { type: 'text'; text: string } => block.type === 'text')
            .map((block) => block.text)
            .join('')
        : 'null';
    const found = readIdea(JSON.parse(text), items);

    if (!found) {
      return json({ error: 'a resposta saiu das regras da dieta' }, 502);
    }

    const idea = { ...found, at: new Date().toISOString() };
    const { error } = await db.from('meals').update({ idea }).eq('id', meal.id);

    if (error) {
      console.error('idea not saved', error.message);
    }

    return json({ idea });
  } catch (error) {
    if (!answered && refusedByApi(error)) {
      await releaseUsage(admin, 'ai_usage', booked.id);
    }

    console.error('idea failed', error instanceof Error ? error.message : error);
    return json({ error: 'não deu para pedir outra ideia' }, 500);
  }
});
