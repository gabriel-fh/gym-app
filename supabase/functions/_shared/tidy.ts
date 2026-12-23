/**
 * Takes out of an answer the dashes and emojis the model writes even when told not to.
 * Worked out without the network, so the app cleans the answers stored before this too.
 */

/** Signs for a minus or a joined word, which are a hyphen here. */
const HYPHENS = /[\u2010\u2011\u2012\u2212]/g;
const SPACES = /[\u00a0\u2009\u202f]/g;
const PICTURE_SET =
  '\\u{1f000}-\\u{1faff}\\u{2600}-\\u{27bf}\\u{2b00}-\\u{2bff}\\u{2300}-\\u{23ff}\\u{fe0f}\\u{200d}\\u{20e3}\\u{e0020}-\\u{e007f}';
const PICTURES = `[${PICTURE_SET}]+`;
const OPENING_PICTURE = new RegExp(`(^|\\n)[ \\t]*${PICTURES}[ \\t]*`, 'gu');
const PICTURE = new RegExp(`[ \\t]*${PICTURES}`, 'gu');
const DASH = '[\\u2013\\u2014\\u2015]+';

const DASHES: readonly [RegExp, string][] = [
  // At the start of a line it was a list.
  [new RegExp(`(^|\\n)([ \\t]*)${DASH}[ \\t]*`, 'g'), '$1$2- '],
  [new RegExp(`[ \\t]*${DASH}[ \\t]*(?=\\n|$)`, 'g'), ''],
  // Between numbers a comma would make two of a range.
  [new RegExp(`(\\d[ \\t]*)${DASH}(?=[ \\t]*\\d)`, 'g'), '$1-'],
  [new RegExp(`([.,;:!?])[ \\t]*${DASH}[ \\t]*`, 'g'), '$1 '],
  [new RegExp(`(\\S\\*\\*)[ \\t]+${DASH}[ \\t]*`, 'g'), '$1: '],
  [new RegExp(`([^\\s])${DASH}(?=\\S)`, 'g'), '$1-'],
  [new RegExp(`[ \\t]*${DASH}[ \\t]*`, 'g'), ', '],
];

export function tidy(text: string): string {
  const plain = text
    .replace(HYPHENS, '-')
    .replace(SPACES, ' ')
    .replace(OPENING_PICTURE, '$1')
    .replace(PICTURE, '');

  return DASHES.reduce((now, [from, to]) => now.replace(from, to), plain);
}

/** What a read may end on that only the next one explains: blanks, dashes, emojis, half of one. */
const UNSETTLED = new RegExp(`[\\s\\u2013\\u2014\\u2015\\ud800-\\udbff${PICTURE_SET}]*$`, 'u');

/** The same for an answer that is still arriving, cut anywhere. What is still unsettled at its end is dropped. */
export function tidyReader(onText: (text: string) => void) {
  let held = '';
  // The end of what was given out, as far back as a rule looks.
  let before = '';

  const give = (text: string) => {
    const clean = tidy(before + text).slice(before.length);
    if (clean) {
      before = (before + clean).slice(-3);
      onText(clean);
    }
  };

  return {
    push(chunk: string) {
      const text = held + chunk;
      const at = UNSETTLED.exec(text)?.index ?? text.length;
      held = text.slice(at);
      give(text.slice(0, at));
    },
    end() {
      held = '';
    },
  };
}
