import { readIdea, strays } from '../../../supabase/functions/_shared/idea-model';
import { plan } from './fixture';

const eggs = ['3 ovos cozidos', '300 g de batata-doce', 'Folhas à vontade'];
const steps = ['Cozinhe a batata-doce.', 'Refogue alho e cebola no óleo.', 'Junte os ovos.'];

it('takes an answer that keeps to the meal', () => {
  expect(readIdea({ steps, minutes: 25 }, eggs)).toEqual({ steps, minutes: 25 });
});

it('turns down an ingredient the meal does not have, sugar included', () => {
  expect(strays(['Polvilhe queijo.'], eggs)).toEqual(['queijo']);
  expect(readIdea({ steps: ['Adoce com mel.'], minutes: 5 }, eggs)).toBeNull();
  expect(strays(['Amasse a batata.'], eggs)).toEqual(['batata']);
});

it('does not mistake a word that only contains a food', () => {
  expect(strays(['De novo, mexa melhor, sem açúcar.'], ['100 g de arroz'])).toEqual([]);
});

it('turns down more than six steps, none, or no time', () => {
  expect(readIdea({ steps: Array(7).fill('Mexa.'), minutes: 5 }, eggs)).toBeNull();
  expect(readIdea({ steps: [], minutes: 5 }, eggs)).toBeNull();
  expect(readIdea({ steps, minutes: 0 }, eggs)).toBeNull();
  expect(readIdea(null, eggs)).toBeNull();
});

it('lets every saved recipe of the menu through, so the rule is not too tight', () => {
  for (const meal of plan.meals) {
    const items = meal.items.map((item) => item.text);
    expect([meal.title, strays(meal.recipe, items)]).toEqual([meal.title, []]);
  }
});
