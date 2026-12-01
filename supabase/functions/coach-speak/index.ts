import { createClient } from 'npm:@supabase/supabase-js@2.49.4';

import { CORS, json } from '../_shared/claude.ts';

/**
 * Characters a month. Azure's free tier gives 500k and the free account never bills on
 * its own, so this ceiling is not about money: it is there so a loop in the app cannot
 * burn the whole month in an afternoon and leave the voice dead for three weeks.
 */
function monthlyChars(): number {
  const raw = Number(Deno.env.get('TTS_MONTHLY_CHARS') ?? '400000');

  return Number.isFinite(raw) && raw > 0 ? raw : 400_000;
}

/** The voice, as a secret, so trading it for another one costs no deploy. */
function voiceName(): string {
  return Deno.env.get('AZURE_SPEECH_VOICE')?.trim() || 'pt-BR-ThalitaMultilingualNeural';
}

/** Longest answer read in one go. The coach is told to be short; this is the guard. */
const MAX_CHARS = 3000;

function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

/** What the month has spent so far, in characters. */
async function spentThisMonth(
  admin: ReturnType<typeof createClient>,
  userId: string,
): Promise<number> {
  const since = new Date();
  since.setDate(1);
  since.setHours(0, 0, 0, 0);

  const { data, error } = await admin
    .from('tts_usage')
    .select('chars')
    .eq('user_id', userId)
    .gte('created_at', since.toISOString());

  // An unread balance is not zero: the voice waits instead of going out unchecked.
  if (error) {
    throw new Error(error.message);
  }

  return (data ?? []).reduce((total, row) => total + Number(row.chars), 0);
}

Deno.serve(async (request) => {
  if (request.method === 'OPTIONS') {
    return new Response('ok', { headers: CORS });
  }

  const authorization = request.headers.get('Authorization');

  if (!authorization) {
    return json({ error: 'sem credencial' }, 401);
  }

  const key = Deno.env.get('AZURE_SPEECH_KEY')?.trim();
  const region = Deno.env.get('AZURE_SPEECH_REGION')?.trim();

  if (!key || !region) {
    return json({ error: 'a voz não está configurada', code: 'no-key' }, 503);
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
    messageId?: string;
    text?: string;
  } | null;

  const text = body?.text?.trim().slice(0, MAX_CHARS);
  const messageId = body?.messageId?.trim();

  if (!text || !messageId) {
    return json({ error: 'nada para falar' }, 400);
  }

  const admin = createClient(
    Deno.env.get('SUPABASE_URL') ?? '',
    Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '',
  );

  let spent: number;

  try {
    spent = await spentThisMonth(admin, user.id);
  } catch {
    return json(
      { error: 'não deu para conferir o limite de voz. Tente de novo.', code: 'balance' },
      503,
    );
  }

  if (spent + text.length > monthlyChars()) {
    return json({ error: 'o limite de voz do mês acabou', code: 'budget' }, 429);
  }

  const voice = voiceName();

  const ssml =
    `<speak version="1.0" xmlns="http://www.w3.org/2001/10/synthesis" xml:lang="pt-BR">` +
    `<voice name="${voice}">${escapeXml(text)}</voice></speak>`;

  const answer = await fetch(`https://${region}.tts.speech.microsoft.com/cognitiveservices/v1`, {
    method: 'POST',
    headers: {
      'Ocp-Apim-Subscription-Key': key,
      'Content-Type': 'application/ssml+xml',
      'X-Microsoft-OutputFormat': 'audio-24khz-48kbitrate-mono-mp3',
      'User-Agent': 'gym-app',
    },
    body: ssml,
  });

  if (!answer.ok) {
    const detail = await answer.text().catch(() => '');
    console.error('azure tts', answer.status, detail.slice(0, 300));

    return json({ error: 'a voz não respondeu', code: 'upstream' }, 502);
  }

  const audio = await answer.arrayBuffer();

  await admin.from('tts_usage').insert({
    user_id: user.id,
    message_id: messageId,
    voice,
    chars: text.length,
  });

  return new Response(audio, {
    headers: { ...CORS, 'Content-Type': 'audio/mpeg', 'Cache-Control': 'no-store' },
  });
});
