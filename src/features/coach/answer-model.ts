import { tidy } from '../../../supabase/functions/_shared/tidy';

export type Span = { text: string; strong: boolean };

export type Block =
  | { kind: 'text'; spans: Span[] }
  /** The marker is the number of a numbered line, or null for a plain dot. */
  | { kind: 'item'; marker: string | null; spans: Span[] };

const TITLE = /^#{1,6}\s+/;
const BULLET = /^[-*•]\s+/;
const NUMBER = /^(\d{1,2})[.)]\s+/;
const RULE = /^([-*_])(\s*\1){2,}$/;
const ITALIC = /(^|[^\w*])\*([^\s*](?:[^*]*[^\s*])?)\*(?![\w*])/g;

/**
 * Reads the little formatting the coach is told to use: bold and lists. Anything else it
 * writes comes out as plain words. An answer still arriving is read the same way, so a bold
 * not closed yet is already bold and its asterisks never show.
 */
export function blocksOf(answer: string): Block[] {
  const blocks: Block[] = [];
  let open: string[] = [];

  const close = () => {
    if (open.length > 0) {
      blocks.push({ kind: 'text', spans: spansOf(open.join('\n')) });
      open = [];
    }
  };

  for (const raw of tidy(answer).split('\n')) {
    const line = raw.trim();
    const number = NUMBER.exec(line);
    const mark = number ?? BULLET.exec(line);

    if (!line || RULE.test(line)) {
      close();
    } else if (mark) {
      close();
      const spans = spansOf(line.slice(mark[0].length));
      if (spans.length > 0) {
        blocks.push({ kind: 'item', marker: number ? `${number[1]}.` : null, spans });
      }
    } else if (TITLE.test(line)) {
      close();
      const text = wordsOf(spansOf(line.replace(TITLE, '')));
      blocks.push({ kind: 'text', spans: [{ text, strong: true }] });
    } else {
      open.push(line);
    }
  }
  close();

  return blocks;
}

function spansOf(text: string): Span[] {
  return text
    .split('**')
    .map((part, index) => ({
      text: part.replace(ITALIC, '$1$2').replace(/`/g, ''),
      strong: index % 2 === 1,
    }))
    .filter((span) => span.text !== '');
}

function wordsOf(spans: readonly Span[]): string {
  return spans.map((span) => span.text).join('');
}

/** The answer without marks, to paste anywhere. */
export function plainOf(answer: string): string {
  return blocksOf(answer)
    .map((block, index, all) => {
      const words = wordsOf(block.spans);
      const line = block.kind === 'item' ? `${block.marker ?? '-'} ${words}` : words;
      const listed = block.kind === 'item' && all[index - 1]?.kind === 'item';
      return index === 0 ? line : `${listed ? '\n' : '\n\n'}${line}`;
    })
    .join('');
}

/** The answer as it is said: each line ends in a stop, or the voice runs them together. */
export function spokenOf(answer: string): string {
  return blocksOf(answer)
    .flatMap((block) => wordsOf(block.spans).split('\n'))
    .map((line) => (/[.,;:!?]$/.test(line) ? line : `${line}.`))
    .join('\n');
}
