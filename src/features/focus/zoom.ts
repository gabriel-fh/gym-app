export type Point = { x: number; y: number };
export type Size = { width: number; height: number };

export const MAX_ZOOM = 4;
export const TAP_ZOOM = 2.5;

export function within(value: number, least: number, most: number): number {
  'worklet';
  return Math.min(Math.max(value, least), most);
}

/**
 * How far the photo may be dragged from the middle before its edge comes inside the page.
 * `ratio` is the width of the photo over its height, fitted whole in the page.
 */
export function reach(page: Size, ratio: number, scale: number): Point {
  'worklet';
  const width = Math.min(page.width, page.height * ratio);
  const height = width / ratio;
  return {
    x: Math.max(0, (width * scale - page.width) / 2),
    y: Math.max(0, (height * scale - page.height) / 2),
  };
}

/**
 * Where the photo goes so the point that was under `from` is under `to` at the new scale.
 * Points are measured from the middle of the page, which is where it scales from.
 */
export function zoomTo(
  start: Point & { scale: number },
  scale: number,
  from: Point,
  to: Point = from,
): Point {
  'worklet';
  const grown = scale / start.scale;
  return {
    x: to.x - (from.x - start.x) * grown,
    y: to.y - (from.y - start.y) * grown,
  };
}
