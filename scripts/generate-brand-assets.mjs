// Renders every PNG the native build needs from assets/brand/mark.svg, the single
// source of the brand. Run it again after editing mark.svg: npm run brand:assets
import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import process from 'node:process';
import sharp from 'sharp';

const BRAND_DIR = path.join(process.cwd(), 'assets', 'brand');
const SOURCE = path.join(BRAND_DIR, 'mark.svg');

const IRON = '#101113';
const CHALK = '#F3F1EA';
const EMBER = '#FF4F1F';
const WHITE = '#FFFFFF';

// The fills mark.svg ships with, replaced per target.
const SOURCE_BARS = '#F3F1EA';
const SOURCE_SLASH = '#FF4F1F';

const FULL = '95.7 95.7 832.5 832.5';
const SAFE = '-112.4 -112.4 1248.8 1248.8';
const TIGHT = '182 182 660 660';

/** @type {{file: string, size: number, viewBox: string, bars: string, slash: string, background?: string}[]} */
const TARGETS = [
  { file: 'icon.png', size: 1024, viewBox: FULL, bars: CHALK, slash: EMBER, background: IRON },
  { file: 'adaptive-foreground.png', size: 1024, viewBox: SAFE, bars: CHALK, slash: EMBER },
  { file: 'adaptive-monochrome.png', size: 1024, viewBox: SAFE, bars: WHITE, slash: WHITE },
  { file: 'notification-icon.png', size: 96, viewBox: TIGHT, bars: WHITE, slash: WHITE },
  { file: 'splash-dark.png', size: 1024, viewBox: SAFE, bars: CHALK, slash: EMBER },
  { file: 'splash-light.png', size: 1024, viewBox: SAFE, bars: IRON, slash: EMBER },
  // The development variant has to be told apart from production at a glance.
  { file: 'icon-dev.png', size: 1024, viewBox: FULL, bars: IRON, slash: CHALK, background: EMBER },
  { file: 'adaptive-foreground-dev.png', size: 1024, viewBox: SAFE, bars: IRON, slash: CHALK },
];

function paint(source, { viewBox, size, bars, slash }) {
  return source
    .replace(/viewBox="[^"]*"/, `viewBox="${viewBox}"`)
    .replace(/\swidth="[^"]*"/, ` width="${size}"`)
    .replace(/\sheight="[^"]*"/, ` height="${size}"`)
    .replaceAll(`fill="${SOURCE_BARS}"`, `fill="${bars}"`)
    .replaceAll(`fill="${SOURCE_SLASH}"`, `fill="${slash}"`);
}

async function main() {
  const source = await readFile(SOURCE, 'utf8');

  for (const target of TARGETS) {
    const svg = paint(source, target);
    let image = sharp(Buffer.from(svg)).resize(target.size, target.size, {
      fit: 'contain',
      background: { r: 0, g: 0, b: 0, alpha: 0 },
    });

    if (target.background) {
      image = image.flatten({ background: target.background });
    }

    const out = path.join(BRAND_DIR, target.file);
    await writeFile(out, await image.png({ compressionLevel: 9 }).toBuffer());
    process.stdout.write(`${target.file} ${target.size}px\n`);
  }
}

main().catch((error) => {
  process.stderr.write(`${error instanceof Error ? error.stack : String(error)}\n`);
  process.exitCode = 1;
});
