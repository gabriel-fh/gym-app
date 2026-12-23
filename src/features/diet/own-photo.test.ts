import { readBodyPhotos, removeBodyPhoto, takeBodyPhotos, takeDishPhoto } from './own-photo';

const mockCalls: string[] = [];
let mockGranted = true;
let mockRow: { id: string } | null = { id: 'meal' };
let mockListed: { name: string }[] = [];
let mockPicked = 1;
let mockRefused: number[] = [];
let mockRemoved = true;

jest.mock('expo-image-picker', () => {
  const ask = async () => ({ granted: mockGranted });
  const pick = async () => ({
    canceled: false,
    assets: Array.from({ length: mockPicked }, () => ({
      uri: 'file:///photo.jpg',
      mimeType: 'image/jpeg',
    })),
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
            return { error: mockRefused.includes(mockCalls.length) ? new Error('no') : null };
          },
          remove: async (files: string[]) => {
            mockCalls.push(`rm ${files.length}`);
            return { data: mockRemoved ? files.map((name) => ({ name })) : [], error: null };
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
  mockPicked = 1;
  mockRefused = [];
  mockRemoved = true;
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

it('reads every body photo of a month, in the order they were sent', async () => {
  mockListed = [{ name: '2026-12-a1.jpg' }, { name: '2026-12-b2.jpg' }, { name: 'note.txt' }];
  expect(await readBodyPhotos('me')).toEqual([
    { month: '2026-12', path: 'user-photos:me/body/2026-12-a1.jpg' },
    { month: '2026-12', path: 'user-photos:me/body/2026-12-b2.jpg' },
  ]);
});

it('adds all the photos chosen and takes none of the month away', async () => {
  mockPicked = 3;
  const steps: string[] = [];
  const result = await takeBodyPhotos('me', '2026-12', 'library', (index, total) =>
    steps.push(`${index}/${total}`),
  );

  expect(result).toMatchObject({ status: 'done', failed: 0 });
  expect(steps).toEqual(['1/3', '2/3', '3/3']);
  expect(mockCalls).toEqual(Array(3).fill('up user-photos me/body/2026-12.jpg'));
});

it('gives each photo a name of its own, in order, even in the same instant', async () => {
  mockPicked = 3;
  const now = jest.spyOn(Date, 'now').mockReturnValue(1_800_000_000_000);
  const result = await takeBodyPhotos('me', '2026-12', 'library', () => undefined);
  now.mockRestore();

  const paths = result.status === 'done' ? result.photos.map((photo) => photo.path) : [];
  expect(new Set(paths).size).toBe(3);
  expect([...paths].sort()).toEqual(paths);
});

it('keeps the photos that went and counts the ones that did not', async () => {
  mockPicked = 3;
  mockRefused = [2];
  const some = await takeBodyPhotos('me', '2026-12', 'library', () => undefined);
  expect(some).toMatchObject({ status: 'done', failed: 1 });
  expect(some.status === 'done' && some.photos).toHaveLength(2);

  mockCalls.length = 0;
  mockRefused = [1, 2, 3];
  expect(await takeBodyPhotos('me', '2026-12', 'library', () => undefined)).toEqual({
    status: 'failed',
  });
});

it('says a photo is gone only when the storage took it', async () => {
  expect(await removeBodyPhoto('user-photos:me/body/2026-12-a1.jpg')).toBe(true);
  mockRemoved = false;
  expect(await removeBodyPhoto('user-photos:me/body/2026-12-a1.jpg')).toBe(false);
});
