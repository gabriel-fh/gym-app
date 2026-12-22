import { locate } from './media-path';

it('reads the bucket from the path, and an exercise picture when there is none', () => {
  expect(locate('food-media:feijao.jpg')).toEqual({ bucket: 'food-media', file: 'feijao.jpg' });
  expect(locate('user/abc/ex-1.jpg')).toEqual({
    bucket: 'exercise-media',
    file: 'user/abc/ex-1.jpg',
  });
});
