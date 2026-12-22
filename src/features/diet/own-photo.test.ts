import { readBodyPhotos, takeBodyPhoto, takeDishPhoto } from './own-photo';

const mockCalls: string[] = [];
let mockGranted = true;
let mockRow: { id: string } | null = { id: 'meal' };
let mockListed: { name: string }[] = [];

jest.mock('expo-image-picker', () => {
  const ask = async () => ({ granted: mockGranted });
  const pick = async () => ({
    canceled: false,
    assets: [{ uri: 'file:///photo.jpg', mimeType: 'image/jpeg' }],
  });
  return {
    requestCameraPermissionsAsync: ask,
    requestMediaLibraryPermissionsAsync: ask,
    launchCameraAsync: pick,
    launchImageLibraryAsync: pick,
  };
});

jest.mock('@/lib/supabase', () => {
  const update = {
    eq: () => update,
    select: () => update,
    maybeSingle: async () => ({ data: mockRow, error: null }),
  };
  return {
    supabase: {
      storage: {
        from: (bucket: string) => ({
          upload: async (file: string) => {
            mockCalls.push(`up ${bucket} ${file.replace(/-[a-z0-9]+\.jpg$/, '.jpg')}`);
            return { error: null };
          },
          remove: async (files: string[]) => {
            mockCalls.push(`rm ${files.length}`);
            return { error: null };
          },
          list: async () => ({ data: mockListed, error: null }),
        }),
      },
      from: () => ({ update: () => update }),
    },
  };
});

beforeEach(() => {
  mockCalls.length = 0;
  mockGranted = true;
  mockRow = { id: 'meal' };
  mockListed = [];
  globalThis.fetch = (async () => ({
    arrayBuffer: async () => new ArrayBuffer(1),
  })) as unknown as typeof fetch;
});

it('sends the dish to my own folder and drops the photo it replaces', async () => {
  const result = await takeDishPhoto('me', 'meal', 'user-photos:me/meals/old.jpg');
  expect(result.status).toBe('done');
  expect(mockCalls).toEqual(['up user-photos me/meals/meal.jpg', 'rm 1']);
});

it('takes the file back when the meal was not mine to change', async () => {
  mockRow = null;
  expect(await takeDishPhoto('me', 'meal', null)).toEqual({ status: 'failed' });
  expect(mockCalls).toEqual(['up user-photos me/meals/meal.jpg', 'rm 1']);
});

it('sends nothing without the camera', async () => {
  mockGranted = false;
  expect(await takeDishPhoto('me', 'meal', null)).toEqual({ status: 'denied' });
  expect(mockCalls).toEqual([]);
});

it('keeps one body photo a month, the newest', async () => {
  mockListed = [{ name: '2026-12-a1.jpg' }, { name: '2026-12-b2.jpg' }, { name: 'note.txt' }];
  expect(await readBodyPhotos('me')).toEqual([
    { month: '2026-12', path: 'user-photos:me/body/2026-12-b2.jpg' },
  ]);

  await takeBodyPhoto('me', '2026-12', 'library');
  expect(mockCalls).toEqual(['up user-photos me/body/2026-12.jpg', 'rm 2']);
});
