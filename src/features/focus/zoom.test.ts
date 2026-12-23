import { reach, zoomTo } from './zoom';

const page = { width: 400, height: 800 };

it('holds a photo that fits in the middle and lets a zoomed one go to its edges', () => {
  expect(reach(page, 3 / 4, 1)).toEqual({ x: 0, y: 0 });
  // Fitted at 400 by 533: at twice that, 800 by 1066 in a page of 400 by 800.
  const { x, y } = reach(page, 3 / 4, 2);
  expect(x).toBe(200);
  expect(y).toBeCloseTo(133.33, 1);
});

it('fits a tall photo by its height', () => {
  expect(reach(page, 1 / 4, 2)).toEqual({ x: 0, y: 400 });
});

it('keeps the point under the fingers where it was', () => {
  const start = { x: 0, y: 0, scale: 1 };
  expect(zoomTo(start, 2, { x: 50, y: -100 })).toEqual({ x: -50, y: 100 });
});

it('follows the fingers when they move while zooming', () => {
  const start = { x: 10, y: 0, scale: 2 };
  expect(zoomTo(start, 2, { x: 50, y: 0 }, { x: 80, y: 20 })).toEqual({ x: 40, y: 20 });
});
