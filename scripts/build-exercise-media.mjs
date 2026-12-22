// Builds the catalog's pictures from the openly licensed sources listed in
// supabase/media/exercise-media.json and copies them into the private bucket, so the app
// never depends on someone else staying online. Each movement gets an animation where
// a source has one, and a still (the animation's first position, or a picture of its
// own) that lists show. Every file carries who made it, the licence and what was changed,
// as the licences ask.
//
// Files are named by their recipe (the source and how it is drawn), so a changed recipe
// gets a new path and no phone keeps showing the old file; the encoder is not byte-stable,
// the recipe is.
//
// Run: npm run db:media:build              (uploads and points the catalog at the files)
//      npm run db:media:build -- --dry     (writes the files to .media-preview/ only)
//      npm run db:media:prune              (removes old files no movement points at)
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
const RECIPE = 2;
const FOLDERS = ['catalog/anim', 'catalog/img'];
/**
 * A file is kept this long after the catalog stops pointing at it: plans and sessions
 * saved on phones still name the old paths for a while.
 */
const RETENTION_DAYS = 30;

const dry = process.argv.includes('--dry');
const pruneOnly = process.argv.includes('--prune');
const releaseLock = process.argv.includes('--release-lock');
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

function stillOf(png) {
  return sharp(png).webp({ quality: 85 }).toBuffer();
}

/** The animation, its first position as a still, and what was done to the source. */
async function animation(spec) {
  if (spec.svg || spec.png) {
    const urls = spec.svg
      ? (spec.order ?? ['relaxation', 'tension']).map(
          (name) => `${EVERKINETIC}/dist/svg/${spec.svg}-${name}.svg`,
        )
      : spec.png.map((file) => (file.startsWith('https://') ? file : `${EVERKINETIC}/${file}`));
    const positions = await frames(await Promise.all(urls.map(download)));
    const body = await sharp(positions, { join: { animated: true } })
      .webp({ loop: 0, delay: positions.map(() => HOLD_MS), quality: 82 })
      .toBuffer();
    return {
      body,
      poster: await stillOf(positions[0]),
      changes: 'quadros recortados e montados em animação',
      posterChanges: 'primeiro quadro, recortado',
    };
  }

  if (spec.gif) {
    const source = await download(spec.gif);
    // A light line on black reads as a different family from the drawings beside it.
    const look = (image) => (spec.invert ? image.negate({ alpha: false }) : image);
    const body = await look(sharp(source, { animated: true }).resize({ width: 480 }))
      .webp({ loop: 0, quality: 70 })
      .toBuffer();
    // The middle of the loop: the first frame of a recording is rarely the movement.
    const { pages = 1 } = await sharp(source, { animated: true }).metadata();
    const poster = await look(sharp(source, { page: Math.floor(pages / 2) }).resize({ width: 480 }))
      .webp({ quality: 85 })
      .toBuffer();
    const changes = spec.invert ? 'reduzido e com cores invertidas' : 'reduzido';
    return { body, poster, changes, posterChanges: `quadro do meio, ${changes}` };
  }

  throw new Error('animation without a source');
}

async function still(spec) {
  if (spec.svg) {
    const svg = await download(`${EVERKINETIC}/dist/svg/${spec.svg}-${spec.frame}.svg`);
    const [position] = await frames([svg]);
    return { body: await stillOf(position), changes: 'quadro recortado' };
  }

  if (spec.drawing) {
    const [position] = await frames([await download(spec.drawing)]);
    return { body: await stillOf(position), changes: 'recortado e convertido em imagem' };
  }

  // A picture with words and marks around the movement keeps only the movement.
  if (spec.photo && spec.crop) {
    const cut = await sharp(await download(spec.photo))
      .flatten({ background: '#ffffff' })
      .extract(spec.crop)
      .png()
      .toBuffer();
    const [position] = await frames([cut]);
    return {
      body: await stillOf(position),
      changes: 'recortada, sem o texto e a marca do original',
    };
  }

  if (spec.photo) {
    const body = await sharp(await download(spec.photo))
      .rotate()
      .resize({ width: 1080, withoutEnlargement: true })
      .webp({ quality: 80 })
      .toBuffer();
    return { body, changes: 'reduzida e recomprimida' };
  }

  throw new Error('image without a source');
}

