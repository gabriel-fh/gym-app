import { requireOptionalNativeModule } from 'expo';

import { planGif, type GifPlan } from './gif-encode';

/** The still shown in lists and while the GIF loads: sharper than the GIF's own frames. */
const POSTER_LONG_SIDE = 720;

type NativeVideoFrames = {
  open(uri: string): Promise<{ id: number; width: number; height: number; durationMs: number }>;
  /** Eight bytes of time (a little-endian double, in ms), then RGB565 pixels. */
  next(id: number, minTimeMs: number, width: number, height: number): Promise<Uint8Array | null>;
  poster(uri: string, maxSide: number): Promise<Uint8Array>;
  close(id: number): Promise<void>;
};

const HEADER_BYTES = 8;

/**
 * The decoder lives in a module of this app's own (modules/video-frames), which only an
 * installation built after it was written carries. The same update reaches the older
 * installation too, so there the module is simply absent and the screen says so.
 */
const native = requireOptionalNativeModule<NativeVideoFrames>('VideoFrames');

/** Whether this installation can read a video at all. */
export function canReadVideo(): boolean {
  return native !== null;
}

export class VideoUnreadableError extends Error {
  constructor(reason: string) {
    super(`video could not be read: ${reason}`);
    this.name = 'VideoUnreadableError';
  }
}

export type FrameHooks = {
  /** A frame of the GIF, as RGB565 of the plan's size. */
  frame: (pixels: Uint16Array, timeMs: number) => void;
  progress?: (readMs: number, endMs: number) => void;
  /** Called between frames; throwing from it stops the reading. */
  breathe?: () => Promise<void>;
};

export type VideoRead = {
  plan: GifPlan;
  /** The opening frame as a JPEG. */
  poster: Uint8Array;
};

/** Reads a video's frames at the GIF's size and pace, from its start to the plan's end. */
export async function readVideoFrames(uri: string, hooks: FrameHooks): Promise<VideoRead> {
  if (!native) {
    throw new VideoUnreadableError('no decoder in this installation');
  }

  let video;

  try {
    video = await native.open(uri);
  } catch (error) {
    throw new VideoUnreadableError(String(error));
  }

  try {
    const plan = planGif({ ...video, rotation: 0 });
    let wanted = 0;
    let frames = 0;

    while (wanted < plan.endMs) {
      const bytes = await native.next(video.id, wanted, plan.width, plan.height);

      if (!bytes) {
        break;
      }

      const timeMs = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength).getFloat64(
        0,
        true,
      );

      // A frame past the limit belongs to the part of a long clip that is left out.
      if (timeMs > plan.endMs) {
        break;
      }

      const start = bytes.byteOffset + HEADER_BYTES;
      hooks.frame(
        new Uint16Array(bytes.buffer.slice(start, start + plan.width * plan.height * 2)),
        timeMs,
      );
      frames += 1;

      // A clip slower than the plan's pace gives each of its frames once, not twice.
      while (wanted <= timeMs) {
        wanted += plan.intervalMs;
      }

      hooks.progress?.(Math.min(timeMs, plan.endMs), plan.endMs);
      await hooks.breathe?.();
    }

    if (frames === 0) {
      throw new VideoUnreadableError('no frame decoded');
    }

    let poster;

    try {
      poster = await native.poster(uri, POSTER_LONG_SIDE);
    } catch (error) {
      throw new VideoUnreadableError(String(error));
    }

    return { plan, poster };
  } catch (error) {
    if (error instanceof VideoUnreadableError || !isNative(error)) {
      throw error;
    }

    throw new VideoUnreadableError(String(error));
  } finally {
    await native.close(video.id).catch(() => undefined);
  }
}

/** An error the decoder raised, as against one thrown by a hook to stop the reading. */
function isNative(error: unknown): boolean {
  return (
    typeof error === 'object' &&
    error !== null &&
    'code' in error &&
    (error as { code?: unknown }).code === 'ERR_VIDEO_UNREADABLE'
  );
}
