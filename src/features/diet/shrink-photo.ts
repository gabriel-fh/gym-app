import {
  AlphaType,
  BlendMode,
  ColorType,
  FilterMode,
  ImageFormat,
  MipmapMode,
  Skia,
  type SkCanvas,
} from '@shopify/react-native-skia';
import { File } from 'expo-file-system';
import { Image } from 'expo-image';

import { trackImageWork } from '@/features/exercises/exercise-image';

/** Wider than the screen of a phone, so there is still detail to zoom into. */
const LONG_SIDE = 1920;
const QUALITY = 80;

/** The size that keeps the shape within a longest side. A small photo is never enlarged. */
export function fitWithin(
  width: number,
  height: number,
  longSide: number,
): { width: number; height: number } {
  const ratio = Math.min(1, longSide / Math.max(width, height));
  return {
    width: Math.max(1, Math.round(width * ratio)),
    height: Math.max(1, Math.round(height * ratio)),
  };
}

/**
 * Skia opens some files it cannot decode, and only finds out while drawing, without a word:
 * the page stays clear. A row across the middle tells, before a blank photo is sent.
 */
function isBlank(canvas: SkCanvas, width: number, height: number): boolean {
  const row = canvas.readPixels(0, Math.floor(height / 2), {
    width,
    height: 1,
    colorType: ColorType.RGBA_8888,
    alphaType: AlphaType.Unpremul,
  });
  return !row || !row.some((value, index) => index % 4 === 3 && value > 0);
}

/** The bytes of a photo as a smaller JPEG, or null for a kind Skia does not read. */
function redraw(bytes: Uint8Array): Uint8Array<ArrayBuffer> | null {
  const data = Skia.Data.fromBytes(bytes);
  const photo = Skia.Image.MakeImageFromEncoded(data);
  data.dispose();

  if (!photo) {
    return null;
  }

  const from = { width: photo.width(), height: photo.height() };
  const to = fitWithin(from.width, from.height, LONG_SIDE);
  const surface = Skia.Surface.Make(to.width, to.height);

  if (!surface) {
    photo.dispose();
    return null;
  }

  const canvas = surface.getCanvas();
  canvas.drawImageRectOptions(
    photo,
    Skia.XYWHRect(0, 0, from.width, from.height),
    Skia.XYWHRect(0, 0, to.width, to.height),
    FilterMode.Linear,
    MipmapMode.Linear,
  );

  if (isBlank(canvas, to.width, to.height)) {
    surface.dispose();
    photo.dispose();
    return null;
  }

  // A JPEG has no transparency, and what is left clear would come out black.
  canvas.drawColor(Skia.Color('white'), BlendMode.DstOver);

  const small = surface.makeImageSnapshot();
  const jpeg = small.encodeToBytes(ImageFormat.JPEG, QUALITY);

  // Each decoded photo holds tens of megabytes, too much to leave for the collector.
  small.dispose();
  surface.dispose();
  photo.dispose();

  return jpeg && jpeg.length > 0 ? new Uint8Array(jpeg) : null;
}

let converted = 0;

/** A HEIC, say: the system reads it, and the picture cache is where it can be written. */
async function convert(uri: string): Promise<Uint8Array | null> {
  converted += 1;
  const key = `converted-${Date.now()}-${converted}`;
  const photo = await Image.loadAsync(uri, { maxWidth: LONG_SIDE, maxHeight: LONG_SIDE });

  try {
    await Image.writeToCacheAsync(photo, key);
  } finally {
    photo.release();
  }

  const path = await Image.getCachePathAsync(key);
  return path ? new File(`file://${path}`).bytes() : null;
}

/**
 * The photo as a smaller JPEG, or null when it could not be read. Skia does it because it is
 * already in the installed app: an image module would only work after a new build.
 */
export async function shrinkPhoto(uri: string): Promise<Uint8Array<ArrayBuffer> | null> {
  try {
    const small = redraw(await new File(uri).bytes());

    if (small) {
      return small;
    }

    const readable = await trackImageWork(convert(uri));
    return readable && redraw(readable);
  } catch {
    return null;
  }
}
