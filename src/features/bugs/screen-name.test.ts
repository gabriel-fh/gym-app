import { routePattern } from './model';
import { screenName } from './screen-name';

it('names the screen a bug was noted on', () => {
  expect(screenName(routePattern(['(tabs)', 'profile']))).toBe('Perfil');
  expect(screenName(routePattern(['(tabs)']))).toBe('Treino');
  expect(screenName(routePattern(['exercise', '[id]']))).toBe('Exercício do treino');
});

it('keeps a route it does not know', () => {
  expect(screenName('/gone')).toBe('/gone');
});
