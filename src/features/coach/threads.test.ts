import {
  ABANDONED_MS,
  TITLE_MAX,
  idFrom,
  sendState,
  threadTitle,
} from '../../../supabase/functions/_shared/threads';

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
    expect(idFrom(undefined)).toBeNull();
    expect(idFrom(null)).toBeNull();
    expect(idFrom('0D6B2C1E-1111-4222-8333-944455556666')).toBe(
      '0d6b2c1e-1111-4222-8333-944455556666',
    );
    expect(idFrom('x')).toBe('invalid');
    expect(idFrom(42)).toBe('invalid');
  });

  it('tells what a repeated send has come to', () => {
    const now = Date.parse('2026-12-01T12:00:00Z');
    const at = (ms: number, same = true) => ({ createdAt: new Date(now - ms).toISOString(), same });

    expect(sendState(null, false, now)).toBe('new');
    expect(sendState(at(1000), true, now)).toBe('answered');
    expect(sendState(at(1000), false, now)).toBe('running');
    expect(sendState(at(ABANDONED_MS + 1000), false, now)).toBe('abandoned');
    expect(sendState(at(ABANDONED_MS + 1000), true, now)).toBe('answered');
    expect(sendState(at(1000, false), true, now)).toBe('mismatch');
  });
});
