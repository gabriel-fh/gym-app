import sharp from 'sharp';

import { fitWithin, shrinkPhoto } from './shrink-photo';

const mockFiles = new Map<string, Uint8Array>();

jest.mock('expo-file-system', () => ({
  File: class {
    uri: string;
    constructor(uri: string) {
      this.uri = uri;
    }
    bytes = async () => mockFiles.get(this.uri);
  },
}));

// A kind Skia does not read is written by the system as one it does.
let mockConverted: string | null = null;
jest.mock('expo-image', () => ({
  Image: {
    loadAsync: async () => ({ release: () => undefined }),
    writeToCacheAsync: async () => undefined,
    getCachePathAsync: async () => mockConverted,
  },
}));

jest.mock('@/features/exercises/exercise-image', () => ({
  trackImageWork: (work: Promise<unknown>) => work,
}));

// The same engine the phone runs, in its web build, so a photo is really decoded and written.
jest.mock('@shopify/react-native-skia', () => {
  const types = jest.requireActual('@shopify/react-native-skia/lib/commonjs/skia/types');
  const { JsiSkApi } = jest.requireActual('@shopify/react-native-skia/lib/commonjs/skia/web');
  const engine = {
    ...types,
    mockStart: async () => {
      const load = jest.requireActual('canvaskit-wasm/bin/full/canvaskit');
      engine.Skia = JsiSkApi(await load());
    },
  };
  return engine;
});

beforeAll(async () => {
  await jest.requireMock('@shopify/react-native-skia').mockStart();
});

async function photo(width: number, height: number): Promise<Uint8Array> {
  const noise = { type: 'gaussian', mean: 128, sigma: 20 } as const;
  return new Uint8Array(
    await sharp({ create: { width, height, channels: 3, background: '#808080', noise } })
      .jpeg({ quality: 80 })
      .toBuffer(),
  );
}

it('keeps the shape and never enlarges', () => {
  expect(fitWithin(3000, 4000, 1920)).toEqual({ width: 1440, height: 1920 });
  expect(fitWithin(4000, 3000, 1920)).toEqual({ width: 1920, height: 1440 });
  expect(fitWithin(800, 600, 1920)).toEqual({ width: 800, height: 600 });
});

it('writes a photo of the camera as a much smaller JPEG of the same shape', async () => {
  const original = await photo(3000, 4000);
  mockFiles.set('file:///camera.jpg', original);

  const small = await shrinkPhoto('file:///camera.jpg');
  const made = await sharp(small!).metadata();

  expect(made).toMatchObject({ format: 'jpeg', width: 1440, height: 1920 });
  expect(small!.length).toBeLessThan(original.length / 3);
});

it('goes through the system for a kind Skia does not read', async () => {
  mockFiles.set('file:///photo.heic', new Uint8Array([1, 2, 3]));
  mockFiles.set('file:///cache/readable', await photo(600, 800));
  mockConverted = '/cache/readable';

  const made = await sharp((await shrinkPhoto('file:///photo.heic'))!).metadata();
  mockConverted = null;
  expect(made).toMatchObject({ format: 'jpeg', width: 600, height: 800 });
});

it('answers null to a file that is not a photo', async () => {
  mockFiles.set('file:///note.txt', new Uint8Array([1, 2, 3]));
  expect(await shrinkPhoto('file:///note.txt')).toBeNull();
});
