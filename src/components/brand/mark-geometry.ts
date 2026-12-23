/**
 * The brand mark as data, kept in step with assets/brand/mark.svg: four tally bars that
 * a fifth stroke crosses. Both files use the same 1024 viewBox, so points are shared.
 */

export const MARK_VIEW_BOX = '0 0 1024 1024';

/** The drawing without the icon's margin, so on a page it starts where the text does. */
export const MARK_CROP = { x: 203.6, y: 292, width: 616.8, height: 440 } as const;

/** Each bar is two polygons, the gap between them being where the stroke passes. */
export const MARK_BARS: readonly (readonly string[])[] = [
  ['282,292 358,292 358,533 282,574.9', '282,702.9 358,660.9 358,732 282,732'],
  ['410,292 486,292 486,462.4 410,504.3', '410,632.2 486,590.3 486,732 410,732'],
  ['538,292 614,292 614,391.8 538,433.7', '538,561.6 614,519.7 614,732 538,732'],
  ['666,292 742,292 742,321.1 666,363.1', '666,491 742,449.1 742,732 666,732'],
];

export const MARK_STROKE = '203.6,638.7 783.6,318.7 820.4,385.3 240.4,705.3';
