// Builds the movement animations and the missing stills from openly licensed sources
// listed in supabase/media/exercise-media.json, and copies them into the private bucket,
// so the app never depends on someone else staying online. Every file is named by its
// recipe (the source and how it is drawn), so a changed recipe gets a new path and no
// phone keeps showing the old file; the encoder is not byte-stable, the recipe is.
// Files of the catalog folders that no exercise points at any more are removed.
// Run: npm run db:media:build            (uploads, points the catalog at the files, prunes)
//      npm run db:media:build -- --dry   (writes the files to .media-preview/ only)
import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import process from 'node:process';

import sharp from 'sharp';

const BUCKET = 'exercise-media';
const EVERKINETIC = 'https://raw.githubusercontent.com/everkinetic/data/master';
const SIDE = 720;
/** Each held position of a two-frame movement, long enough to read the pose. */
const HOLD_MS = 900;
/** Bump when the drawing code changes, so every file gets a new path. */
const RECIPE = 1;
const FOLDERS = ['catalog/anim', 'catalog/img'];

const dry = process.argv.includes('--dry');
const manifest = JSON.parse(
  await readFile(path.join('supabase', 'media', 'exercise-media.json'), 'utf8'),
);

async function download(url) {
  const response = await fetch(url, { headers: { 'User-Agent': 'gym-app-media/1.0' } });
  if (!response.ok) {
    throw new Error(`${url} answered ${response.status}`);
  }
  return Buffer.from(await response.arrayBuffer());
}

/** A drawing on a white ground, at the size its own canvas gives it. */
function flat(input) {
  return sharp(input, { density: 300 }).flatten({ background: '#ffffff' }).png().toBuffer();
}

/** Where the drawing is on its canvas, ignoring the white around it. */
async function contentBox(buffer) {
  const { info } = await sharp(buffer)
    .trim({ background: '#ffffff', threshold: 12 })
    .toBuffer({ resolveWithObject: true });
  const left = -(info.trimOffsetLeft ?? 0);
  const top = -(info.trimOffsetTop ?? 0);
  return { left, top, right: left + info.width, bottom: top + info.height };
}

/**
 * The positions of one movement, cut by the same box (the one holding every position)
 * and set on a square white ground. Cutting each by its own box would make the body
 * jump between frames; leaving the source margins would leave some drawings tiny.
 */
async function frames(inputs) {
  const flats = await Promise.all(inputs.map(flat));
  const sizes = await Promise.all(flats.map((buffer) => sharp(buffer).metadata()));
  const boxes = await Promise.all(flats.map(contentBox));
  const width = Math.min(...sizes.map((size) => size.width));
  const height = Math.min(...sizes.map((size) => size.height));
  const left = Math.min(...boxes.map((box) => box.left));
  const top = Math.min(...boxes.map((box) => box.top));
  const right = Math.max(...boxes.map((box) => box.right));
  const bottom = Math.max(...boxes.map((box) => box.bottom));
  const margin = Math.round(Math.max(right - left, bottom - top) * 0.06);
  const region = {
    left: Math.max(0, left - margin),
    top: Math.max(0, top - margin),
    width: Math.min(width, right + margin) - Math.max(0, left - margin),
    height: Math.min(height, bottom + margin) - Math.max(0, top - margin),
  };

  return Promise.all(
    flats.map((buffer) =>
      sharp(buffer)
        .extract(region)
        .resize({ width: SIDE, height: SIDE, fit: 'contain', background: '#ffffff' })
        .flatten({ background: '#ffffff' })
        .png()
        .toBuffer(),
    ),
  );
}

async function twoFrames(inputs) {
  const positions = await frames(inputs);
  return sharp(positions, { join: { animated: true } })
    .webp({ loop: 0, delay: positions.map(() => HOLD_MS), quality: 82 })
    .toBuffer();
}

async function animation(spec) {
  if (spec.svg) {
    const order = spec.order ?? ['relaxation', 'tension'];
    const svgs = await Promise.all(
      order.map((name) => download(`${EVERKINETIC}/dist/svg/${spec.svg}-${name}.svg`)),
    );
    return twoFrames(svgs);
  }

  if (spec.png) {
    const urls = spec.png.map((file) =>
      file.startsWith('https://') ? file : `${EVERKINETIC}/${file}`,
    );
    return twoFrames(await Promise.all(urls.map(download)));
  }

  if (spec.gif) {
    const gif = sharp(await download(spec.gif), { animated: true }).resize({ width: 480 });
    // A light line on black reads as a different family from the drawings beside it.
    return (spec.invert ? gif.negate({ alpha: false }) : gif)
      .webp({ loop: 0, quality: 70 })
      .toBuffer();
  }

  throw new Error('animation without a source');
}

