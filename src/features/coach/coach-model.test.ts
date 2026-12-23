import {
  coachSystem,
  historyOf,
  noteReader,
  painsIn,
  type StoredTurn,
} from '../../../supabase/functions/_shared/coach-model';
import { readReview, summaryOf } from '../../../supabase/functions/_shared/review-model';

const user = (content: string): StoredTurn => ({ role: 'user', content, note: null });
const coach = (content: string, note: string | null = null): StoredTurn => ({
  role: 'assistant',
  content,
  note,
});

function read(chunks: string[]) {
  let live = '';
  const reader = noteReader((text) => (live += text));
  chunks.forEach((chunk) => reader.push(chunk));
  const end = reader.end();
  expect(live).toBe(end.text);
  return end;
}

describe('noteReader', () => {
  const answer = 'Troque pela inclinada.\n\n[nota] inclinada 3x8, dor no ombro';

  it('hides the note wherever the reads cut it', () => {
    for (let size = 1; size <= answer.length; size += 1) {
      const chunks = answer.match(new RegExp(`[\\s\\S]{1,${size}}`, 'g')) ?? [];
      expect(read(chunks)).toEqual({
        text: 'Troque pela inclinada.',
        note: 'inclinada 3x8, dor no ombro',
      });
    }
  });

  it('keeps an answer without a note as it is, brackets included', () => {
    expect(read(['Faça [3', '] séries [not', 'urno] hoje.\n'])).toEqual({
      text: 'Faça [3] séries [noturno] hoje.',
      note: null,
    });
  });

  it('hides a note put on the same line, or marked in English', () => {
    for (const mark of [' [nota] ', ' [note] ', '. [Nota]: ']) {
      const answer = `Mantenha a carga${mark}barra 4x5`;
      for (let size = 1; size <= answer.length; size += 1) {
        const chunks = answer.match(new RegExp(`[\\s\\S]{1,${size}}`, 'g')) ?? [];
        const { text, note } = read(chunks);
        expect(text).not.toMatch(/\[|barra/);
        expect(note).toBe('barra 4x5');
      }
    }
  });

  it('takes the mark in bold or in capitals', () => {
    expect(read(['Mantenha.\n**[Nota]** barra 4x5'])).toEqual({
      text: 'Mantenha.',
      note: 'barra 4x5',
    });
  });

  it('shows an answer that came only as a note', () => {
    expect(read(['[nota] mantenha 4x5'])).toEqual({ text: 'mantenha 4x5', note: null });
  });

  it('has no note when the mark came alone', () => {
    expect(read(['Mantenha.\n[nota] '])).toEqual({ text: 'Mantenha.', note: null });
  });
});

describe('painsIn', () => {
  const rows = [
    user('Senti uma pontada no ombro na flexão'),
    coach('Pare a flexão. A dor deve passar.'),
    user('Quanto descanso?'),
    coach('90 segundos.'),
    user('Meu cotovelo dói'),
    coach('Pare.'),
  ];

  it('keeps what he said hurts, in his words, however long ago', () => {
    expect(painsIn(rows)).toEqual(['Senti uma pontada no ombro na flexão', 'Meu cotovelo dói']);
    expect(painsIn([user('Quanto descanso?'), coach('A dor passa.')])).toEqual([]);
  });

  it('says it last, after the summary', () => {
    const text = coachSystem('contexto', 'resumo', painsIn(rows));

    expect(text.indexOf('"Meu cotovelo dói"')).toBeGreaterThan(text.indexOf('resumo'));
    expect(coachSystem('contexto', null)).not.toContain('Dor que ele contou');
  });
});

describe('historyOf', () => {
  it('sends the last two exchanges whole and the older ones in a line', () => {
    const { earlier, turns } = historyOf([
      user('Senti o ombro na flexão'),
      coach('Uma explicação bem comprida.', 'inclinada 3x8'),
      user('E a barra?'),
      coach('Mantenha.', 'barra 4x5'),
      user('Quanto descanso?'),
      coach('90 segundos.'),
    ]);

    expect(earlier).toBe('Ele: Senti o ombro na flexão\nVocê: inclinada 3x8');
    expect(turns).toEqual([
      { role: 'user', content: 'E a barra?' },
      { role: 'assistant', content: 'Mantenha.\n[nota] barra 4x5' },
      { role: 'user', content: 'Quanto descanso?' },
      { role: 'assistant', content: '90 segundos.' },
    ]);
  });

  it('starts an old answer without a note by its beginning, cut at a word', () => {
    const { earlier } = historyOf([
      user('a'),
      coach('palavra '.repeat(60)),
      user('b'),
      coach('b'),
      user('c'),
      coach('c'),
    ]);
    const line = earlier?.split('\n')[1] ?? '';

    expect(line.length).toBeLessThan(220);
    expect(line).toMatch(/palavra\.\.\.$/);
  });

  it('has nothing earlier in a short conversation, and nothing at all in a new one', () => {
    expect(historyOf([user('a'), coach('b')]).earlier).toBeNull();
    expect(historyOf([])).toEqual({ earlier: null, turns: [] });
  });

  it('never opens the turns with an answer whose question was left behind', () => {
    const rows = Array.from({ length: 39 }, (_, i) => (i % 2 ? user(`p${i}`) : coach(`r${i}`)));
    expect(historyOf(rows).turns[0].role).toBe('user');
    expect(historyOf(rows).earlier?.startsWith('Você: r0')).toBe(true);
  });

  it('grows by a line per exchange, not by an answer', () => {
    const long = 'x '.repeat(280);
    const rows = Array.from({ length: 10 }, () => [
      user('Quanto faço de barra hoje?'),
      coach(long, 'barra 4x5'),
    ]).flat();
    const { earlier, turns } = historyOf(rows);
    const before = rows.reduce((sum, row) => sum + row.content.length, 0);
    const now = coachSystem('', earlier).length - coachSystem('', null).length;
    const kept = turns.reduce((sum, turn) => sum + turn.content.length, 0);

    expect((now + kept) / before).toBeLessThan(0.35);
  });
});

describe('the phase review', () => {
  const review = {
    verdict: 'Boa fase.',
    keep: ['barra.'],
    change: [],
    next_goal: '10 barras.',
    watch: [' '],
  };

  it('reads a whole review and writes it the way the app shows', () => {
    const found = readReview(JSON.stringify(review));

    expect(found && summaryOf(found)).toBe(
      'Boa fase.\n\nManter: barra.\n\nPróxima fase: 10 barras.',
    );
  });

  it('turns down one with a part missing or of another kind', () => {
    expect(readReview('sem json')).toBeNull();
    expect(readReview(JSON.stringify({ ...review, verdict: '' }))).toBeNull();
    expect(readReview(JSON.stringify({ ...review, watch: 'dor' }))).toBeNull();
  });
});
