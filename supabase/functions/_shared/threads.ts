/**
 * Conversations of the coach, worked out without the network, so the app's tests run it.
 */

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** The longest name a conversation gets from its first question. */
export const TITLE_MAX = 60;

/** An id a request names (a conversation, a send), or null when it names none (an older app). */
export function idFrom(value: unknown): string | null | 'invalid' {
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

/**
 * How long a question can wait for its answer before it counts as abandoned: past the
 * longest an edge function runs on any plan (400 s), so it cannot still be answering.
 * Even if one did, only the attempt that holds the question may store its answer.
 */
export const ABANDONED_MS = 10 * 60_000;

export type SendState = 'new' | 'mismatch' | 'answered' | 'running' | 'abandoned';

/**
 * What a send id has come to. A repeat of an answered send gets the stored answer, one
 * still answering is turned away, and one whose run died is taken again. The id alone
 * is not the send: one that comes back with other words or for another conversation is
 * not a repeat, and gets nothing of the first.
 */
export function sendState(
  question: { createdAt: string; same: boolean } | null,
  answered: boolean,
  now: number,
): SendState {
  if (!question) {
    return 'new';
  }
  if (!question.same) {
    return 'mismatch';
  }
  if (answered) {
    return 'answered';
  }
  return now - new Date(question.createdAt).getTime() > ABANDONED_MS ? 'abandoned' : 'running';
}
