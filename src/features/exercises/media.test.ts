jest.mock('@/lib/supabase', () => ({ supabase: {} }));

import { cacheKeyFor } from './media';

const SIGNED =
  'https://ref.supabase.co/storage/v1/object/sign/exercise-media/catalog/anim/push-up-1a2b.webp';

describe('the cache key of an exercise picture', () => {
  it('stays the same across signed URLs of one file', () => {
    expect(cacheKeyFor(`${SIGNED}?token=first`)).toBe(
      'exercise-media/catalog/anim/push-up-1a2b.webp',
    );
    expect(cacheKeyFor(`${SIGNED}?token=second`)).toBe(cacheKeyFor(`${SIGNED}?token=first`));
  });

  it('keeps the account in the key of a picture of mine', () => {
    const mine =
      'https://ref.supabase.co/storage/v1/object/sign/exercise-media/user/abc/ex-1.jpg?token=t';
    expect(cacheKeyFor(mine)).toBe('exercise-media/user/abc/ex-1.jpg');
  });

  it('leaves any other address to be cached by itself', () => {
    expect(cacheKeyFor('https://example.com/a.png')).toBeUndefined();
  });
});
