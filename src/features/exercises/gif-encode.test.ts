import sharp from 'sharp';

import { encodeGif, GIF_MAX_MS, planGif, type GifFrame } from './gif-encode';

const WIDTH = 40;
const HEIGHT = 30;

/** RGBA bytes as the RGB565 the decoder hands over. */
function packFrame(rgba: Uint8Array): Uint16Array {
  const pixels = new Uint16Array(rgba.length >> 2);

  for (let i = 0, at = 0; i < pixels.length; i += 1, at += 4) {
    pixels[i] = ((rgba[at] & 0xf8) << 8) | ((rgba[at + 1] & 0xfc) << 3) | (rgba[at + 2] >> 3);
  }

  return pixels;
}

/** A grey wall with a little grain, and a red square that walks one step a frame. */
function scene(frame: number): Uint8Array {
  const rgba = new Uint8Array(WIDTH * HEIGHT * 4);

  for (let y = 0; y < HEIGHT; y += 1) {
    for (let x = 0; x < WIDTH; x += 1) {
      const at = (y * WIDTH + x) * 4;
      const inSquare = x >= 4 + frame * 3 && x < 12 + frame * 3 && y >= 10 && y < 18;
      const grain = ((x * 7 + y * 13 + frame * 5) % 3) - 1;

      rgba[at] = inSquare ? 216 : 120 + grain;
      rgba[at + 1] = inSquare ? 40 : 120 + grain;
      rgba[at + 2] = inSquare ? 32 : 120 + grain;
      rgba[at + 3] = 255;
    }
  }

  return rgba;
}

function clip(count: number, stepMs: number): { frames: GifFrame[]; sources: Uint8Array[] } {
  const sources = Array.from({ length: count }, (_, index) => scene(index));
  return {
    sources,
    frames: sources.map((rgba, index) => ({ timeMs: index * stepMs, pixels: packFrame(rgba) })),
  };
}

async function decode(gif: Uint8Array) {
  const image = sharp(Buffer.from(gif), { animated: true });
  const meta = await image.metadata();
  const raw = await image.ensureAlpha().raw().toBuffer();
  return { meta, raw };
}

describe('planGif', () => {
  it('stands a phone video upright and keeps it within the pixel budget', () => {
    const plan = planGif({ width: 1920, height: 1080, rotation: 90, durationMs: 8000 });

    expect(plan.width).toBeLessThan(plan.height);
    expect(plan.width * plan.height).toBeLessThanOrEqual(97_000);
    expect(plan.width / plan.height).toBeCloseTo(1080 / 1920, 1);
    expect(plan.intervalMs).toBe(100);
    expect(plan.endMs).toBe(8000);
  });

  it('cuts a long clip at the limit and slows the pace to fit the frames', () => {
    const plan = planGif({ width: 1280, height: 720, rotation: 0, durationMs: 45_000 });

    expect(plan.endMs).toBe(GIF_MAX_MS);
    expect(plan.endMs / plan.intervalMs).toBeLessThanOrEqual(150);
    expect(plan.width).toBeGreaterThan(plan.height);
  });

  it('never enlarges a small video', () => {
    expect(planGif({ width: 160, height: 120, rotation: 0, durationMs: 3000 })).toMatchObject({
      width: 160,
      height: 120,
    });
  });
});

describe('encodeGif', () => {
  it('writes a looping GIF with every frame and the pace of the clip', async () => {
    const { frames } = clip(6, 130);
    const { meta } = await decode(await encodeGif(frames, { width: WIDTH, height: HEIGHT }));

    expect(meta.format).toBe('gif');
    expect(meta.width).toBe(WIDTH);
    expect(meta.pageHeight).toBe(HEIGHT);
    expect(meta.pages).toBe(6);
    expect(meta.loop).toBe(0);
    expect(meta.delay).toEqual([130, 130, 130, 130, 130, 130]);
  });

  it('keeps the whole loop as long as the clip when a step does not fit in hundredths', async () => {
    const { frames } = clip(8, 133.3);
    const { meta } = await decode(await encodeGif(frames, { width: WIDTH, height: HEIGHT }));
    const total = (meta.delay ?? []).reduce((sum, delay) => sum + delay, 0);

    expect(Math.abs(total - 8 * 133.3)).toBeLessThanOrEqual(10);
  });

  it('shows on every frame what the video showed, though only what moved is written', async () => {
    const { frames, sources } = clip(6, 100);
    const { raw } = await decode(await encodeGif(frames, { width: WIDTH, height: HEIGHT }));
    const page = WIDTH * HEIGHT * 4;
    let worst = 0;

    for (let frame = 0; frame < sources.length; frame += 1) {
      for (let at = 0; at < page; at += 4) {
        for (let channel = 0; channel < 3; channel += 1) {
          const drawn = raw[frame * page + at + channel];
          worst = Math.max(worst, Math.abs(drawn - sources[frame][at + channel]));
        }
      }
    }

    // RGB565 rounding plus the tolerance for grain; the square is far beyond both.
    expect(worst).toBeLessThanOrEqual(16);
  });

  it('spends almost nothing on a frame where nothing moved', async () => {
    const still = clip(1, 100).frames[0];
    const one = await encodeGif([still], { width: WIDTH, height: HEIGHT });
    const many = await encodeGif(
      Array.from({ length: 10 }, (_, index) => ({ ...still, timeMs: index * 100 })),
      { width: WIDTH, height: HEIGHT },
    );

    // The headers of a frame and one run of "unchanged", against some 700 for the wall.
    expect((many.length - one.length) / 9).toBeLessThan(100);
  });

  it('halves the frames and keeps the length when asked for one in two', async () => {
    const { frames } = clip(6, 100);
    const { meta } = await decode(
      await encodeGif(frames, { width: WIDTH, height: HEIGHT }, { every: 2 }),
    );

    expect(meta.pages).toBe(3);
    expect(meta.delay).toEqual([200, 200, 200]);
  });

  it('reports each frame and stops when the pause between frames throws', async () => {
    const { frames } = clip(5, 100);
    const seen: number[] = [];

    await encodeGif(
      frames,
      { width: WIDTH, height: HEIGHT },
      {
        progress: (done) => seen.push(done),
      },
    );
    expect(seen).toEqual([1, 2, 3, 4, 5]);

    await expect(
      encodeGif(
        frames,
        { width: WIDTH, height: HEIGHT },
        {
          breathe: () => Promise.reject(new Error('cancelled')),
        },
      ),
    ).rejects.toThrow('cancelled');
  });
});
