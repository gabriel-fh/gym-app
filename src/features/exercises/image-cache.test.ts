import { AppState } from 'react-native';
import { appStorage } from '@/lib/storage';
import { forgetSignedUrls, imagesPaused, trackImageWork } from './exercise-image';
import { beginLeavingImages, finishOwedEmptying, resetImageCacheForTests } from './image-cache';

const mockClearDisk = jest.fn();
const mockClearMemory = jest.fn();

jest.mock('expo-image', () => ({
  Image: {
    clearDiskCache: () => mockClearDisk(),
    clearMemoryCache: () => mockClearMemory(),
  },
}));
jest.mock('@react-native-community/netinfo', () => ({ useNetInfo: () => ({}) }));
jest.mock('./media', () => ({ EXERCISE_BUCKET: 'exercise-media', signExerciseImages: jest.fn() }));

async function flushPromises() {
  for (let turn = 0; turn < 40; turn += 1) {
    await Promise.resolve();
  }
}

describe('emptying the pictures of an account left', () => {
  beforeEach(() => {
    resetImageCacheForTests();
    forgetSignedUrls();
    appStorage.remove('images.emptyPending');
    mockClearDisk.mockReset().mockResolvedValue(true);
    mockClearMemory.mockReset().mockResolvedValue(true);
    Object.defineProperty(AppState, 'currentState', { value: 'active', configurable: true });
    jest.useFakeTimers();
  });

  afterEach(() => jest.useRealTimers());

  it('keeps pictures paused until the caches are really empty', async () => {
    mockClearDisk.mockResolvedValueOnce(false);

    beginLeavingImages().done();
    await flushPromises();
    expect(imagesPaused()).toBe(true);
    expect(appStorage.getBoolean('images.emptyPending')).toBe(true);

    await jest.advanceTimersByTimeAsync(1000);
    await flushPromises();

    expect(mockClearDisk).toHaveBeenCalledTimes(2);
    expect(imagesPaused()).toBe(false);
    expect(appStorage.getBoolean('images.emptyPending')).toBeUndefined();
  });

  it('resumes at once when the account stays', () => {
    beginLeavingImages().cancel();

    expect(imagesPaused()).toBe(false);
    expect(mockClearDisk).not.toHaveBeenCalled();
    expect(appStorage.getBoolean('images.emptyPending')).toBeUndefined();
  });

  it('finishes on start an emptying the last run left owed', async () => {
    appStorage.set('images.emptyPending', true);

    finishOwedEmptying();
    expect(imagesPaused()).toBe(true);
    await flushPromises();

    expect(mockClearDisk).toHaveBeenCalledTimes(1);
    expect(imagesPaused()).toBe(false);
  });

  it('runs one emptying that a later leaving joins, and a failed one cannot call off', async () => {
    let finishWrite: () => void = () => undefined;
    void trackImageWork(new Promise<void>((resolve) => (finishWrite = resolve)));

    beginLeavingImages().done();
    await flushPromises();

    // A second leaving starts while the first emptying waits on a write, and fails.
    const second = beginLeavingImages();
    second.cancel();
    expect(imagesPaused()).toBe(true);
    expect(appStorage.getBoolean('images.emptyPending')).toBe(true);

    // A third leaving succeeds and joins the same emptying.
    beginLeavingImages().done();
    finishWrite();
    await flushPromises();

    expect(imagesPaused()).toBe(false);
    expect(appStorage.getBoolean('images.emptyPending')).toBeUndefined();
    expect(mockClearDisk.mock.calls.length).toBeGreaterThanOrEqual(1);
  });

  it('keeps the mark and the pause for a leaving still waiting on the server', async () => {
    let finishWrite: () => void = () => undefined;
    void trackImageWork(new Promise<void>((resolve) => (finishWrite = resolve)));

    beginLeavingImages().done();
    await flushPromises();

    // The next account taps Sair; its sign out is still on its way when the first ends.
    const next = beginLeavingImages();
    finishWrite();
    await flushPromises();

    expect(mockClearDisk).toHaveBeenCalled();
    expect(imagesPaused()).toBe(true);
    expect(appStorage.getBoolean('images.emptyPending')).toBe(true);

    next.done();
    await flushPromises();

    expect(imagesPaused()).toBe(false);
    expect(appStorage.getBoolean('images.emptyPending')).toBeUndefined();
  });
});
