/**
 * What the coach is told and what it remembers of a conversation, worked out without the
 * network, so the app's test suite runs it.
 */

import type { Turn } from './ai.ts';
import { tidy, tidyReader } from './tidy.ts';

/** What the coach is, in the app's own voice. Sent with every question, so it stays short. */
export const COACH_SYSTEM = `Você é o coach de calistenia deste app. Português do Brasil, direto e curto. Sem saudação.
- Use só os números do treino dele, abaixo. Se faltar dado, diga o que falta em uma linha.
- Nunca diga que ele fez ou melhorou algo que os números não mostram. Sobre carga, siga o que está escrito ao lado de cada movimento.
- Dor em articulação: parar e descansar, acima de qualquer meta. Você não é médico: dor que não passa, inchaço ou travamento pede um profissional.
- Escreva para ler no celular, no meio do treino. Primeiro a resposta, em uma ou duas frases curtas. Ao falar de dois ou mais movimentos ou passos, ponha cada um na sua linha, assim:
- **Nome do movimento:** 4x de 3 a 5 reps, descanso 150 s. Mantenha a carga.
- Em negrito, só o nome do movimento ou o número que decide. Linha em branco entre assuntos. Sem título, tabela, itálico ou lista dentro de lista.
- Proibido usar travessão, meia-risca e emoji. Use vírgula, dois-pontos ou ponto.
- Termine sempre com uma linha à parte, que ele não vê: "[nota]" e, em até 25 palavras, o que ficou decidido, com movimentos, números e dores citadas.`;

export type StoredTurn = { role: 'user' | 'assistant'; content: string; note: string | null };

/** Messages read back. Past the whole ones they cost a line each, so there can be many. */
export const HISTORY_MESSAGES = 40;
/** The last exchanges go word for word: "e se for menos?" is about them. */
const WHOLE_EXCHANGES = 2;
/** An old question goes whole; this only holds back one that was a pasted page. */
const OLD_QUESTION = 600;
/** What stands in for an answer stored without a note. */
const OLD_ANSWER = 200;
const NOTE_MAX = 300;
const PAINS_KEPT = 3;
const PAIN_MAX = 200;
const PAIN =
  /\b(dor|dores|d[oó]i|doeu|doendo|dolorid\w*|pontada|fisgada|incha\w*|machuc\w*|les[aã]o|lesion\w*|incomod\w*|incômodo)\b/i;

/**
 * What he said hurts, in his words. A summary line was not enough: seven messages later
 * the model sent him back to the movement that had hurt.
 */
export function painsIn(rows: readonly StoredTurn[]): string[] {
  return rows
    .filter((row) => row.role === 'user' && PAIN.test(row.content))
    .slice(-PAINS_KEPT)
    .map((row) => clip(row.content, PAIN_MAX));
}

/**
 * The conversation, oldest first, as it is sent: old exchanges in a line each, inside the
 * instructions so the coach does not take the short lines for the way it should answer,
 * and the last ones whole, with their notes, which also shows it the note is expected.
 */
export function historyOf(rows: readonly StoredTurn[]): { earlier: string | null; turns: Turn[] } {
  const asked = rows.flatMap((row, index) => (row.role === 'user' ? [index] : []));
  const split = asked.at(-WHOLE_EXCHANGES) ?? asked[0] ?? rows.length;

  const earlier = rows
    .slice(0, split)
    .map((row) =>
      row.role === 'user'
        ? `Ele: ${clip(row.content, OLD_QUESTION)}`
        : `Você: ${tidy(row.note ?? clip(row.content, OLD_ANSWER))}`,
    );

  return {
    earlier: earlier.length > 0 ? earlier.join('\n') : null,
    turns: rows.slice(split).map((row) => ({
      role: row.role,
      // An answer from before the cleaning would teach the dashes back to the model.
      content:
        row.role === 'user'
          ? row.content
          : tidy(row.note ? `${row.content}\n[nota] ${row.note}` : row.content),
    })),
  };
}

function clip(text: string, max: number): string {
  const flat = text.replace(/\s+/g, ' ').trim();
  if (flat.length <= max) {
    return flat;
  }
  const cut = flat.slice(0, max);
  const space = cut.lastIndexOf(' ');
  return `${space > max / 2 ? cut.slice(0, space) : cut}...`;
}

/** Everything the coach is told before the turns, the part that never changes first. */
export function coachSystem(
  context: string,
  earlier: string | null,
  pains: readonly string[] = [],
): string {
  return [
    COACH_SYSTEM,
    `O treino dele, hoje:\n${context}`,
    earlier ? `O que vocês já disseram nesta conversa, em resumo:\n${earlier}` : null,
    pains.length > 0
      ? `Dor que ele contou nesta conversa: ${pains.map((pain) => `"${pain}"`).join(' ')} Até ele dizer que passou, o movimento que doeu está suspenso: não mande fazer nem manter, com carga nenhuma, mesmo que esteja no treino de hoje.`
      : null,
  ]
    .filter(Boolean)
    .join('\n\n');
}

/** Wherever it comes: the model does not always give it a line, nor always in Portuguese. */
const MARK = /[\s*]*\[not[ae]\][\s:*]*/i;
/** The end of a read that may be the start of the mark, blank space included. */
const MAYBE = /[\s*]*(?:\[(?:n(?:o(?:t[ae]?)?)?)?)?$/i;

/**
 * Splits the answer, as it arrives, into the words for the person and the coach's note on
 * them. Whatever could be the start of the note is held until the next read says.
 */
export function noteReader(onText: (text: string) => void) {
  let shown = '';
  let held = '';
  let note: string | null = null;

  const words = tidyReader((text) => {
    shown += text;
    onText(text);
  });
  const show = words.push;

  return {
    push(chunk: string) {
      if (note !== null) {
        note += chunk;
        return;
      }

      const text = held + chunk;
      const mark = MARK.exec(text);
      if (mark) {
        held = '';
        show(text.slice(0, mark.index));
        note = text.slice(mark.index + mark[0].length);
        return;
      }

      const at = MAYBE.exec(text)?.index ?? text.length;
      held = text.slice(at);
      show(text.slice(0, at));
    },
    end(): { text: string; note: string | null } {
      if (note === null) {
        show(held);
        words.end();
        return { text: shown, note: null };
      }

      words.end();
      const line = tidy(note)
        .replace(/\s+/g, ' ')
        .replace(/^[\s:*]+|[\s*]+$/g, '')
        .trim();
      // Nothing but a note: it was the answer, put in the wrong place.
      if (!shown.trim() && line) {
        show(line);
        return { text: shown, note: null };
      }
      return { text: shown, note: line ? clip(line, NOTE_MAX) : null };
    },
  };
}
