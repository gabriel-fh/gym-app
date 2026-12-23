import { act, renderHook } from '@testing-library/react-native';
import {
  forgetSignedUrls,
  requestSignedUrl,
  resetExerciseImages,
  resumeExerciseImages,
  signedUrlOf,
  trackImageWork,
  useExerciseImage,
} from './exercise-image';

const mockSign = jest.fn();

jest.mock('./media', () => ({
  EXERCISE_BUCKET: 'exercise-media',
  signExerciseImages: (...args: unknown[]) => mockSign(...args),
}));

jest.mock('@react-native-community/netinfo', () => ({
  useNetInfo: () => ({ isConnected: true, isInternetReachable: true }),
}));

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

  it('drops a signature that answers after the account was left', async () => {
    let answer: (urls: Record<string, string>) => void = () => undefined;
    mockSign.mockReturnValue(new Promise((resolve) => (answer = resolve)));
    const late = requestSignedUrl('user/a/photo.jpg');
    jest.runAllTimers();

    void resetExerciseImages();
    answer({ 'user/a/photo.jpg': 'url-of-a' });

    await expect(late).resolves.toBeNull();
    expect(signedUrlOf('user/a/photo.jpg')).toBeNull();
  });

  it('answers nothing to what was still waiting to be sent when the account is left', async () => {
    mockSign.mockResolvedValue({ a: 'url-a' });
    const waiting = requestSignedUrl('a');

    void resetExerciseImages();
    jest.runAllTimers();

    await expect(waiting).resolves.toBeNull();
    expect(mockSign).not.toHaveBeenCalled();
  });

  it('starts nothing while the account is being left', async () => {
    void resetExerciseImages();

    await expect(requestSignedUrl('a')).resolves.toBeNull();
    expect(mockSign).not.toHaveBeenCalled();

    resumeExerciseImages();
    mockSign.mockResolvedValue({ a: 'url-a' });
    const after = requestSignedUrl('a');
    jest.runAllTimers();
    await expect(after).resolves.toBe('url-a');
  });

  it('waits for disk work of the account it leaves', async () => {
    let finish: () => void = () => undefined;
    void trackImageWork(new Promise<void>((resolve) => (finish = resolve)));
    let settled = false;
    void resetExerciseImages().then(() => (settled = true));

    for (let turn = 0; turn < 5; turn += 1) {
      await Promise.resolve();
    }
    expect(settled).toBe(false);

    finish();
    for (let turn = 0; turn < 5; turn += 1) {
      await Promise.resolve();
    }
    expect(settled).toBe(true);
  });

  it('answers nothing without signal', async () => {
    mockSign.mockRejectedValue(new Error('offline'));
    const result = requestSignedUrl('a');
    jest.runAllTimers();

    await expect(result).resolves.toBeNull();
    expect(signedUrlOf('a')).toBeNull();
  });
});

describe('signing once', () => {
  beforeEach(() => {
    forgetSignedUrls();
    mockSign.mockReset();
    jest.useFakeTimers();
  });

  afterEach(() => jest.useRealTimers());

  it('waits for the signature under way instead of asking for another', async () => {
    let answer: (urls: Record<string, string>) => void = () => undefined;
    mockSign.mockReturnValue(new Promise((resolve) => (answer = resolve)));

    const first = requestSignedUrl('a');
    jest.runAllTimers();
    const second = requestSignedUrl('a');
    jest.runAllTimers();
    answer({ a: 'url-a' });

    await expect(Promise.all([first, second])).resolves.toEqual(['url-a', 'url-a']);
    expect(mockSign).toHaveBeenCalledTimes(1);
  });

  it('leaves a picture already shown from the disk where it is', async () => {
    mockSign.mockResolvedValue({ a: 'url-a' });
    const { result } = await renderHook(() => useExerciseImage('a'));
    const shown = result.current?.source.uri;

    await act(async () => result.current?.onLoad());
    await act(async () => {
      jest.runAllTimers();
    });

    expect(result.current?.source.uri).toBe(shown);
  });
});

describe('showing an exercise picture', () => {
  beforeEach(() => {
    forgetSignedUrls();
    mockSign.mockReset();
    jest.useFakeTimers();
  });

  afterEach(() => jest.useRealTimers());

  function deferred() {
    let answer: (urls: Record<string, string>) => void = () => undefined;
    const promise = new Promise<Record<string, string>>((resolve) => (answer = resolve));
    return { promise, answer };
  }

  it.each([
    ['the failure answers first', true],
    ['the signature answers first', false],
  ])('keeps a valid signature over a failed renewal when %s', async (_, failureFirst) => {
    const first = deferred();
    const renewal = deferred();
    mockSign.mockReturnValueOnce(first.promise).mockReturnValueOnce(renewal.promise);

    const { result } = await renderHook(() => useExerciseImage('a'));
    await act(async () => {
      jest.runAllTimers();
    });

    // The picture is not on disk, so the unsigned address fails and a renewal goes out.
    await act(async () => {
      result.current?.onError();
    });
    await act(async () => {
      jest.runAllTimers();
    });

    await act(async () => {
      if (failureFirst) {
        renewal.answer({});
        await Promise.resolve();
        first.answer({ a: 'url-a' });
      } else {
        first.answer({ a: 'url-a' });
        await Promise.resolve();
        renewal.answer({});
      }
    });

    expect(result.current?.source.uri).toBe('url-a');
  });
});
