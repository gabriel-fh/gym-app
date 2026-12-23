/**
 * The verdict on a phase without the network, so the app's test suite runs it: what is
 * asked of the model and what of its answer is let through.
 */

import { jsonIn } from './ai.ts';

export type Review = {
  verdict: string;
  keep: string[];
  change: string[];
  next_goal: string;
  watch: string[];
};

export const REVIEW_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: ['verdict', 'keep', 'change', 'next_goal', 'watch'],
  properties: {
    verdict: { type: 'string', description: 'O que a fase entregou, de duas a quatro frases.' },
    keep: {
      type: 'array',
      items: { type: 'string' },
      description: 'O que manteria na próxima fase, no máximo quatro itens.',
    },
    change: {
      type: 'array',
      items: { type: 'string' },
      description: 'O que mudaria, no máximo quatro itens.',
    },
    next_goal: { type: 'string', description: 'O objetivo da próxima fase, em uma frase.' },
    watch: {
      type: 'array',
      items: { type: 'string' },
      description: 'Sinais de alerta, como dor recorrente. Vazio se não houver.',
    },
  },
} as const;

export const REVIEW_SYSTEM = `Você avalia uma fase de treino de calistenia que acabou de fechar.

Regras:
- Português do Brasil, direto, sem saudação e sem elogio vazio.
- Os números vêm no relatório. Não invente nenhum e não recalcule nada.
- Aderência baixa é fato, não defeito de caráter: diga o que fazer com ela.
- Dor repetida em articulação pesa mais que qualquer meta.
- Nunca use travessão nem emoji.`;

/** The review in an answer, or null when a part of it is missing. */
export function readReview(text: string): Review | null {
  const raw = (jsonIn(text) ?? {}) as Record<string, unknown>;
  const line = (value: unknown) => (typeof value === 'string' ? value.trim() : '');
  const list = (value: unknown) =>
    Array.isArray(value) && value.every((item) => typeof item === 'string')
      ? value.map(line).filter(Boolean)
      : null;

  const verdict = line(raw.verdict);
  const goal = line(raw.next_goal);
  const keep = list(raw.keep);
  const change = list(raw.change);
  const watch = list(raw.watch);

  return verdict && goal && keep && change && watch
    ? { verdict, keep, change, next_goal: goal, watch }
    : null;
}

/** The review as the app shows it. */
export function summaryOf(review: Review): string {
  const joined = (items: readonly string[]) =>
    items.map((item) => item.replace(/\.$/, '')).join('; ');

  return [
    review.verdict,
    review.keep.length > 0 ? `Manter: ${joined(review.keep)}.` : '',
    review.change.length > 0 ? `Mudar: ${joined(review.change)}.` : '',
    `Próxima fase: ${review.next_goal}`,
    review.watch.length > 0 ? `De olho: ${joined(review.watch)}.` : '',
  ]
    .filter(Boolean)
    .join('\n\n');
}
