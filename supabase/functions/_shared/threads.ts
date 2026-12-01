/**
 * Conversations of the coach, worked out without the network, so the app's tests run it.
 */

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** The longest name a conversation gets from its first question. */
export const TITLE_MAX = 60;

/** The conversation a request names, or null when it names none (an older app). */
export function threadIdFrom(value: unknown): string | null | 'invalid' {
  if (value === undefined || value === null) {
    return null;
  }
  return typeof value === 'string' && UUID.test(value) ? value.toLowerCase() : 'invalid';
}

/** A conversation is named after its first question, cut at a word near the limit. */
export function threadTitle(message: string): string {
  const flat = message.replace(/\s+/g, ' ').trim();

  if (flat.length <= TITLE_MAX) {
    return flat;
  }

  const cut = flat.slice(0, TITLE_MAX);
  const space = cut.lastIndexOf(' ');
  return `${(space > TITLE_MAX / 2 ? cut.slice(0, space) : cut).trimEnd()}...`;
}
