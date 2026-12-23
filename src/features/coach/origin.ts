import { z } from 'zod';

import { strings } from '@/strings';

/** Who answered, and who was meant to when it was not the first choice. */
const originSchema = z.object({
  provider: z.string(),
  model: z.string(),
  from: z
    .object({ provider: z.string(), model: z.string(), reason: z.enum(['limit', 'down']) })
    .optional(),
});

export type Origin = z.infer<typeof originSchema>;

/** The origin in a stored turn or in the stream; null for an answer that carries none. */
export function readOrigin(raw: unknown): Origin | null {
  const read = originSchema.safeParse(raw);
  return read.success ? read.data : null;
}

/** Who gave the last answer among these turns that says who did. */
export function lastOrigin(turns: readonly { origin: Origin | null }[]): Origin | null {
  return turns.findLast((turn) => turn.origin)?.origin ?? null;
}

const fill = (text: string, values: readonly string[]) =>
  values.reduce((line, value) => line.replace('%s', value), text);

/**
 * The line shown above an answer when it did not come from where the last one did: once
 * on the way to the reserve and once on the way back, never on every answer.
 */
export function noticeOf(previous: Origin | null, current: Origin | null): string | null {
  if (!current || previous?.provider === current.provider) {
    return null;
  }

  const { from } = current;
  if (from) {
    return fill(
      from.reason === 'limit' ? strings.coach.switchedLimit : strings.coach.switchedDown,
      [from.provider, from.model, current.model, current.provider],
    );
  }

  return previous ? fill(strings.coach.switchedBack, [current.provider, current.model]) : null;
}
