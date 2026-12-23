import { createClient } from 'npm:@supabase/supabase-js@2.49.4';

import { ask, jsonIn, Unanswered } from '../_shared/ai.ts';
import { IDEA_SCHEMA, IDEA_SYSTEM, ideaPrompt, readIdea } from '../_shared/idea-model.ts';
import { providersFor } from '../_shared/providers.ts';
import {
  BALANCE_UNKNOWN,
  bookCall,
  CORS,
  json,
  releaseUsage,
  settleUsage,
} from '../_shared/usage.ts';

/** Six short steps, thinking included. */
const MAX_OUTPUT = 4000;

/** Enough to be curious every meal, and far from a loop running the day's allowance out. */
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

  const providers = providersFor('json', (name) => Deno.env.get(name));

  if (providers.length === 0) {
    return json({ error: 'a IA ainda não tem chave configurada' }, 503);
  }

  const admin = createClient(
    Deno.env.get('SUPABASE_URL') ?? '',
    Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '',
  );

  const booked = await bookCall(
    admin,
    'ai_usage',
    { user_id: user.id, function: 'meal-idea', model: providers[0].model },
    {
      column: 'cost_usd',
      amount: 0,
      ceiling: 0,
      daily: { name: 'meal-idea', limit: DAILY_LIMIT },
    },
  );

  if ('refused' in booked) {
    return booked.refused === 'unknown'
      ? json(BALANCE_UNKNOWN, 503)
      : json({ error: 'o limite de uso da IA foi atingido' }, 429);
  }

  try {
    // An answer outside the rules of the diet is not a recipe: the next host is asked.
    const answer = await ask({
      providers,
      system: IDEA_SYSTEM,
      turns: [{ role: 'user', content: prompt }],
      maxTokens: MAX_OUTPUT,
      effort: 'low',
      schema: IDEA_SCHEMA,
      accept: (text) => readIdea(jsonIn(text), items) !== null,
    });

    await settleUsage(admin, 'ai_usage', booked.id, {
      model: `${answer.origin.provider}/${answer.origin.model}`,
      input_tokens: answer.inputTokens,
      output_tokens: answer.outputTokens,
      cache_read_tokens: answer.cachedTokens,
    });

    const found = readIdea(jsonIn(answer.text), items);
    const idea = { ...found, at: new Date().toISOString() };
    const { error } = await db.from('meals').update({ idea }).eq('id', meal.id);

    if (error) {
      console.error('idea not saved', error.message);
    }

    return json({ idea });
  } catch (error) {
    // A host that answered outside the rules counts too, so only a limit gives it back.
    if (error instanceof Unanswered && error.reason === 'limit') {
      await releaseUsage(admin, 'ai_usage', booked.id);
    }

    console.error('idea failed', error instanceof Error ? error.message : error);
    return json({ error: 'não deu para pedir outra ideia' }, 500);
  }
});
