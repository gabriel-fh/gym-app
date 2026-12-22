declare module 'gifenc' {
  export type GifColor = [number, number, number];

  export type GifFrameOptions = {
    palette?: GifColor[];
    /** Milliseconds; written in hundredths of a second. */
    delay?: number;
    transparent?: boolean;
    transparentIndex?: number;
    /** -1 once, 0 forever. */
    repeat?: number;
    dispose?: number;
  };

  export type GifStream = {
    writeFrame(index: Uint8Array, width: number, height: number, options?: GifFrameOptions): void;
    finish(): void;
    bytes(): Uint8Array;
  };

  export function GIFEncoder(options?: { initialCapacity?: number; auto?: boolean }): GifStream;

  export function quantize(
    rgba: Uint8Array,
    maxColors: number,
    options?: { format?: 'rgb565' | 'rgb444' | 'rgba4444' },
  ): GifColor[];
}
