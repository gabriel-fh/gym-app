/**
 * The part of "Outra ideia" that needs no network, so the app's tests can run it: what is
 * asked of the model, and what of its answer is let through.
 */

export const MAX_STEPS = 6;

export type MealForIdea = { title: string; items: string[]; recipe: string[] };
export type Idea = { steps: string[]; minutes: number };

export const IDEA_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: ['steps', 'minutes'],
  properties: {
    steps: {
      type: 'array',
      items: { type: 'string' },
      description: 'De um a seis passos curtos, na ordem de fazer.',
    },
    minutes: { type: 'integer', description: 'Tempo total de preparo, em minutos.' },
  },
} as const;

export const IDEA_SYSTEM = `Você sugere outro jeito simples de preparar uma refeição que já está decidida.

Regras:
- Use só os itens da refeição, nas mesmas quantidades, mais água, óleo, sal, alho, cebola e temperos secos. Nenhum outro ingrediente, nem opcional.
- Sem açúcar e sem ultraprocessado, e sem citar nenhum dos dois.
- No máximo seis passos curtos, uma ação por passo, para quem tem fogão e uma panela.
- Tem de ser diferente da receita atual.
- Sem promessa de saúde e sem número de calorias.
- Português do Brasil, direto. Nunca use travessão nem emoji.`;

export function ideaPrompt(meal: MealForIdea): string {
  return [
    `Refeição: ${meal.title}`,
    `Itens:\n${meal.items.join('\n')}`,
    `Receita atual:\n${meal.recipe.join('\n')}`,
  ].join('\n\n');
}

/** What a kitchen might add on its own. Each is let through only when the meal has it. */
const FOODS = [
  'aveia',
  'leite',
  'banana',
  'ovo',
  'frango',
  'arroz',
  'feijão',
  'batatadoce',
  'batata',
  'cenoura',
  'repolho',
  'tomate',
  'limão',
  'queijo',
  'manteiga',
  'margarina',
  'requeijão',
  'iogurte',
  'farinha de trigo',
  'macarrão',
  'pão',
  'milho',
  'carne',
  'atum',
  'sardinha',
  'bacon',
  'presunto',
  'linguiça',
  'salsicha',
  'maionese',
  'ketchup',
  'mostarda',
  'shoyu',
  'tempero pronto',
  'caldo em cubo',
  'açúcar',
  'mel',
  'adoçante',
  'achocolatado',
  'chocolate',
  'granola',
  'amendoim',
  'castanha',
] as const;

/** Lower case, with the one food of two words made one, so a potato is not a sweet one. */
function plain(text: string): string {
  return text.toLowerCase().replace(/batatas?[- ]doces?/g, 'batatadoce');
}

function names(text: string, food: string): boolean {
  return new RegExp(`(?<!\\p{L})${food}s?(?!\\p{L})`, 'u').test(text);
}

/** The foods an answer uses that the meal does not have. */
export function strays(steps: readonly string[], items: readonly string[]): string[] {
  const answer = plain(steps.join('\n')).replace(/sem (açúcar|mel)/g, '');
  const meal = plain(items.join('\n'));
  return FOODS.filter((food) => names(answer, food) && !names(meal, food));
}

/** The answer when it keeps to the rules, or null when it does not. */
export function readIdea(raw: unknown, items: readonly string[]): Idea | null {
  const { steps, minutes } = (raw ?? {}) as { steps?: unknown; minutes?: unknown };

  if (!Array.isArray(steps) || typeof minutes !== 'number' || !Number.isFinite(minutes)) {
    return null;
  }

  const clean = steps
    .filter((step): step is string => typeof step === 'string')
    .map((step) => step.replace(/\s*[\u2013\u2014]\s*/g, ', ').trim())
    .filter(Boolean);
  const whole = Math.round(minutes);

  return clean.length > 0 &&
    clean.length <= MAX_STEPS &&
    whole >= 1 &&
    whole <= 240 &&
    strays(clean, items).length === 0
    ? { steps: clean, minutes: whole }
    : null;
}
