import { AppState } from 'react-native';
import { appStorage } from '@/lib/storage';
import { forgetSignedUrls, imagesPaused } from './exercise-image';
import { beginLeavingImages, finishOwedEmptying } from './image-cache';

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
  for (let turn = 0; turn < 10; turn += 1) {
    await Promise.resolve();
  }
}

describe('emptying the pictures of an account left', () => {
  beforeEach(() => {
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
});
