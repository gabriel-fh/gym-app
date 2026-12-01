import { TITLE_MAX, threadIdFrom, threadTitle } from '../../../supabase/functions/_shared/threads';

describe('coach conversations', () => {
  it('names a conversation after its first question', () => {
    expect(threadTitle('  Como   progredir\nna barra?  ')).toBe('Como progredir na barra?');
  });

  it('cuts a long question at a word', () => {
    const title = threadTitle(
      'Estou sentindo o cotovelo depois da barra pronada e queria saber se devo parar a fase',
    );

    expect(title.endsWith('...')).toBe(true);
    expect(title.length).toBeLessThanOrEqual(TITLE_MAX + 3);
    expect(title).not.toMatch(/\s\.\.\.$/);
    expect(title.startsWith('Estou sentindo o cotovelo')).toBe(true);
  });

  it('takes a conversation id only when it is a uuid', () => {
    expect(threadIdFrom(undefined)).toBeNull();
    expect(threadIdFrom(null)).toBeNull();
    expect(threadIdFrom('0D6B2C1E-1111-4222-8333-944455556666')).toBe(
      '0d6b2c1e-1111-4222-8333-944455556666',
    );
    expect(threadIdFrom('x')).toBe('invalid');
    expect(threadIdFrom(42)).toBe('invalid');
  });
});
