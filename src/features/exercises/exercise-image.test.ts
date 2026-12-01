const mockSign = jest.fn();

jest.mock('./media', () => ({
  EXERCISE_BUCKET: 'exercise-media',
  signExerciseImages: (...args: unknown[]) => mockSign(...args),
}));

import { forgetSignedUrls, requestSignedUrl, signedUrlOf } from './exercise-image';

describe('signing exercise pictures', () => {
  beforeEach(() => {
    forgetSignedUrls();
    mockSign.mockReset();
    jest.useFakeTimers();
  });

  afterEach(() => jest.useRealTimers());

  it('asks for the pictures of one moment in a single request', async () => {
    mockSign.mockResolvedValue({ a: 'url-a', b: 'url-b' });

    const both = Promise.all([requestSignedUrl('a'), requestSignedUrl('b'), requestSignedUrl('a')]);
    jest.runAllTimers();

    await expect(both).resolves.toEqual(['url-a', 'url-b', 'url-a']);
    expect(mockSign).toHaveBeenCalledTimes(1);
    expect(mockSign.mock.calls[0][0]).toEqual(['a', 'b']);
  });

  it('serves a URL still good without asking again', async () => {
    mockSign.mockResolvedValue({ a: 'url-a' });
    const first = requestSignedUrl('a');
    jest.runAllTimers();
    await first;

    await expect(requestSignedUrl('a')).resolves.toBe('url-a');
    expect(mockSign).toHaveBeenCalledTimes(1);
  });

  it('signs again once the URL is close to dying', async () => {
    mockSign.mockResolvedValue({ a: 'url-a' });
    const first = requestSignedUrl('a');
    jest.runAllTimers();
    await first;

    expect(signedUrlOf('a', Date.now() + 56 * 60 * 1000)).toBeNull();
  });

  it('renews a URL that failed even while it looks good', async () => {
    mockSign.mockResolvedValueOnce({ a: 'old' }).mockResolvedValueOnce({ a: 'new' });
    const first = requestSignedUrl('a');
    jest.runAllTimers();
    await first;

    const renewed = requestSignedUrl('a', true);
    jest.runAllTimers();

    await expect(renewed).resolves.toBe('new');
  });

  it('answers nothing without signal', async () => {
    mockSign.mockRejectedValue(new Error('offline'));
    const result = requestSignedUrl('a');
    jest.runAllTimers();

    await expect(result).resolves.toBeNull();
    expect(signedUrlOf('a')).toBeNull();
  });
});
