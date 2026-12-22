import { readFileSync } from 'node:fs';
import path from 'node:path';

import resolveConfig from 'tailwindcss/resolveConfig';

import tailwindConfig from '../../tailwind.config';

import {
  colors,
  fontFamily,
  toCssVariableName,
  toRgbTriplet,
  type ColorSchemeName,
} from './tokens';

const css = readFileSync(path.join(__dirname, '..', 'global.css'), 'utf8');

function readBlock(selector: string): Record<string, string> {
  const start = css.indexOf(`${selector} {`);
  if (start === -1) {
    throw new Error(`Block "${selector}" is missing from global.css`);
  }

  const block = css.slice(start, css.indexOf('}', start));
  const declarations: Record<string, string> = {};

  for (const line of block.split('\n')) {
    const match = line.match(/(--color-[a-z-]+):\s*([^;]+);/);
    if (match) {
      declarations[match[1]] = match[2].trim();
    }
  }

  return declarations;
}

const blocks: Record<ColorSchemeName, Record<string, string>> = {
  light: readBlock(':root'),
  dark: readBlock('.dark:root'),
};

describe('theme tokens', () => {
  const schemes: ColorSchemeName[] = ['light', 'dark'];

  it.each(schemes)('global.css matches tokens.ts for the %s scheme', (scheme) => {
    const expected = Object.fromEntries(
      Object.entries(colors[scheme]).map(([token, hex]) => [
        toCssVariableName(token),
        toRgbTriplet(hex),
      ]),
    );

    expect(blocks[scheme]).toEqual(expected);
  });

  it('lets a weight class pick the font file and nothing else', () => {
    const { theme } = resolveConfig(tailwindConfig);

    expect(theme.fontWeight).toEqual({});
    expect(theme.fontFamily).toMatchObject({
      sans: [fontFamily.regular],
      medium: [fontFamily.medium],
      semibold: [fontFamily.semibold],
      bold: [fontFamily.bold],
    });
  });

  it('converts hex to the triplet NativeWind expects', () => {
    expect(toRgbTriplet('#FF4F1F')).toBe('255 79 31');
  });

  it('names nested tokens with a dash', () => {
    expect(toCssVariableName('surfaceMuted')).toBe('--color-surface-muted');
  });
});
