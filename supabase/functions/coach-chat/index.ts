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
import { dayFrom, trainingContext } from '../_shared/context.ts';
import { ABANDONED_MS, idFrom, sendState, threadTitle } from '../_shared/threads.ts';

/** Messages a day. A personal app with one user needs a ceiling, not a quota system. */
const DAILY_LIMIT = 40;
/** The longest question taken. A dictated paragraph fits; a pasted log does not. */
const MAX_MESSAGE = 4000;
/** The longest answer, thinking included. It also prices the booking. */
const MAX_OUTPUT = 2000;
/**
 * Marks the end of the text and the start of an error in the stream. A record separator
 * never appears in a written answer, so the app can tell a failure from the coach's words.
 */
const FAILURE = '\u001e';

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

  const body = (await request.json().catch(() => null)) as {
    message?: unknown;
    localDate?: unknown;
    stream?: unknown;
    thread_id?: unknown;
    send_id?: unknown;
    new_thread?: unknown;
  } | null;
  // An app that reads the failure marker says so; an older one gets the failure the way
  // it has always read it, as a line of text, so neither shows the other's format raw.
  const marked = body?.stream === 2;
  const message = typeof body?.message === 'string' ? body.message.trim() : '';

  if (!message) {
    return json({ error: 'mensagem vazia' }, 400);
  }

  if (message.length > MAX_MESSAGE) {
    return json({ error: 'mensagem longa demais' }, 413);
  }

  const today = dayFrom(body?.localDate);
  const named = idFrom(body?.thread_id);
  const sendGiven = idFrom(body?.send_id);

  if (named === 'invalid') {
    return json({ error: 'conversa inválida' }, 400);
  }

  if (sendGiven === 'invalid') {
    return json({ error: 'envio inválido' }, 400);
  }

  // A send is always to a named conversation: without one there is nothing to check a
  // repeat against.
  if (sendGiven && !named) {
    return json({ error: 'envio sem conversa' }, 400);
  }

  // The app keeps one send id for a question until it is answered, so trying again after
  // a lost connection is the same send. An older app sends none, and gets one per request.
  const sendId = sendGiven ?? crypto.randomUUID();

  // The conversation is settled before anything is spent, read through the person's own
  // access so another account's is never found. Only a request that says the conversation
  // is new may make it: a late send to one deleted meanwhile is turned away instead of
  // bringing it back. One made here shows in the list only once a question lands in it.
  // An app that names none writes to the legacy conversation, which the database picks.
  let threadId: string | null = null;

  if (named) {
    const found = await db.from('coach_threads').select('id').eq('id', named).maybeSingle();

    if (!found.data) {
      if (body?.new_thread !== true) {
        return json({ error: 'esta conversa foi apagada' }, 404);
      }

      const made = await db
        .from('coach_threads')
        .insert({ id: named, user_id: user.id, title: threadTitle(message) });

      if (made.error) {
        // Made meanwhile by a second send, or the id is someone else's.
        const again = await db.from('coach_threads').select('id').eq('id', named).maybeSingle();
        // Refused also for an id deleted before, which stays deleted.
        if (!again.data) {
          return json({ error: 'esta conversa foi apagada' }, 404);
        }
      }
    }

    threadId = named;
  } else {
    const legacy = await db.from('coach_threads').select('id').eq('legacy', true).maybeSingle();
    threadId = legacy.data?.id ?? null;
  }

  // The service role writes what the person is not allowed to write themselves: the
  // coach's own messages and the usage line.
  const admin = createClient(
    Deno.env.get('SUPABASE_URL') ?? '',
    Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '',
  );

  // This request's hold on the send: what it stores and what it takes back carry it, so
  // a second request for the same send never touches the first one's rows.
  const attempt = crypto.randomUUID();

  const [question, reply] = await Promise.all([
    db
      .from('coach_messages')
      .select('created_at, thread_id, content')
      .eq('id', sendId)
      .maybeSingle(),
    db.from('coach_messages').select('content').eq('reply_to', sendId).maybeSingle(),
  ]);

  // Not knowing is not the same as nothing there: a failed read is a try-again, never a
  // reason to ask and pay as if the send were new.
  if (question.error || reply.error) {
    return json({ error: 'não deu para ler a conversa, tente de novo' }, 503);
  }

  const state = sendState(
    question.data
      ? {
          createdAt: question.data.created_at,
          same: question.data.content === message && question.data.thread_id === threadId,
        }
      : null,
    Boolean(reply.data),
    Date.now(),
  );

  if (state === 'mismatch') {
    return json({ error: 'envio repetido com outro conteúdo' }, 409);
  }

  if (state === 'answered') {
    // Answered and paid for already: the same words again, at no cost.
    return new Response(reply.data?.content ?? '', {
      headers: { ...CORS, 'Content-Type': 'text/plain; charset=utf-8' },
    });
  }

  if (state === 'running') {
    return json({ error: 'essa pergunta ainda está sendo respondida' }, 409);
  }

  let anthropic;

  try {
    anthropic = client();
  } catch {
    return json({ error: 'o coach ainda não tem chave configurada' }, 503);
  }

  const [context, history] = await Promise.all([
    trainingContext(db, user.id, today),
    threadId
      ? db
          .from('coach_messages')
          .select('role, content')
          .eq('thread_id', threadId)
          // A question taken over is already stored; it goes in once, as the new turn.
          .neq('id', sendId)
          .order('created_at', { ascending: false })
          .limit(20)
      : Promise.resolve({ data: [] as { role: string; content: string }[] }),
  ]);

  const turns = (history.data ?? [])
    .reverse()
    .map((row) => ({ role: row.role as 'user' | 'assistant', content: row.content }));

  if (state === 'abandoned') {
    // Taken over with the question locked, only while it is still old and still has no
    // answer: of two requests that both found it abandoned, the second is turned away.
    const taken = await admin.rpc('coach_take_send', {
      p_id: sendId,
      p_user: user.id,
      p_attempt: attempt,
      p_after_seconds: ABANDONED_MS / 1000,
    });

    if (taken.error || taken.data !== true) {
      return json({ error: 'essa pergunta ainda está sendo respondida' }, 409);
    }
  } else {
    // The question is stored before the booking, under the send id: a second request for
    // the same send fails here instead of paying again, and a conversation deleted
    // meanwhile is found out before anything is spent.
    const claimed = await admin.from('coach_messages').insert({
      id: sendId,
      user_id: user.id,
      role: 'user',
      content: message,
      attempt,
      ...(threadId ? { thread_id: threadId } : {}),
    });

    if (claimed.error) {
      return claimed.error.code === '23505'
        ? json({ error: 'essa pergunta ainda está sendo respondida' }, 409)
        : claimed.error.code === '23503'
          ? json({ error: 'esta conversa foi apagada' }, 404)
          : json({ error: 'não deu para guardar a pergunta' }, 500);
    }
  }

  // A question that got no answer leaves the history as it was, so sending it again is
  // a clean second try. Only while this request still holds it and nothing answered it:
  // after a store whose reply was lost, a stored answer keeps its question.
  const takeBack = () => admin.rpc('coach_take_back', { p_question: sendId, p_attempt: attempt });

  const booking = await bookCall(
    admin,
    'ai_usage',
    { user_id: user.id, function: 'coach-chat', model: modelFor('coach') },
    {
      column: 'cost_usd',
      amount: ceilingCost(
        [SYSTEM, context, ...turns.map((turn) => turn.content), message].join('\n'),
        MAX_OUTPUT,
      ),
      ceiling: monthlyBudget(),
      daily: { name: 'coach-chat', limit: DAILY_LIMIT },
    },
  );

  if ('refused' in booking) {
    await takeBack();
    return booking.refused === 'budget'
      ? json({ error: 'o teto de gasto do mês com a IA foi atingido' }, 429)
      : booking.refused === 'daily'
        ? json({ error: 'limite diário do coach atingido' }, 429)
        : json(BALANCE_UNKNOWN, 503);
  }

  // Set once the app stops reading. The answer is still read to the end and stored, since
  // it is being paid for, and a repeat of the send then gets it.
  let gone = false;

  const stream = new ReadableStream({
    async start(controller) {
      const encoder = new TextEncoder();
      const push = (text: string) => {
        if (gone) {
          return;
        }
        try {
          controller.enqueue(encoder.encode(text));
        } catch {
          gone = true;
        }
      };
      const fail = (note: string) =>
        push(marked ? `${FAILURE}${JSON.stringify({ error: note })}` : `\n[erro] ${note}`);

      let answer = '';
      let sent = false;

      try {
        const run = anthropic.messages.stream({
          model: modelFor('coach'),
          max_tokens: MAX_OUTPUT,
          system: [
            { type: 'text', text: SYSTEM, cache_control: { type: 'ephemeral' } },
            { type: 'text', text: `O treino dele, hoje:\n${context}` },
          ],
          output_config: { effort: 'medium' },
          messages: [...turns, { role: 'user', content: message }],
        });

        for await (const event of run) {
          sent = true;
          if (event.type === 'content_block_delta' && event.delta.type === 'text_delta') {
            answer += event.delta.text;
            push(event.delta.text);
          }
        }

        const final = await run.finalMessage();
        const usage = priceOf(final.usage);

        await settleUsage(admin, 'ai_usage', booking.id, {
          input_tokens: usage.inputTokens,
          output_tokens: usage.outputTokens,
          cache_read_tokens: usage.cacheReadTokens,
          cache_write_tokens: usage.cacheWriteTokens,
          cost_usd: usage.costUsd,
        });

        // Stored only while this request still holds the question, in its conversation.
        const stored = await admin.rpc('coach_store_reply', {
          p_question: sendId,
          p_attempt: attempt,
          p_id: crypto.randomUUID(),
          p_content: answer,
        });

        if (stored.error) {
          // Unclear whether it was kept: the reply to the store may be what was lost. The
          // take back keeps a stored answer, so sending again gets it; otherwise the
          // history shows neither and sending again is a clean try.
          console.error('coach-chat store', stored.error.message);
          await takeBack();
          fail('a resposta não foi salva');
        } else if (stored.data !== true) {
          // Another request holds the send now, or answered it: its rows are left alone,
          // and a repeat of the send gets what it stored.
          fail('a resposta não foi salva');
        }
      } catch (error) {
        console.error('coach-chat', error instanceof Error ? error.message : error);
        // Refused by the API before the first event, the call was not billed; any other
        // failure keeps its booking, since part of it may be.
        if (!sent && refusedByApi(error)) {
          await releaseUsage(admin, 'ai_usage', booking.id);
        }
        await takeBack();
        // The words already sent stay on the screen as a draft; the marker says they are
        // not an answer, and nothing of them is stored as one.
        fail('falhou');
      } finally {
        if (!gone) {
          try {
            controller.close();
          } catch {
            // Already closed by the app leaving.
          }
        }
      }
    },
    cancel() {
      gone = true;
    },
  });

  return new Response(stream, {
    headers: { ...CORS, 'Content-Type': 'text/plain; charset=utf-8' },
  });
});
