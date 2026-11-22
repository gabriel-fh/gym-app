import { createClient } from 'npm:@supabase/supabase-js@2.49.4';

import {
  CORS,
  client,
  json,
  modelFor,
  monthlyBudget,
  priceOf,
  spentThisMonth,
} from '../_shared/claude.ts';
import { trainingContext } from '../_shared/context.ts';

/** Messages a day. A personal app with one user needs a ceiling, not a quota system. */
const DAILY_LIMIT = 40;

/** What the coach is, in the app's own voice. */
const SYSTEM = `Você é o coach de calistenia do Gabriel dentro do app dele.

Como responder:
- Português do Brasil, direto, curto. Nada de saudação, nada de vender nada.
- Você vê o treino real dele, que vem abaixo. Use os números que estão lá e não invente nenhum.
- Se faltar dado para responder, diga o que falta em uma linha.
- Dor em articulação é sinal de parar e descansar, e isso vale mais que qualquer meta.
- Você não é médico. Dor que não passa, inchaço ou travamento: mande procurar um profissional.
- Nunca use travessão nem emoji.
- Texto corrido, sem markdown: a tela mostra o que você escrever, cru. Nada de asterisco,
  cerquilha, bloco de código ou negrito. Lista só se precisar mesmo, com hífen na frente.
- Se der para responder em três linhas, responda em três.`;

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

  const body = (await request.json().catch(() => null)) as { message?: string } | null;
  const message = body?.message?.trim();

  if (!message) {
    return json({ error: 'mensagem vazia' }, 400);
  }

  // The service role writes what the person is not allowed to write themselves: the
  // coach's own messages and the usage line.
  const admin = createClient(
    Deno.env.get('SUPABASE_URL') ?? '',
    Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '',
  );

  const since = new Date();
  since.setHours(0, 0, 0, 0);

  const { count } = await admin
    .from('ai_usage')
    .select('id', { count: 'exact', head: true })
    .eq('user_id', user.id)
    .eq('function', 'coach-chat')
    .gte('created_at', since.toISOString());

  if ((count ?? 0) >= DAILY_LIMIT) {
    return json({ error: 'limite diário do coach atingido' }, 429);
  }

  const budget = monthlyBudget();

  if (budget > 0 && (await spentThisMonth(admin, user.id)) >= budget) {
    return json({ error: 'o teto de gasto do mês com a IA foi atingido' }, 429);
  }

  const [context, history] = await Promise.all([
    trainingContext(db, user.id),
    db
      .from('coach_messages')
      .select('role, content')
      .order('created_at', { ascending: false })
      .limit(20),
  ]);

  const turns = (history.data ?? [])
    .reverse()
    .map((row) => ({ role: row.role as 'user' | 'assistant', content: row.content }));

  await admin.from('coach_messages').insert({
    id: crypto.randomUUID(),
    user_id: user.id,
    role: 'user',
    content: message,
  });

  let anthropic;

  try {
    anthropic = client();
  } catch {
    return json({ error: 'o coach ainda não tem chave configurada' }, 503);
  }

  const stream = new ReadableStream({
    async start(controller) {
      const encoder = new TextEncoder();
      let answer = '';

      try {
        const run = anthropic.messages.stream({
          model: modelFor('coach'),
          max_tokens: 2000,
          system: [
            { type: 'text', text: SYSTEM, cache_control: { type: 'ephemeral' } },
            { type: 'text', text: `O treino dele, hoje:\n${context}` },
          ],
          output_config: { effort: 'medium' },
          messages: [...turns, { role: 'user', content: message }],
        });

        for await (const event of run) {
          if (event.type === 'content_block_delta' && event.delta.type === 'text_delta') {
            answer += event.delta.text;
            controller.enqueue(encoder.encode(event.delta.text));
          }
        }

        const final = await run.finalMessage();
        const usage = priceOf(final.usage);

        await admin.from('coach_messages').insert({
          id: crypto.randomUUID(),
          user_id: user.id,
          role: 'assistant',
          content: answer,
        });

        await admin.from('ai_usage').insert({
          user_id: user.id,
          function: 'coach-chat',
          model: modelFor('coach'),
          input_tokens: usage.inputTokens,
          output_tokens: usage.outputTokens,
          cache_read_tokens: usage.cacheReadTokens,
          cache_write_tokens: usage.cacheWriteTokens,
          cost_usd: usage.costUsd,
        });
      } catch (error) {
        controller.enqueue(
          encoder.encode(`\n[erro] ${error instanceof Error ? error.message : 'falhou'}`),
        );
      } finally {
        controller.close();
      }
    },
  });

  return new Response(stream, {
    headers: { ...CORS, 'Content-Type': 'text/plain; charset=utf-8' },
  });
});
