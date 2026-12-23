import { plan } from './fixture';
import { portionOf, shareOf } from './portion';

it('says how much first and of what after', () => {
  expect(portionOf('150 g de frango')).toEqual({ amount: '150 g', name: 'frango' });
  expect(portionOf('200 ml de leite')).toEqual({ amount: '200 ml', name: 'leite' });
  expect(portionOf('3 ovos')).toEqual({ amount: '3 ovos', name: '' });
  expect(portionOf('repolho refogado')).toEqual({ amount: 'Repolho', name: 'refogado' });
  expect(portionOf('folhas')).toEqual({ amount: 'Folhas', name: '' });
});

it('gives the larger portion the wider picture', () => {
  expect(shareOf('250 g de batata-doce')).toBeGreaterThan(shareOf('105 g de arroz'));
  expect(shareOf('105 g de arroz')).toBeGreaterThan(shareOf('35 g de feijão'));
  expect(shareOf('0,5 l de leite')).toBeCloseTo(Math.sqrt(500));
});

it('sizes every item of the menu', () => {
  for (const meal of plan.meals) {
    expect(meal.items.length).toBeLessThanOrEqual(4);
    for (const item of meal.items) {
      expect(shareOf(item.text)).toBeGreaterThan(0);
    }
  }
});