async function still(spec) {
  if (spec.svg) {
    const svg = await download(`${EVERKINETIC}/dist/svg/${spec.svg}-${spec.frame}.svg`);
    const [position] = await frames([svg]);
    return sharp(position).webp({ quality: 85 }).toBuffer();
  }

  if (spec.photo) {
    return sharp(await download(spec.photo))
      .rotate()
      .resize({ width: 1080, withoutEnlargement: true })
      .webp({ quality: 80 })
      .toBuffer();
  }

  throw new Error('image without a source');
}

function credit(source) {
  const entry = manifest.sources[source];
  if (!entry) {
    throw new Error(`unknown source ${source}`);
  }
  return { text: `${entry.author}, ${entry.license}`, url: entry.url };
}

function recipePath(folder, slug, spec) {
  const hash = createHash('sha256')
    .update(JSON.stringify({ recipe: RECIPE, side: SIDE, hold: HOLD_MS, spec }))
    .digest('hex')
    .slice(0, 10);
  return `${folder}/${slug}-${hash}.webp`;
}

let admin = null;

if (!dry) {
  const { createClient } = await import('@supabase/supabase-js');
  const { SUPABASE_URL, serviceRoleKey } = await import('./supabase-admin.mjs');
  admin = createClient(SUPABASE_URL, serviceRoleKey(), {
    auth: { autoRefreshToken: false, persistSession: false },
  });
}

async function store(objectPath, body) {
  if (dry) {
    const local = path.join('.media-preview', objectPath);
    await mkdir(path.dirname(local), { recursive: true });
    await writeFile(local, body);
    return;
  }

  const { error } = await admin.storage
    .from(BUCKET)
    .upload(objectPath, body, { contentType: 'image/webp', upsert: true });
  if (error) {
    throw new Error(`${objectPath}: ${error.message}`);
  }
}

let failed = 0;

for (const [slug, entry] of Object.entries(manifest.exercises)) {
  try {
    const update = {};

    if (entry.animation) {
      const body = await animation(entry.animation);
      const objectPath = recipePath(FOLDERS[0], slug, entry.animation);
      await store(objectPath, body);
      const { text, url } = credit(entry.animation.source);
      Object.assign(update, {
        animation_path: objectPath,
        animation_credit: text,
        animation_source_url: url,
      });
      process.stdout.write(`${slug}: animacao ${objectPath} (${body.length} bytes)\n`);
    }

    if (entry.image) {
      const body = await still(entry.image);
      const objectPath = recipePath(FOLDERS[1], slug, entry.image);
      await store(objectPath, body);
      const { text, url } = credit(entry.image.source);
      Object.assign(update, {
        image_path: objectPath,
        image_credit: text,
        image_source_url: url,
        needs_media: false,
      });
      process.stdout.write(`${slug}: imagem ${objectPath} (${body.length} bytes)\n`);
    }

    if (!dry) {
      const { error } = await admin.from('exercises').update(update).eq('slug', slug);
      if (error) {
        throw new Error(error.message);
      }
    }
  } catch (error) {
    failed += 1;
    process.stderr.write(`${slug}: ${error.message}\n`);
  }
}

async function prune() {
  const { data, error } = await admin.from('exercises').select('image_path, animation_path');
  if (error) {
    throw new Error(error.message);
  }
  const used = new Set(data.flatMap((row) => [row.image_path, row.animation_path]));

  for (const folder of FOLDERS) {
    const listed = await admin.storage.from(BUCKET).list(folder, { limit: 1000 });
    if (listed.error) {
      throw new Error(listed.error.message);
    }
    const stale = listed.data
      .map((file) => `${folder}/${file.name}`)
      .filter((objectPath) => !used.has(objectPath));
    if (stale.length > 0) {
      const removed = await admin.storage.from(BUCKET).remove(stale);
      if (removed.error) {
        throw new Error(removed.error.message);
      }
      process.stdout.write(`removidos ${stale.length} arquivos sem uso em ${folder}
`);
    }
  }
}

// Pruning after a failed exercise could remove the file it still points at.
if (!dry && failed === 0) {
  await prune();
}

process.exit(failed > 0 ? 1 : 0);