function credit(source, changes) {
  const entry = manifest.sources[source];
  if (!entry) {
    throw new Error(`unknown source ${source}`);
  }
  return { text: `${entry.author}, ${entry.license}. Adaptação: ${changes}.`, url: entry.url };
}

function recipePath(folder, slug, spec) {
  const hash = createHash('sha256')
    .update(JSON.stringify({ recipe: RECIPE, side: SIDE, hold: HOLD_MS, folder, spec }))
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
  await holdingLock();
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

async function referenced() {
  const [catalog, own] = await Promise.all([
    admin.from('exercises').select('image_path, animation_path'),
    admin.from('exercise_images').select('image_path, animation_path'),
  ]);
  const failed = catalog.error ?? own.error;
  if (failed) {
    throw new Error(failed.message);
  }
  return new Set([
    ...catalog.data.flatMap((row) => [row.image_path, row.animation_path]),
    ...own.data.flatMap((row) => [row.image_path, row.animation_path]),
  ]);
}

/** Raised when this run no longer holds the lock: it stops before writing anything more. */
class LockLost extends Error {}

/** The id of the lock this run holds. */
let held = null;

/**
 * Only one publication or pruning runs at a time. A lock is never taken over by age: a
 * run that only stalled could still remove a file the new run points at. A lock left by
 * a run that died is released by hand, with --release-lock, once it is sure none runs.
 */
async function withLock(work) {
  const { data, error } = await admin
    .from('exercise_media_lock')
    .insert({ name: 'media' })
    .select('holder')
    .single();
  if (error) {
    throw new Error(
      error.code === '23505'
        ? 'outra publicação ou poda está em andamento; se nenhuma estiver, rode com --release-lock'
        : error.message,
    );
  }
  held = data.holder;

  try {
    await work();
  } finally {
    // Only this run's own lock: a lock another run took over is left alone.
    await admin.from('exercise_media_lock').delete().eq('name', 'media').eq('holder', held);
  }
}

/** Checked before every write: a run that stalled past the stale time may have lost it. */
async function holdingLock() {
  if (dry) {
    return;
  }
  const { data, error } = await admin
    .from('exercise_media_lock')
    .select('holder')
    .eq('name', 'media')
    .maybeSingle();
  if (error) {
    throw new LockLost(error.message);
  }
  if (!data || data.holder !== held) {
    throw new LockLost('a trava passou para outra execução; esta para aqui');
  }
}

/** Starts the clock on files the catalog let go of, and stops it on files pointed at again. */
async function retire(before) {
  const after = await referenced();
  await holdingLock();
  const gone = [...before].filter((objectPath) => objectPath && !after.has(objectPath));

  if (gone.length > 0) {
    const { error } = await admin.from('exercise_media_retired').upsert(
      gone.map((objectPath) => ({ path: objectPath })),
      { onConflict: 'path', ignoreDuplicates: true },
    );
    if (error) {
      throw new Error(error.message);
    }
  }

  const back = [...after].filter(Boolean);
  if (back.length > 0) {
    const { error } = await admin.from('exercise_media_retired').delete().in('path', back);
    if (error) {
      throw new Error(error.message);
    }
  }
}

/**
 * Removes files nothing has pointed at for the whole retention. A file found unused with
 * no record of when it was let go (one left before the record existed) starts its clock
 * now rather than going at once.
 */
async function prune() {
  const cutoff = Date.now() - RETENTION_DAYS * 24 * 60 * 60 * 1000;
  const files = [];

  for (const folder of ['', ...FOLDERS]) {
    const listed = await admin.storage.from(BUCKET).list(folder, { limit: 1000 });
    if (listed.error) {
      throw new Error(listed.error.message);
    }
    for (const file of listed.data) {
      // Folders come back as entries without an id.
      if (file.id) {
        files.push(folder ? `${folder}/${file.name}` : file.name);
      }
    }
  }

  const used = await referenced();
  const unused = files.filter((objectPath) => !used.has(objectPath));
  const retired = await admin.from('exercise_media_retired').select('path, retired_at');
  if (retired.error) {
    throw new Error(retired.error.message);
  }
  const since = new Map(retired.data.map((row) => [row.path, Date.parse(row.retired_at)]));

  const stale = unused.filter((objectPath) => (since.get(objectPath) ?? Infinity) < cutoff);
  const unrecorded = unused.filter((objectPath) => !since.has(objectPath));

  if (unrecorded.length > 0) {
    await retire(new Set(unrecorded));
  }

  if (stale.length > 0) {
    await holdingLock();
    const removed = await admin.storage.from(BUCKET).remove(stale);
    if (removed.error) {
      throw new Error(removed.error.message);
    }
    await admin.from('exercise_media_retired').delete().in('path', stale);
  }

  process.stdout.write(
    `${stale.length} arquivos removidos, ${unrecorded.length} passam a contar ${RETENTION_DAYS} dias\n`,
  );
}

if (releaseLock) {
  const { error } = await admin.from('exercise_media_lock').delete().eq('name', 'media');
  if (error) {
    throw new Error(error.message);
  }
  process.stdout.write('trava liberada\n');
  process.exit(0);
}

let failed = 0;

async function publish() {
  // A movement the manifest does not name would keep whatever picture it had, checked or not.
  if (!dry) {
    const { data, error } = await admin.from('exercises').select('slug');
    if (error) {
      throw new Error(error.message);
    }
    const missing = data.map((row) => row.slug).filter((slug) => !manifest.exercises[slug]);
    if (missing.length > 0) {
      process.stderr.write(`fora do manifesto: ${missing.join(', ')}\n`);
      failed += missing.length;
    }
  }

  for (const [slug, entry] of Object.entries(manifest.exercises)) {
    try {
      const update = {
        animation_path: null,
        animation_credit: null,
        animation_source_url: null,
      };

      if (entry.animation) {
        const built = await animation(entry.animation);
        const objectPath = recipePath(FOLDERS[0], slug, entry.animation);
        await store(objectPath, built.body);
        const made = credit(entry.animation.source, built.changes);
        Object.assign(update, {
          animation_path: objectPath,
          animation_credit: made.text,
          animation_source_url: made.url,
        });
        process.stdout.write(`${slug}: animacao ${objectPath} (${built.body.length} bytes)\n`);

        if (!entry.image) {
          const posterPath = recipePath(FOLDERS[1], slug, { poster: entry.animation });
          await store(posterPath, built.poster);
          const poster = credit(entry.animation.source, built.posterChanges);
          Object.assign(update, {
            image_path: posterPath,
            image_credit: poster.text,
            image_source_url: poster.url,
            needs_media: false,
          });
          process.stdout.write(`${slug}: imagem ${posterPath} (${built.poster.length} bytes)\n`);
        }
      }

      if (entry.image) {
        const built = await still(entry.image);
        const objectPath = recipePath(FOLDERS[1], slug, entry.image);
        await store(objectPath, built.body);
        const made = credit(entry.image.source, built.changes);
        Object.assign(update, {
          image_path: objectPath,
          image_credit: made.text,
          image_source_url: made.url,
          needs_media: false,
        });
        process.stdout.write(`${slug}: imagem ${objectPath} (${built.body.length} bytes)\n`);
      }

      // No open source shows this movement: the picture it had came without a provenance
      // that could be checked, so it goes and the app draws its mark.
      if (entry.none) {
        Object.assign(update, {
          image_path: null,
          image_credit: null,
          image_source_url: null,
          needs_media: true,
        });
        process.stdout.write(`${slug}: sem imagem\n`);
      }

      if (!dry) {
        await holdingLock();
        const { error } = await admin.from('exercises').update(update).eq('slug', slug);
        if (error) {
          throw new Error(error.message);
        }
      }
    } catch (error) {
      if (error instanceof LockLost) {
        throw error;
      }
      failed += 1;
      process.stderr.write(`${slug}: ${error.message}\n`);
    }
  }
}

if (dry) {
  await publish();
} else {
  await withLock(async () => {
    if (pruneOnly) {
      await prune();
      return;
    }
    const before = await referenced();
    await publish();
    await retire(before);
  });
}

process.exit(failed > 0 ? 1 : 0);
