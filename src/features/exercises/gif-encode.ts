import { GIFEncoder, quantize, type GifColor } from 'gifenc';

/** A clip longer than this is cut here: the file is a loop of one movement, not a film. */
export const GIF_MAX_MS = 20_000;

/**
 * A GIF holds every pixel of every frame, so the picture is small and the pace modest:
 * enough to read a movement on a phone, and a file a gym's signal can carry.
 */
const MAX_PIXELS = 96_000;
const MAX_FRAMES = 150;
const MIN_INTERVAL_MS = 100;

/** One index of the table is kept for "same as the frame before". */
const MAX_COLORS = 255;
const PALETTE_SAMPLES = 120_000;

/**
 * How far a pixel may drift from what is on screen before it is drawn again, as a squared
 * distance in RGB. A camera's grain moves every pixel a little on every frame; without
 * this the still wall behind me would be sent again 150 times.
 */
const SAME_PIXEL = 200;

export type GifPlan = {
  width: number;
  height: number;
  /** The least time between two frames kept. */
  intervalMs: number;
  /** Where the clip stops being read. */
  endMs: number;
};

export type GifFrame = {
  timeMs: number;
  /** RGB565, a row after the other. */
  pixels: Uint16Array;
};

/** The size and the pace of the GIF made from a video, with the video stood upright. */
export function planGif(video: {
  width: number;
  height: number;
  rotation: number;
  durationMs: number;
}): GifPlan {
  const turned = video.rotation === 90 || video.rotation === 270;
  const upWidth = turned ? video.height : video.width;
  const upHeight = turned ? video.width : video.height;
  const scale = Math.min(1, Math.sqrt(MAX_PIXELS / (upWidth * upHeight)));
  const endMs = Math.min(video.durationMs, GIF_MAX_MS);

  return {
    width: Math.max(2, Math.round(upWidth * scale)),
    height: Math.max(2, Math.round(upHeight * scale)),
    intervalMs: Math.max(MIN_INTERVAL_MS, endMs / MAX_FRAMES),
    endMs,
  };
}

const red = (color: number) => ((color >> 8) & 0xf8) | (color >> 13);
const green = (color: number) => ((color >> 3) & 0xfc) | ((color >> 9) & 0x03);
const blue = (color: number) => ((color << 3) & 0xf8) | ((color >> 2) & 0x07);

/** One table for the whole clip, from pixels taken evenly across all of its frames. */
function paletteOf(frames: readonly GifFrame[]): GifColor[] {
  const perFrame = frames[0].pixels.length;
  const total = perFrame * frames.length;
  // Odd, so the samples do not fall in the same columns of every row.
  const step = Math.max(1, Math.ceil(total / PALETTE_SAMPLES)) | 1;
  const sample = new Uint8Array(Math.ceil(total / step) * 4);
  let at = 0;

  for (let position = 0; position < total; position += step) {
    const color = frames[Math.floor(position / perFrame)].pixels[position % perFrame];
    sample[at] = red(color);
    sample[at + 1] = green(color);
    sample[at + 2] = blue(color);
    sample[at + 3] = 255;
    at += 4;
  }

  return quantize(sample.subarray(0, at), MAX_COLORS, { format: 'rgb565' });
}

export type EncodeOptions = {
  /** Keeps one frame in this many, for a second try at a smaller file. */
  every?: number;
  progress?: (done: number, total: number) => void;
  /**
   * Called between frames, so the screen can draw and a cancel can land. Throwing from
   * it stops the encoding.
   */
  breathe?: () => Promise<void>;
};

/**
 * Writes the frames as one looping GIF. After the first frame only the pixels that
 * changed are written; the rest are marked as unchanged and compress to almost nothing,
 * which is most of the picture when the phone stood still.
 */
export async function encodeGif(
  frames: readonly GifFrame[],
  size: { width: number; height: number },
  options: EncodeOptions = {},
): Promise<Uint8Array> {
  const every = Math.max(1, options.every ?? 1);
  const used = frames.filter((_, index) => index % every === 0);

  if (used.length === 0) {
    throw new Error('no frames');
  }

  const palette = paletteOf(used);
  const colors = palette.length;
  const unchanged = colors;
  const table: GifColor[] = [...palette, [0, 0, 0]];
  const tableRed = Uint8Array.from(palette, (color) => color[0]);
  const tableGreen = Uint8Array.from(palette, (color) => color[1]);
  const tableBlue = Uint8Array.from(palette, (color) => color[2]);

  /** The table's nearest colour for each RGB565 value met so far. */
  const nearest = new Int16Array(65536).fill(-1);
  const indexOf = (color: number): number => {
    const known = nearest[color];

    if (known >= 0) {
      return known;
    }

    const r = red(color);
    const g = green(color);
    const b = blue(color);
    let best = 0;
    let bestDistance = Infinity;

    for (let index = 0; index < colors; index += 1) {
      const dr = r - tableRed[index];
      const dg = g - tableGreen[index];
      const db = b - tableBlue[index];
      const distance = dr * dr + dg * dg + db * db;

      if (distance < bestDistance) {
        bestDistance = distance;
        best = index;
      }
    }

    nearest[color] = best;
    return best;
  };

  const count = size.width * size.height;
  /** What each pixel shows after the frames written so far. */
  const shown = new Uint8Array(count);
  const out = new Uint8Array(count);
  const gif = GIFEncoder({ initialCapacity: 1 << 20 });
  const typical =
    used.length > 1 ? (used[used.length - 1].timeMs - used[0].timeMs) / (used.length - 1) : 100;
  // A GIF counts time in hundredths of a second; what rounding takes from one frame is
  // given to the next, so the loop lasts what the clip lasted.
  let owed = 0;

  for (let k = 0; k < used.length; k += 1) {
    const pixels = used[k].pixels;

    if (k === 0) {
      for (let i = 0; i < count; i += 1) {
        const index = indexOf(pixels[i]);
        shown[i] = index;
        out[i] = index;
      }
    } else {
      for (let i = 0; i < count; i += 1) {
        const color = pixels[i];
        const index = indexOf(color);
        const current = shown[i];

        if (index === current) {
          out[i] = unchanged;
          continue;
        }

        const dr = red(color) - tableRed[current];
        const dg = green(color) - tableGreen[current];
        const db = blue(color) - tableBlue[current];

        if (dr * dr + dg * dg + db * db <= SAME_PIXEL) {
          out[i] = unchanged;
        } else {
          out[i] = index;
          shown[i] = index;
        }
      }
    }

    const until = k + 1 < used.length ? used[k + 1].timeMs - used[k].timeMs : typical;
    const exact = Math.min(1000, Math.max(20, until)) + owed;
    const hundredths = Math.max(2, Math.round(exact / 10));
    owed = exact - hundredths * 10;

    gif.writeFrame(out, size.width, size.height, {
      palette: k === 0 ? table : undefined,
      delay: hundredths * 10,
      transparent: k > 0,
      transparentIndex: unchanged,
      // Each frame stays where it was drawn: the next one only paints over what moved.
      dispose: 1,
      repeat: 0,
    });

    options.progress?.(k + 1, used.length);
    await options.breathe?.();
  }

  gif.finish();
  return gif.bytes();
}
